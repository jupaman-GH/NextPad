import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  allLanguagesList,
  detectLanguage,
  detectLanguageId,
  getLanguage,
  languageLightColors,
} from './registry';
import { ROLES, type Role } from './types';
import { languageExtension, nestedLanguageFor } from './cm';
import { languageLabel } from '../lib/document';
import {
  BUILTIN_THEMES,
  applyThemeToDocument,
  contrastWarning,
  effectiveRoleColor,
  languagePalette,
  paletteStyle,
  resolveTheme,
  validateTheme,
} from '../themes/theme';

const projectRoot = path.resolve(__dirname, '..', '..');

describe('lenguajes extraídos y roles', () => {
  it('contiene los 88 lenguajes de NotepadNext con todos sus estilos con rol', () => {
    const languages = allLanguagesList();
    const fromNotepadNext = languages.filter((language) => language.origin === 'notepadnext');
    expect(fromNotepadNext.length).toBe(88);
    let styles = 0;
    const problems: string[] = [];
    for (const language of languages) {
      if (!language.id || !language.name) problems.push(`lenguaje sin id/nombre: ${JSON.stringify(language)}`);
      if (Object.keys(language.styles).length === 0) problems.push(`${language.id}: sin estilos`);
      for (const [name, style] of Object.entries(language.styles)) {
        styles += 1;
        if (!style.role) problems.push(`${language.id}/${name}: sin rol`);
        else if (!ROLES.includes(style.role as Role)) problems.push(`${language.id}/${name}: rol inválido ${style.role}`);
      }
    }
    expect(styles).toBeGreaterThan(500);
    expect(problems).toEqual([]);
  });

  it('el extractor falla si un estilo no tiene rol', () => {
    const output = execFileSync(
      process.execPath,
      ['-e', "import('./scripts/role-map.mjs').then(m => { if (m.resolveRole('ESTILO INEXISTENTE', 'cpp') !== null) process.exit(2); })"],
      { cwd: projectRoot, stdio: 'pipe' },
    );
    expect(output.length).toBe(0);
    expect(fs.existsSync(path.join(projectRoot, 'languages', 'cpp.json'))).toBe(true);
  });

  it('cada lenguaje tiene una muestra de prueba', () => {
    for (const language of allLanguagesList()) {
      const dir = path.join(projectRoot, 'tests', 'fixtures', 'languages', language.id);
      const files = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
      const sample = files.find((name) => name.startsWith('sample.'));
      expect(sample, `falta muestra de ${language.id}`).toBeTruthy();
      const text = fs.readFileSync(path.join(dir, sample as string), 'utf8');
      expect(text.length, `muestra vacía de ${language.id}`).toBeGreaterThan(0);
    }
  });
});

describe('detección de lenguajes', () => {
  it('detecta TypeScript, JSX, TOML, Dockerfile, Makefile y archivos de configuración', () => {
    expect(detectLanguageId('C:/src/app.ts')).toBe('typescript');
    expect(detectLanguageId('C:/src/app.tsx')).toBe('typescript');
    expect(detectLanguageId('C:/src/app.mts')).toBe('typescript');
    expect(detectLanguageId('C:/src/app.jsx')).toBe('javascript');
    expect(detectLanguageId('C:/src/app.js')).toBe('javascript');
    expect(detectLanguageId('C:/proyecto/Cargo.toml')).toBe('toml');
    expect(detectLanguageId('C:/proyecto/Dockerfile')).toBe('dockerfile');
    expect(detectLanguageId('C:/proyecto/Dockerfile.dev')).toBe('dockerfile');
    expect(detectLanguageId('C:/proyecto/Makefile')).toBe('makefile');
    expect(detectLanguageId('C:/proyecto/GNUmakefile')).toBe('makefile');
    expect(detectLanguageId('C:/app/.env')).toBe('dotenv');
    expect(detectLanguageId('C:/app/.env.local')).toBe('dotenv');
    expect(detectLanguageId('C:/app/.gitignore')).toBe('gitignore');
    expect(detectLanguageId('C:/app/.editorconfig')).toBe('editorconfig');
    expect(detectLanguageId('C:/app/tsconfig.json')).toBe('jsonc');
    expect(detectLanguageId('C:/app/config.jsonc')).toBe('jsonc');
    expect(detectLanguageId('C:/app/config.json5')).toBe('jsonc');
    expect(detectLanguageId('C:/app/data.jsonl')).toBe('jsonl');
    expect(detectLanguageId('C:/app/data.ndjson')).toBe('jsonl');
    expect(detectLanguageId('C:/app/tabla.csv')).toBe('csv');
    expect(detectLanguageId('C:/app/tabla.tsv')).toBe('tsv');
    expect(detectLanguageId('C:/app/registro.log')).toBe('log');
    expect(detectLanguageId('C:/app/datos.xyz')).toBe('text');
  });

  it('resuelve el conflicto de .tex entre LaTeX y TeX', () => {
    expect(detectLanguageId('C:/doc/articulo.tex', '\\documentclass{article}\n\\begin{document}')).toBe('latex');
    expect(detectLanguageId('C:/doc/plano.tex', 'Hola mundo \\bye')).toBe('tex');
    expect(detectLanguageId('C:/doc/estilo.sty')).toBe('latex');
    expect(detectLanguage('C:/doc/articulo.tex', '\\usepackage{x}')?.name).toBe('LaTeX');
  });

  it('detecta por patrón de primera línea cuando no hay extensión', () => {
    expect(detectLanguageId('C:/bin/script', '#!/usr/bin/env python3\nprint(1)\n')).toBe('python');
    expect(getLanguage('python').name).toBe('Python');
  });

  it('todos los lenguajes heredados se detectan por alguna extensión', () => {
    const failures: string[] = [];
    for (const language of allLanguagesList().filter((item) => item.origin === 'notepadnext')) {
      if (language.id === 'text') continue;
      const ext = language.extensions.find((value) => value);
      if (!ext) continue;
      const text = language.id === 'latex' ? '\\documentclass{article}' : '';
      const detected = detectLanguageId(`C:/prueba/archivo.${ext}`, text);
      if (detected !== language.id) failures.push(`${language.id} (.${ext}) -> ${detected}`);
    }
    expect(failures).toEqual([]);
  });
});

describe('colores por lenguaje y temas', () => {
  it('un lenguaje claro usa su paleta original y el tema oscuro usa la paleta oscura', () => {
    const cpp = getLanguage('cpp');
    const light = BUILTIN_THEMES.find((theme) => theme.id === 'light') as (typeof BUILTIN_THEMES)[number];
    const dark = BUILTIN_THEMES.find((theme) => theme.id === 'dark') as (typeof BUILTIN_THEMES)[number];
    const lightPalette = languagePalette(cpp, light);
    expect(lightPalette.keyword).toBe(languageLightColors(cpp).keyword);
    expect(lightPalette.keyword).toBe('#0000FF');
    const darkPalette = languagePalette(cpp, dark);
    expect(darkPalette.keyword).toBe(dark.roles.keyword);
    expect(darkPalette.comment).toBe('#6A9955');
  });

  it('el override del usuario por lenguaje gana en cualquier tema', () => {
    const cpp = getLanguage('cpp');
    const custom = {
      ...BUILTIN_THEMES[1],
      id: 'mi-tema',
      builtin: false,
      languages: { cpp: { keyword: '#FF1166' as const, comment: '#123456' } },
    };
    expect(languagePalette(cpp, custom).keyword).toBe('#FF1166');
    expect(effectiveRoleColor(cpp, 'comment', custom, false)).toBe('#123456');
    expect(effectiveRoleColor(cpp, 'string', custom, false)).toBe(languageLightColors(cpp).string);
    const style = paletteStyle(cpp, resolveTheme(custom, false));
    expect(style['--tok-keyword']).toBe('#FF1166');
    expect(style['--tok-comment']).toBe('#123456');
  });

  it('el tema Sistema sigue al sistema operativo', () => {
    const system = BUILTIN_THEMES[0];
    expect(resolveTheme(system, false).base).toBe('light');
    expect(resolveTheme(system, true).base).toBe('dark');
    expect(resolveTheme(system, true).editor.bg).toBe('#16181d');
  });

  it('valida temas importados y rechaza formatos inválidos', () => {
    const base = BUILTIN_THEMES[1];
    const valid = validateTheme({
      id: 'importado-1',
      name: 'Importado',
      base: 'dark',
      ui: { accent: '#112233' },
      languages: { python: { keyword: '#abcdef', inventado: '#000000' } },
    });
    expect(valid).not.toBeNull();
    expect(valid?.id).toBe('importado-1');
    expect(valid?.ui.accent).toBe('#112233');
    expect(valid?.languages.python).toEqual({ keyword: '#ABCDEF' });
    expect(validateTheme({ id: '../malo', name: 'X', base: 'light' })).toBeNull();
    expect(validateTheme({ id: 'ok', name: '', base: 'light' })).toBeNull();
    expect(validateTheme({ id: 'ok', name: 'X', base: 'neon' })).toBeNull();
    expect(validateTheme(null)).toBeNull();
    expect(base.id).toBe('light');
  });

  it('avisa cuando un color no cumple contraste WCAG AA', () => {
    expect(contrastWarning('#000000', '#ffffff')).toBeNull();
    expect(contrastWarning('#767676', '#ffffff')).toBeNull();
    expect(contrastWarning('#cccccc', '#ffffff')).toContain('WCAG AA');
  });

  it('los temas integrados tienen buen contraste en sus colores principales', () => {
    for (const theme of BUILTIN_THEMES.filter((item) => item.base !== 'system')) {
      for (const role of ['keyword', 'string', 'comment', 'number'] as Role[]) {
        expect(contrastWarning(theme.roles[role], theme.editor.bg), `${theme.id}/${role}`).toBeNull();
      }
    }
  });

  it('aplica las variables CSS del tema al documento', () => {
    const store = new Map<string, string>();
    const dataset: Record<string, string> = {};
    const previousDocument = (globalThis as { document?: unknown }).document;
    (globalThis as { document?: unknown }).document = {
      documentElement: {
        dataset,
        style: { setProperty: (name: string, value: string) => store.set(name, value) },
      },
    };
    try {
      applyThemeToDocument(BUILTIN_THEMES[2], false);
      expect(dataset.theme).toBe('dark');
      expect(store.get('--editor-bg')).toBe('#16181d');
      expect(store.get('--accent')).toBe('#5cb8ff');
    } finally {
      (globalThis as { document?: unknown }).document = previousDocument;
    }
  });
});

describe('cargador de CodeMirror', () => {
  it('crea una extensión para cada lenguaje sin errores', () => {
    for (const language of allLanguagesList()) {
      expect(() => languageExtension(language.id), language.id).not.toThrow();
    }
    expect(() => languageExtension('no-existe')).not.toThrow();
  });

  it('resuelve lenguajes incrustados para Markdown y HTML', () => {
    expect(nestedLanguageFor('ts')).toBeTruthy();
    expect(nestedLanguageFor('python')).toBeTruthy();
    expect(nestedLanguageFor('cpp')).toBeTruthy();
    expect(nestedLanguageFor('rust')).toBeTruthy();
    expect(nestedLanguageFor('shell')).toBeTruthy();
    expect(nestedLanguageFor('bash')).toBeTruthy();
    expect(nestedLanguageFor('no-existe-xyz')).toBeNull();
  });
});

describe('etiquetas de lenguaje', () => {
  it('muestra el nombre del lenguaje detectado', () => {
    expect(languageLabel('C:/src/main.rs')).toBe('Rust');
    expect(languageLabel('C:/src/app.tsx')).toBe('TypeScript');
    expect(languageLabel('C:/repo/Makefile')).toBe('Makefile');
    expect(languageLabel('C:/repo/Dockerfile')).toBe('Dockerfile');
    expect(languageLabel('C:/repo/Cargo.toml')).toBe('TOML');
    expect(languageLabel('C:/datos.xyz')).toBe('XYZ');
    expect(languageLabel('C:/nota.txt')).toBe('Texto plano');
  });
});
