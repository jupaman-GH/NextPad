import { describe, expect, it } from 'vitest';
import {
  applyEdits,
  compileSearch,
  computeReplaceEdit,
  computeReplaceEdits,
  escapeRegExp,
  expandGroups,
  fileHasExtension,
  findMatches,
  hitGroupKey,
  parseExtensions,
  replaceAllInText,
  searchOpenTabs,
  stepMatch,
} from './search';
import { diffLines, splitLines } from './diff';
import { resolveShortcut } from './shortcuts';
import type { SearchOptions } from './ipc';

const literal: SearchOptions = { caseSensitive: false, regex: false, wholeWord: false, extensions: [] };
const withOptions = (patch: Partial<SearchOptions>): SearchOptions => ({ ...literal, ...patch });

describe('búsqueda literal, regex, mayúsculas y palabra completa', () => {
  it('construye la expresión regular y escapa caracteres especiales en modo literal', () => {
    expect(escapeRegExp('a+b (c) [d]')).toBe('a\\+b \\(c\\) \\[d\\]');
    const literalCompiled = compileSearch('a+b (c)', literal);
    expect(literalCompiled.error).toBeNull();
    expect(literalCompiled.regex?.test('a+b (c)')).toBe(true);
    expect(literalCompiled.regex?.test('aab c')).toBe(false);

    const regexCompiled = compileSearch('a+b', withOptions({ regex: true }));
    expect(regexCompiled.regex?.test('aaab')).toBe(true);

    expect(compileSearch('(abierto', withOptions({ regex: true })).regex).toBeNull();
    expect(compileSearch('(abierto', withOptions({ regex: true })).error).toContain('Invalid');
    expect(compileSearch('', literal)).toEqual({ regex: null, error: null });
  });

  it('encuentra coincidencias con línea y columna en base 1', () => {
    const text = 'uno dos uno\ntercero\nUNO';
    const insensitive = findMatches(text, 'uno', literal);
    expect(insensitive.map((match) => [match.line, match.column, match.from, match.text])).toEqual([
      [1, 1, 0, 'uno'],
      [1, 9, 8, 'uno'],
      [3, 1, 20, 'UNO'],
    ]);
    const sensitive = findMatches(text, 'uno', withOptions({ caseSensitive: true }));
    expect(sensitive).toHaveLength(2);
  });

  it('respeta palabra completa y evita coincidir dentro de otras palabras', () => {
    const text = "const color = 'red';\nrecolor();\nconst color2 = 'blue';\n";
    const whole = findMatches(text, 'color', withOptions({ wholeWord: true, caseSensitive: true }));
    expect(whole).toHaveLength(1);
    expect(whole[0].line).toBe(1);
    expect(whole[0].column).toBe(7);
  });

  it('busca con regex y fixtures de grupos y alternativa', () => {
    const text = 'color: #ff0000; fondo: #00FF00\nno color: #12345\n';
    const matches = findMatches(text, '#([0-9a-f]{6})\\b', withOptions({ regex: true }));
    expect(matches.map((match) => match.text)).toEqual(['#ff0000', '#00FF00']);
    expect(matches[1].line).toBe(1);
    expect(matches[1].column).toBe(24);

    const dates = findMatches(
      '2026-12-30 y 2025-01-02',
      '(\\d{4})-(\\d{2})-(\\d{2})',
      withOptions({ regex: true }),
    );
    expect(dates).toHaveLength(2);
    const expanded = expandGroups(
      /(\d{4})-(\d{2})-(\d{2})/.exec('2026-12-30') as RegExpExecArray,
      '$3/$2/$1',
    );
    expect(expanded).toBe('30/12/2026');
  });

  it('limita la búsqueda a un rango (solo selección)', () => {
    const text = 'hola hola hola';
    const all = findMatches(text, 'hola', literal);
    expect(all).toHaveLength(3);
    const inRange = findMatches(text, 'hola', literal, 100, { from: 5, to: 9 });
    expect(inRange).toHaveLength(1);
    expect(inRange[0].from).toBe(5);
  });

  it('avanza entre coincidencias con y sin envolver', () => {
    expect(stepMatch(0, 0, false, true)).toBe(-1);
    expect(stepMatch(3, 0, false, true)).toBe(1);
    expect(stepMatch(3, 2, false, true)).toBe(0);
    expect(stepMatch(3, 2, false, false)).toBe(2);
    expect(stepMatch(3, 0, true, true)).toBe(2);
    expect(stepMatch(3, 0, true, false)).toBe(0);
    expect(stepMatch(3, -1, true, true)).toBe(2);
  });
});

describe('reemplazo literal y con regex', () => {
  it('reemplaza todo en literal sin interpretar el signo $', () => {
    const result = replaceAllInText('hola hola mundo', 'hola', '$1', literal);
    expect(result.error).toBeNull();
    expect(result.count).toBe(2);
    expect(result.text).toBe('$1 $1 mundo');
  });

  it('reemplaza con regex expandiendo grupos, $& y $$', () => {
    const text = 'version v1.2.3 y v9.9.9';
    const result = replaceAllInText(
      text,
      'v(\\d+)\\.(\\d+)\\.(\\d+)',
      'r$1-$2-$3',
      withOptions({ regex: true }),
    );
    expect(result.count).toBe(2);
    expect(result.text).toBe('version r1-2-3 y r9-9-9');

    const groups = /(uno) (dos)/.exec('uno dos') as RegExpExecArray;
    expect(expandGroups(groups, '[$1|$2|$&|$$]')).toBe('[uno|dos|uno dos|$]');
    expect(expandGroups(groups, '$<no>')).toBe('$<no>');
  });

  it('respeta mayúsculas y palabra completa al reemplazar', () => {
    const text = "color color2 COLOR\nrecolor\n";
    const options = withOptions({ caseSensitive: true, wholeWord: true });
    const result = replaceAllInText(text, 'color', 'colorNuevo', options);
    expect(result.count).toBe(1);
    expect(result.text).toBe("colorNuevo color2 COLOR\nrecolor\n");
  });

  it('calcula cambios para una sola coincidencia', () => {
    const text = 'uno dos uno';
    const matches = findMatches(text, 'uno', literal);
    const edit = computeReplaceEdit(text, 'uno', 'tres', literal, matches[1]);
    expect(edit).toEqual({ from: 8, to: 11, insert: 'tres' });
    expect(applyEdits(text, [edit!])).toBe('uno dos tres');

    const regexEdit = computeReplaceEdit(
      'a1 b2',
      '([a-z])(\\d)',
      '$2$1',
      withOptions({ regex: true }),
      { from: 0, to: 2 },
    );
    expect(regexEdit?.insert).toBe('1a');
  });

  it('aplica todos los cambios en orden y devuelve el recuento', () => {
    const text = 'x1 y2 z3';
    const { edits } = computeReplaceEdits(text, '([a-z])(\\d)', '$2$1', withOptions({ regex: true }));
    expect(edits).toHaveLength(3);
    expect(applyEdits(text, edits)).toBe('1x 2y 3z');
    expect(applyEdits('sin cambios', [])).toBe('sin cambios');
  });

  it('informa de regex inválida al reemplazar', () => {
    const result = replaceAllInText('texto', '(mal', 'x', withOptions({ regex: true }));
    expect(result.count).toBe(0);
    expect(result.text).toBe('texto');
    expect(result.error).not.toBeNull();
  });
});

describe('búsqueda en pestañas y filtros de extensión', () => {
  it('normaliza extensiones escritas por el usuario', () => {
    expect(parseExtensions('rs, .TS; *.md  rs')).toEqual(['rs', 'ts', 'md']);
    expect(parseExtensions('')).toEqual([]);
    expect(fileHasExtension('C:\\src\\main.rs', ['rs'])).toBe(true);
    expect(fileHasExtension('C:\\src\\main.rs', ['ts'])).toBe(false);
    expect(fileHasExtension('C:\\src\\Makefile', [])).toBe(true);
    expect(fileHasExtension('C:\\src\\Makefile', ['rs'])).toBe(false);
  });

  it('busca en todas las pestañas abiertas y filtra por extensión', () => {
    const tabs = [
      { id: 'a', path: 'C:/src/app.ts', title: 'app.ts', text: 'const color = "red";\nrecolor();\n' },
      { id: 'b', path: 'C:/src/app.rs', title: 'app.rs', text: 'let color = 1;\n' },
      { id: 'c', path: '', title: 'Sin título', text: 'color sin ruta\n' },
    ];
    const all = searchOpenTabs(tabs, 'color', literal, []);
    expect(all).toHaveLength(4);
    expect(all.every((hit) => hit.preview.includes('color'))).toBe(true);
    expect(hitGroupKey(all[0])).toBe('C:/src/app.ts');
    expect(hitGroupKey(all[3])).toBe('tab:c');

    const onlyTs = searchOpenTabs(tabs, 'color', literal, ['ts']);
    expect(onlyTs).toHaveLength(2);
    expect(onlyTs.every((hit) => hit.tabId === 'a')).toBe(true);

    const whole = searchOpenTabs(tabs, 'color', withOptions({ wholeWord: true }), ['ts']);
    expect(whole).toHaveLength(1);
    expect(whole[0].line).toBe(1);
    expect(whole[0].column).toBe(7);
    expect(whole[0].length).toBe(5);
  });

  it('devuelve una coincidencia por línea como la búsqueda en carpeta', () => {
    const tabs = [{ id: 'a', path: '', title: 'x', text: 'hola hola hola\nhola\n' }];
    const hits = searchOpenTabs(tabs, 'hola', literal);
    expect(hits.map((hit) => hit.line)).toEqual([1, 2]);
  });
});

describe('comparación de archivos (diff)', () => {
  it('divide líneas ignorando CRLF y el salto final', () => {
    expect(splitLines('a\r\nb\r\n')).toEqual(['a', 'b']);
    expect(splitLines('a\rb')).toEqual(['a', 'b']);
    expect(splitLines('')).toEqual([]);
  });

  it('detecta archivos idénticos', () => {
    const result = diffLines('uno\ndos\n', 'uno\ndos');
    expect(result.changed).toBe(false);
    expect(result.added).toBe(0);
    expect(result.removed).toBe(0);
    expect(result.lines.every((line) => line.type === 'equal')).toBe(true);
  });

  it('muestra líneas añadidas y eliminadas con sus números', () => {
    const result = diffLines('a\nb\nc\nd\n', 'a\nB\nc\ne\nd\n');
    expect(result.changed).toBe(true);
    const removed = result.lines.filter((line) => line.type === 'del').map((line) => line.text);
    const added = result.lines.filter((line) => line.type === 'add').map((line) => line.text);
    expect(removed).toEqual(['b']);
    expect(added).toEqual(['B', 'e']);
    expect(result.removed).toBe(1);
    expect(result.added).toBe(2);
    const removedLine = result.lines.find((line) => line.type === 'del')!;
    expect(removedLine.left).toBe(2);
    expect(removedLine.right).toBeNull();
    const addedLine = result.lines.find((line) => line.type === 'add')!;
    expect(addedLine.right).toBe(2);
    expect(addedLine.left).toBeNull();
    // Las líneas iguales conservan sus números en ambos archivos.
    expect(result.lines[0]).toEqual({ type: 'equal', text: 'a', left: 1, right: 1 });
    // El orden reconstruye el archivo derecho.
    const rightText = result.lines
      .filter((line) => line.type !== 'del')
      .map((line) => line.text)
      .join('\n');
    expect(rightText).toBe('a\nB\nc\ne\nd');
  });

  it('compara un archivo vacío con uno con contenido', () => {
    const result = diffLines('', 'uno\ndos\n');
    expect(result.added).toBe(2);
    expect(result.removed).toBe(0);
    expect(result.lines.map((line) => [line.type, line.right])).toEqual([
      ['add', 1],
      ['add', 2],
    ]);
    expect(diffLines('', '').changed).toBe(false);
  });
});

describe('atajos de la fase 6', () => {
  const base = { ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };

  it('resuelve Ctrl+F, Ctrl+H, F3 y Shift+F3', () => {
    expect(resolveShortcut({ ...base, key: 'f', ctrlKey: true })).toBe('find');
    expect(resolveShortcut({ ...base, key: 'h', ctrlKey: true })).toBe('replace');
    expect(resolveShortcut({ ...base, key: 'F3' })).toBe('findNext');
    expect(resolveShortcut({ ...base, key: 'F3', shiftKey: true })).toBe('findPrevious');
  });

  it('resuelve marcadores con F2, Shift+F2 y Ctrl+F2', () => {
    expect(resolveShortcut({ ...base, key: 'F2' })).toBe('nextBookmark');
    expect(resolveShortcut({ ...base, key: 'F2', shiftKey: true })).toBe('prevBookmark');
    expect(resolveShortcut({ ...base, key: 'F2', ctrlKey: true })).toBe('toggleBookmark');
    expect(resolveShortcut({ ...base, key: 'F2', ctrlKey: true, shiftKey: true })).toBeNull();
  });
});
