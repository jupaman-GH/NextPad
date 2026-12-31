import { describe, expect, it } from 'vitest';
import {
  FORMATTERS,
  MAX_FORMAT_CHARS,
  formatText,
  formatterArgs,
  formatterById,
  formattersForLanguage,
  resolveFormatter,
  type FormatterDeps,
  type FormatterRunInput,
} from './formatters';
import {
  applyEditorConfig,
  detectIndent,
  eolFromEditorConfig,
  resolveIndent,
} from './editorconfig';
import {
  clampStep,
  describeStep,
  macroName,
  parseMacros,
  recordingSummary,
  sanitizeSteps,
  type Macro,
  type MacroStep,
} from './macro';

function fakeDeps(options: {
  available?: Record<string, string | null>;
  output?: (input: FormatterRunInput) => { output: string; stderr: string; code: number };
  manual?: Record<string, string>;
  calls?: FormatterRunInput[];
}): FormatterDeps {
  return {
    detect: async (executable) => (options.available && executable in options.available ? options.available[executable] : null),
    run: async (input) => {
      options.calls?.push(input);
      if (options.output) {
        return options.output(input);
      }
      return { output: input.input.toUpperCase(), stderr: '', code: 0 };
    },
    manualPath: (id) => options.manual?.[id] ?? '',
  };
}

describe('registro de formateadores', () => {
  it('registra los formateadores del plan y sus lenguajes', () => {
    const ids = FORMATTERS.map((def) => def.id);
    for (const expected of [
      'clang-format',
      'prettier',
      'black',
      'ruff',
      'rustfmt',
      'gofmt',
      'stylua',
      'sql-formatter',
      'xmllint',
      'php-cs-fixer',
    ]) {
      expect(ids).toContain(expected);
    }
    expect(formattersForLanguage('rust').map((def) => def.id)).toEqual(['rustfmt']);
    expect(formattersForLanguage('python').map((def) => def.id)).toEqual(['black', 'ruff']);
    expect(formattersForLanguage('text')).toEqual([]);
    expect(formatterById('prettier')?.name).toBe('Prettier');
    expect(formatterById('no-existe')).toBeUndefined();
  });

  it('sustituye {file} en los argumentos del formateador', () => {
    const prettier = formatterById('prettier')!;
    expect(formatterArgs(prettier, 'C:/proyecto/app.ts')).toEqual([
      '--stdin-filepath',
      'C:/proyecto/app.ts',
    ]);
    const php = formatterById('php-cs-fixer')!;
    expect(formatterArgs(php, 'C:/web/index.php')).toEqual([
      'fix',
      'C:/web/index.php',
      '--using-cache=no',
      '--quiet',
    ]);
    expect(php.mode).toBe('file');
    expect(php.supportsSelection).toBe(false);
  });

  it('prefiere la ruta manual y luego busca en PATH', async () => {
    const rustfmt = formatterById('rustfmt')!;
    const manual = await resolveFormatter(rustfmt, fakeDeps({ available: { rustfmt: '/usr/bin/rustfmt' }, manual: { rustfmt: '/opt/rustfmt' } }));
    expect(manual).toBe('/opt/rustfmt');
    const detected = await resolveFormatter(rustfmt, fakeDeps({ available: { rustfmt: '/usr/bin/rustfmt' } }));
    expect(detected).toBe('/usr/bin/rustfmt');
    const missing = await resolveFormatter(rustfmt, fakeDeps({ available: {} }));
    expect(missing).toBeNull();
  });
});

describe('formateo con formateadores simulados', () => {
  it('formatea un documento con el formateador disponible', async () => {
    const calls: FormatterRunInput[] = [];
    const deps = fakeDeps({
      available: { rustfmt: 'C:/tools/rustfmt.exe' },
      calls,
      output: (input) => ({
        output: input.input === 'fn  main( ){let x=1;}' ? 'fn main() {\n    let x = 1;\n}\n' : input.input,
        stderr: '',
        code: 0,
      }),
    });
    const outcome = await formatText('rust', 'Rust', 'C:/p/main.rs', 'fn  main( ){let x=1;}', deps);
    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.tool).toBe('rustfmt');
      expect(outcome.unchanged).toBe(false);
      expect(outcome.text).toContain('fn main() {');
    }
    expect(calls).toHaveLength(1);
    expect(calls[0].program).toBe('C:/tools/rustfmt.exe');
    expect(calls[0].args).toEqual(['--emit', 'stdout', '--edition', '2021']);
    expect(calls[0].tempName).toBeNull();
    expect(calls[0].timeoutMs).toBe(5000);
  });

  it('no cambia nada y avisa cuando falta la herramienta', async () => {
    const calls: FormatterRunInput[] = [];
    const deps = fakeDeps({ available: {}, calls });
    const outcome = await formatText('rust', 'Rust', 'main.rs', 'fn  main( ){}', deps);
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.reason).toContain('rustfmt');
      expect(outcome.reason).toContain('Ajustes');
    }
    expect(calls).toHaveLength(0);

    const python = await formatText('python', 'Python', 'app.py', 'print( 1 )', deps);
    expect(python.ok).toBe(false);
    if (!python.ok) {
      expect(python.reason).toContain('Black');
    }

    const plain = await formatText('text', 'Texto plano', 'nota.txt', 'hola', deps);
    expect(plain.ok).toBe(false);
    if (!plain.ok) {
      expect(plain.reason).toContain('No hay formateador registrado');
    }
  });

  it('usa Ruff cuando Black no está instalado', async () => {
    const deps = fakeDeps({
      available: { ruff: '/usr/bin/ruff' },
      output: (input) => ({ output: input.input.replace('print( 1 )', 'print(1)'), stderr: '', code: 0 }),
    });
    const outcome = await formatText('python', 'Python', 'app.py', 'print( 1 )', deps);
    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.tool).toBe('Ruff');
      expect(outcome.text).toBe('print(1)');
      expect(outcome.unchanged).toBe(false);
    }
  });

  it('informa del error si el formateador falla o no devuelve texto', async () => {
    const failing = await formatText(
      'xml',
      'XML',
      'a.xml',
      '<a/>',
      fakeDeps({ available: { xmllint: 'xmllint' }, output: () => ({ output: '', stderr: 'error de sintaxis', code: 1 }) }),
    );
    expect(failing.ok).toBe(false);
    if (!failing.ok) {
      expect(failing.reason).toContain('xmllint');
      expect(failing.reason).toContain('error de sintaxis');
    }

    const empty = await formatText(
      'xml',
      'XML',
      'a.xml',
      '<a/>',
      fakeDeps({ available: { xmllint: 'xmllint' }, output: () => ({ output: '', stderr: '', code: 0 }) }),
    );
    expect(empty.ok).toBe(false);

    const thrown = await formatText(
      'rust',
      'Rust',
      'a.rs',
      'fn a(){}',
      {
        detect: async () => 'rustfmt',
        run: async () => {
          throw new Error('El formateador tardó más de 5000 ms y se canceló.');
        },
      },
    );
    expect(thrown.ok).toBe(false);
    if (!thrown.ok) {
      expect(thrown.reason).toContain('se canceló');
    }
  });

  it('detecta que el texto ya está formateado y respeta el límite de tamaño', async () => {
    const deps = fakeDeps({
      available: { gofmt: 'gofmt' },
      output: (input) => ({ output: input.input, stderr: '', code: 0 }),
    });
    const same = await formatText('go', 'Go', 'main.go', 'package main\n', deps);
    expect(same.ok).toBe(true);
    if (same.ok) {
      expect(same.unchanged).toBe(true);
    }

    const big = await formatText('go', 'Go', 'main.go', 'x'.repeat(MAX_FORMAT_CHARS + 1), deps);
    expect(big.ok).toBe(false);
    if (!big.ok) {
      expect(big.reason).toContain('caracteres');
    }
  });

  it('formatea una selección y rechaza herramientas sin soporte de selección', async () => {
    const calls: FormatterRunInput[] = [];
    const deps = fakeDeps({ available: { rustfmt: 'rustfmt' }, calls });
    const outcome = await formatText('rust', 'Rust', 'main.rs', 'fn a(){}', deps, { selection: true });
    expect(outcome.ok).toBe(true);
    expect(calls).toHaveLength(1);

    const selectionCalls: FormatterRunInput[] = [];
    const php = await formatText(
      'php',
      'PHP',
      'index.php',
      '<?php echo 1;',
      fakeDeps({ available: { 'php-cs-fixer': 'php-cs-fixer' }, calls: selectionCalls }),
      { selection: true },
    );
    expect(php.ok).toBe(false);
    if (!php.ok) {
      expect(php.reason).toContain('no admite formatear solo la selección');
    }
    expect(selectionCalls).toHaveLength(0);
  });

  it('en modo archivo envía el nombre temporal y usa la salida del archivo', async () => {
    const calls: FormatterRunInput[] = [];
    const deps = fakeDeps({
      available: { 'php-cs-fixer': 'php-cs-fixer' },
      calls,
      output: () => ({ output: '<?php echo 1;\n', stderr: '', code: 0 }),
    });
    const outcome = await formatText('php', 'PHP', 'C:/web/index.php', '<?php   echo 1;', deps);
    expect(outcome.ok).toBe(true);
    expect(calls[0].tempName).toBe('nextpad-format.php');
    expect(calls[0].args).toContain('C:/web/index.php');
  });
});

describe('EditorConfig y detección de indentación', () => {
  it('aplica espacios finales y salto de línea final', () => {
    expect(applyEditorConfig('uno  \ndos\t\n', { trimTrailingWhitespace: true })).toEqual({
      text: 'uno\ndos\n',
      changed: true,
    });
    expect(applyEditorConfig('uno  \ndos\t', { trimTrailingWhitespace: false })).toEqual({
      text: 'uno  \ndos\t',
      changed: false,
    });
    expect(applyEditorConfig('sin salto', { insertFinalNewline: true })).toEqual({
      text: 'sin salto\n',
      changed: true,
    });
    expect(applyEditorConfig('uno\ndos\n', { insertFinalNewline: false })).toEqual({
      text: 'uno\ndos',
      changed: true,
    });
    expect(applyEditorConfig('', { insertFinalNewline: true })).toEqual({ text: '', changed: false });
  });

  it('convierte endOfLine a LF, CRLF o CR', () => {
    expect(eolFromEditorConfig({ endOfLine: 'lf' })).toBe('\n');
    expect(eolFromEditorConfig({ endOfLine: 'crlf' })).toBe('\r\n');
    expect(eolFromEditorConfig({ endOfLine: 'cr' })).toBe('\r');
    expect(eolFromEditorConfig({})).toBeNull();
  });

  it('detecta indentación con espacios y tabulaciones', () => {
    expect(detectIndent('fn main() {\n  let a = 1;\n  if a {\n    println!("x");\n  }\n}\n')).toEqual({
      style: 'space',
      size: 2,
    });
    expect(detectIndent('uno\n    dos\n        tres\n')).toEqual({ style: 'space', size: 4 });
    expect(detectIndent('uno\n\tdos\n\t\ttres\n').style).toBe('tab');
    expect(detectIndent('')).toEqual({ style: 'space', size: 4 });
    expect(detectIndent('sin sangría\nlinea\n')).toEqual({ style: 'space', size: 4 });
  });

  it('prioriza EditorConfig sobre la detección del archivo', () => {
    const fromConfig = resolveIndent(
      { indentStyle: 'space', indentSize: 2 },
      'uno\n\tdos\n',
      4,
    );
    expect(fromConfig).toEqual({ style: 'space', size: 2, source: 'editorconfig' });

    const tabConfig = resolveIndent({ indentStyle: 'tab', tabWidth: 8 }, '  dos\n', 4);
    expect(tabConfig).toEqual({ style: 'tab', size: 8, source: 'editorconfig' });

    const detected = resolveIndent({}, 'uno\n   dos\n      tres\n', 4);
    expect(detected).toEqual({ style: 'space', size: 3, source: 'detected' });

    const fallback = resolveIndent({}, '', 4);
    expect(fallback).toEqual({ style: 'space', size: 4, source: 'detected' });
  });
});

describe('macros', () => {
  const steps: MacroStep[] = [
    { from: 0, to: 0, insert: 'hola ' },
    { from: 5, to: 5, insert: 'mundo' },
    { from: 0, to: 3, insert: 'adiós' },
  ];

  it('describe y sanea pasos', () => {
    expect(describeStep(steps[0])).toBe('Insertar texto');
    expect(describeStep(steps[2])).toBe('Reemplazar 3 carácter(es)');
    expect(describeStep({ from: 2, to: 4, insert: '' })).toBe('Borrar 2 carácter(es)');
    expect(describeStep({ from: 0, to: 0, insert: '' })).toBe('Sin cambio');

    const sanitized = sanitizeSteps([
      { from: -5, to: -2, insert: 'x' },
      { from: '3', to: '1', insert: 'y' },
      { from: 2, to: 2, insert: '' },
      'basura',
    ]);
    expect(sanitized).toEqual([
      { from: 0, to: 0, insert: 'x' },
      { from: 3, to: 3, insert: 'y' },
      { from: 2, to: 2, insert: '' },
    ]);
    expect(sanitizeSteps('no es lista')).toEqual([]);
    expect(recordingSummary(steps)).toBe('3 paso(s) · 15 carácter(es) insertado(s)');
  });

  it('ajusta posiciones al documento actual al reproducir', () => {
    expect(clampStep({ from: 10, to: 20, insert: 'a' }, 5)).toEqual({ from: 5, to: 5, insert: 'a' });
    expect(clampStep({ from: 2, to: 20, insert: 'a' }, 5)).toEqual({ from: 2, to: 5, insert: 'a' });
    expect(clampStep({ from: -1, to: 2, insert: 'a' }, 5)).toEqual({ from: 0, to: 2, insert: 'a' });
  });

  it('genera nombres únicos y valida macros de JSON', () => {
    const existing: Macro[] = [
      { id: 'a', name: 'Macro 1', steps: [] },
      { id: 'b', name: 'Macro 2', steps: [] },
    ];
    expect(macroName('', existing)).toBe('Macro 3');
    expect(macroName('  Mi macro  ', existing)).toBe('Mi macro');

    const parsed = parseMacros([
      { id: 'm1', name: 'Primera', steps: [{ from: 0, to: 0, insert: 'x' }] },
      { id: 'm1', name: 'Duplicada', steps: [] },
      { id: 'mal id', name: 'Inválida', steps: [] },
      { id: 'm2', name: '', steps: [{ from: 1, to: 2, insert: 'y' }] },
      'basura',
    ]);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toEqual({
      id: 'm1',
      name: 'Primera',
      steps: [{ from: 0, to: 0, insert: 'x' }],
    });
    expect(parsed[1].name).toBe('Macro 2');
    expect(parseMacros({ macros: [{ id: 'm3', name: 'Envuelta', steps: [] }] })).toEqual([
      { id: 'm3', name: 'Envuelta', steps: [] },
    ]);
    expect(parseMacros('roto')).toEqual([]);
  });

  it('sobrevive a un viaje de ida y vuelta por JSON', () => {
    const macros: Macro[] = [{ id: 'm1', name: 'Prueba', steps }];
    const roundTrip = parseMacros(JSON.parse(JSON.stringify(macros)));
    expect(roundTrip).toEqual(macros);
  });
});
