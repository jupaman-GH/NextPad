import { describe, expect, it } from 'vitest';
import { fuzzyMatch, rankItems } from './fuzzy';
import { filterCommands } from './commands';
import { parentFolder, pathSegments } from './breadcrumb';
import { colorReplacement, expandHex, findColors } from './colors';
import { validateDocument } from './validation';
import { outlineFor } from './outline';
import { closeTargetIds, pinnedFirst } from './editorUtils';
import { resolveShortcut } from './shortcuts';

describe('coincidencia difusa y apertura rápida', () => {
  it('acepta subsecuencias y rechaza texto que no coincide en orden', () => {
    expect(fuzzyMatch('app', 'src/app.tsx')).not.toBeNull();
    expect(fuzzyMatch('sats', 'src/app.tsx')).not.toBeNull();
    expect(fuzzyMatch('xyz', 'src/app.tsx')).toBeNull();
    expect(fuzzyMatch('pxt', 'src/app.tsx')).toBeNull();
    expect(fuzzyMatch('', 'lo que sea')).toEqual({ score: 0, positions: [] });
  });

  it('puntúa mejor una coincidencia contigua y el nombre del archivo', () => {
    const contiguous = fuzzyMatch('app', 'src/app.tsx');
    const scattered = fuzzyMatch('app', 'a/p/p.tsx');
    expect(contiguous!.score).toBeGreaterThan(scattered!.score);
    const inName = fuzzyMatch('main', 'src/main.rs');
    const inDir = fuzzyMatch('main', 'main/other.rs');
    expect(inName!.score).toBeGreaterThan(inDir!.score);
  });

  it('ordena y limita resultados', () => {
    const files = ['notas.txt', 'nota.md', 'src/index.ts', 'src/main.rs', 'README.md'];
    const ranked = rankItems(files, 're', (file) => file, 3);
    expect(ranked.length).toBeLessThanOrEqual(3);
    expect(ranked[0].item).toBe('README.md');
    expect(ranked.some((entry) => entry.item === 'notas.txt')).toBe(false);
  });
});

describe('paleta de comandos', () => {
  const commands = [
    { id: 'guardar', label: 'Guardar', group: 'Archivo', shortcut: 'Ctrl+S' },
    { id: 'minimapa', label: 'Mostrar minimapa', group: 'Ver' },
    { id: 'esquema', label: 'Panel: Esquema', group: 'Ver' },
    { id: 'acerca', label: 'Acerca de NextPad…', group: 'Ayuda' },
  ];

  it('sin consulta devuelve todos los comandos en orden', () => {
    expect(filterCommands(commands, '').map((command) => command.id)).toEqual([
      'guardar',
      'minimapa',
      'esquema',
      'acerca',
    ]);
  });

  it('filtra por etiqueta y grupo', () => {
    const byLabel = filterCommands(commands, 'guardar').map((command) => command.id);
    expect(byLabel).toEqual(['guardar']);
    const byGroup = filterCommands(commands, 'ver')
      .map((command) => command.id)
      .sort();
    expect(byGroup).toEqual(['esquema', 'minimapa']);
    expect(filterCommands(commands, 'zzz')).toEqual([]);
  });
});

describe('barra de migas', () => {
  it('divide rutas de Windows en disco, carpetas y archivo', () => {
    const segments = pathSegments('C:\\Users\\ana\\proyecto\\main.rs');
    expect(segments.map((segment) => segment.label)).toEqual(['C:', 'Users', 'ana', 'proyecto', 'main.rs']);
    expect(segments.map((segment) => segment.kind)).toEqual(['root', 'folder', 'folder', 'folder', 'file']);
    expect(segments[4].path).toBe('C:\\Users\\ana\\proyecto\\main.rs');
    expect(parentFolder('C:\\Users\\ana\\proyecto\\main.rs')).toBe('C:\\Users\\ana\\proyecto');
  });

  it('divide rutas POSIX y tolera vacíos y sin título', () => {
    const segments = pathSegments('/home/ana/nota.md');
    expect(segments.map((segment) => segment.label)).toEqual(['/', 'home', 'ana', 'nota.md']);
    expect(segments[3].path).toBe('/home/ana/nota.md');
    expect(parentFolder('main.rs')).toBe('');
    expect(pathSegments('')).toEqual([]);
    expect(pathSegments(null)).toEqual([]);
  });
});

describe('selector de color inline', () => {
  it('expande colores hexadecimales cortos y con transparencia', () => {
    expect(expandHex('#abc')).toEqual({ hex: '#aabbcc', alpha: '' });
    expect(expandHex('#abcd')).toEqual({ hex: '#aabbcc', alpha: 'dd' });
    expect(expandHex('#FF6600')).toEqual({ hex: '#ff6600', alpha: '' });
    expect(expandHex('#11223380')).toEqual({ hex: '#112233', alpha: '80' });
    expect(expandHex('#12')).toBeNull();
    expect(expandHex('rojo')).toBeNull();
  });

  it('encuentra colores en texto y evita identificadores y entidades', () => {
    const text = 'color: #FF6600; fondo: #abc; borde: #11223380; var(--x); #no-es; &amp; #fff';
    const colors = findColors(text);
    expect(colors.map((color) => color.text)).toEqual(['#FF6600', '#abc', '#11223380', '#fff']);
    expect(colors.map((color) => color.hex)).toEqual(['#ff6600', '#aabbcc', '#112233', '#ffffff']);
    expect(text.slice(colors[0].from, colors[0].to)).toBe('#FF6600');
  });

  it('conserva la transparencia al reemplazar el color y mantiene el texto si el color es inválido', () => {
    const [match] = findColors('#11223380');
    expect(colorReplacement(match, '#00ff00')).toBe('#00ff0080');
    expect(colorReplacement(match, 'malo')).toBe('#11223380');
  });
});

describe('validación de JSON, YAML y XML', () => {
  it('acepta JSON válido y señala la posición del error', () => {
    expect(validateDocument('json', '')).toEqual([]);
    expect(validateDocument('json', '{"a": [1, 2], "b": true}')).toEqual([]);
    const problems = validateDocument('json', '{\n  "a": 1,\n  "b": \n}');
    expect(problems.length).toBe(1);
    expect(problems[0].severity).toBe('error');
    expect(problems[0].line).toBe(4);
    expect(problems[0].message.length).toBeGreaterThan(0);
  });

  it('valida JSONL línea por línea', () => {
    expect(validateDocument('jsonl', '{"a":1}\n{"b":2}\n')).toEqual([]);
    const problems = validateDocument('jsonl', '{"a":1}\n{"b":}\n{"c":3}\n');
    expect(problems.length).toBe(1);
    expect(problems[0].line).toBe(2);
    expect(problems[0].message).toContain('Línea 2');
  });

  it('detecta errores de sintaxis en XML', () => {
    expect(validateDocument('xml', '<raiz><hijo>texto</hijo></raiz>')).toEqual([]);
    const problems = validateDocument('xml', '<raiz><hijo>texto</raiz>');
    expect(problems.length).toBeGreaterThan(0);
    expect(problems[0].severity).toBe('error');
    expect(problems[0].line).toBeGreaterThanOrEqual(1);
  });

  it('detecta errores de sintaxis en YAML y no valida otros lenguajes', () => {
    expect(validateDocument('yaml', 'nombre: NextPad\nlista:\n  - uno\n  - dos\n')).toEqual([]);
    const problems = validateDocument('yaml', 'clave: [1, 2\n');
    expect(problems.length).toBeGreaterThan(0);
    expect(problems[0].severity).toBe('error');
    expect(validateDocument('javascript', 'const x = ;')).toEqual([]);
  });
});

describe('esquema del documento', () => {
  it('extrae títulos de Markdown e ignora bloques de código', () => {
    const text = '# Título\n\n## Sección\n```\n# no es título\n```\n### Detalle\n';
    const items = outlineFor('markdown', text);
    expect(items.map((item) => [item.label, item.line, item.level])).toEqual([
      ['Título', 1, 1],
      ['Sección', 3, 2],
      ['Detalle', 7, 3],
    ]);
  });

  it('extrae funciones y clases de Python y Rust', () => {
    const python = outlineFor('python', 'class Motor:\n    pass\n\ndef arrancar():\n    pass\nasync def parar():\n    pass\n');
    expect(python.map((item) => `${item.kind}:${item.label}:${item.line}`)).toEqual([
      'class:Motor:1',
      'function:arrancar:4',
      'function:parar:6',
    ]);
    const rust = outlineFor('rust', 'pub struct Nodo {}\nimpl Nodo {\n    pub fn nuevo() {}\n}\nfn libre() {}\n');
    expect(rust.map((item) => item.label)).toEqual(['Nodo', 'Nodo', 'nuevo', 'libre']);
  });

  it('extrae funciones y clases de TypeScript', () => {
    const text = 'export function abrir() {}\nexport class Panel {}\nconst correr = async () => {};\ntype Id = string;\n';
    const items = outlineFor('typescript', text);
    expect(items.map((item) => `${item.kind}:${item.label}`)).toEqual([
      'function:abrir',
      'class:Panel',
      'function:correr',
      'type:Id',
    ]);
    expect(outlineFor('text', 'hola')).toEqual([]);
  });
});

describe('pestañas fijadas y atajos de la fase 5', () => {
  const tabs = [
    { id: 'a', pinned: true },
    { id: 'b', pinned: false },
    { id: 'c', pinned: true },
    { id: 'd', pinned: false },
  ];

  it('coloca las fijadas primero sin desordenar el resto', () => {
    expect(pinnedFirst(tabs).map((tab) => tab.id)).toEqual(['a', 'c', 'b', 'd']);
  });

  it('las fijadas no se cierran en bloque', () => {
    expect(closeTargetIds(tabs, null)).toEqual(['b', 'd']);
    expect(closeTargetIds(tabs, 'b')).toEqual(['d']);
    expect(closeTargetIds(tabs, 'd')).toEqual(['b']);
    expect(closeTargetIds([{ id: 'x', pinned: true }], null)).toEqual([]);
  });

  it('resuelve Ctrl+P, Ctrl+Shift+P y Ctrl+B', () => {
    const base = { ctrlKey: true, metaKey: false, shiftKey: false, altKey: false };
    expect(resolveShortcut({ ...base, key: 'p' })).toBe('quickOpen');
    expect(resolveShortcut({ ...base, key: 'P', shiftKey: true })).toBe('commandPalette');
    expect(resolveShortcut({ ...base, key: 'b' })).toBe('toggleSidebar');
    expect(resolveShortcut({ ...base, key: 'p', altKey: true })).toBeNull();
    expect(resolveShortcut({ ...base, key: 'b', shiftKey: true })).toBeNull();
  });
});
