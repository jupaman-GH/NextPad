import { describe, expect, it } from 'vitest';
import { renderMarkdown, escapeHtml } from './markdown';
import { expandSnippet, findSnippetAt, sanitizeSnippets, snippetAtCursor } from './snippets';
import { htmlToMarkdown } from './paste';
import { quickToggleTheme } from './themeQuick';
import { computeLineChanges, fileGitLabel, gitSummary } from './git';
import { buildSettingsExport, parseSettingsExport } from './settingsExport';
import { importNotepadpp } from './notepadpp';
import { spellcheckEnabled } from '../editor/CodeEditor';
import { resolveShortcut } from './shortcuts';
import { BUILTIN_THEMES } from '../themes/theme';
import type { Settings } from './ipc';

const baseSettings: Settings = {
  theme: 'system',
  themeId: 'system',
  editorFont: 'Cascadia Mono',
  editorFontSize: 14,
  wordWrap: false,
  showStatusBar: true,
  showWhitespace: false,
  indentGuides: true,
  tabSize: 4,
  restoreSession: true,
  maxRecent: 10,
  sidebarWidth: 280,
  showSidebar: true,
  sidePanelOpen: true,
  language: 'es',
  workspace: '',
  minimap: false,
  breadcrumb: true,
  autoClosePairs: true,
  formatOnSave: false,
  formatOnOpen: false,
  autoDetectLanguage: true,
  autoDetectMaxKb: 256,
  autosave: false,
  autosaveDelayMs: 30000,
  editorConfig: true,
  spellcheck: false,
  formatterPaths: {},
  snippets: [],
};

describe('vista previa Markdown', () => {
  it('convierte encabezados, listas, citas, código y énfasis', () => {
    const html = renderMarkdown(
      '# Título\n\nTexto con **negrita**, *cursiva*, `código` y ~~tachado~~.\n\n- uno\n- dos\n\n> cita\n\n```ts\nconst a = 1 < 2;\n```\n\n---',
    );
    expect(html).toContain('<h1>Título</h1>');
    expect(html).toContain('<strong>negrita</strong>');
    expect(html).toContain('<em>cursiva</em>');
    expect(html).toContain('<code>código</code>');
    expect(html).toContain('<del>tachado</del>');
    expect(html).toContain('<ul>');
    expect(html).toContain('<li>uno</li>');
    expect(html).toContain('<blockquote><p>cita</p></blockquote>');
    expect(html).toContain('<pre><code class="lang-ts">const a = 1 &lt; 2;</code></pre>');
    expect(html).toContain('<hr />');
  });

  it('escapa HTML y bloquea enlaces peligrosos', () => {
    expect(escapeHtml('<script>"x"</script>')).toBe('&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
    const html = renderMarkdown('<b>no</b> [malo](javascript:alert(1)) [bueno](https://example.com)');
    expect(html).not.toContain('<b>no</b>');
    expect(html).not.toContain('href="javascript');
    expect(html).toContain('<a href="https://example.com" target="_blank" rel="noreferrer">bueno</a>');
    expect(html).toContain('&lt;b&gt;no&lt;/b&gt;');
  });
});

describe('snippets', () => {
  it('sanea la lista y descarta disparadores inválidos o repetidos', () => {
    const clean = sanitizeSnippets([
      { name: '', trigger: ' fecha ', body: '${date}' },
      { name: 'Repetido', trigger: 'FECHA', body: 'otra' },
      { name: 'Malo', trigger: 'con espacio', body: 'x' },
      { name: 'Vacío', trigger: 'vac', body: '' },
      { name: 'Firma', trigger: 'firma', body: '-- Ana' },
      'basura',
    ]);
    expect(clean).toEqual([
      { name: 'fecha', trigger: 'fecha', body: '${date}' },
      { name: 'Firma', trigger: 'firma', body: '-- Ana' },
    ]);
    expect(sanitizeSnippets('nada')).toEqual([]);
  });

  it('expande variables de fecha/hora y la posición del cursor', () => {
    const now = new Date(2026, 11, 30, 9, 5);
    const expanded = expandSnippet('Fecha: ${date} ${time}\n${cursor}fin', now);
    expect(expanded.text).toBe('Fecha: 2026-12-30 09:05\nfin');
    expect(expanded.cursorOffset).toBe('Fecha: 2026-12-30 09:05\n'.length);
    expect(expandSnippet('${datetime}', now).text).toBe('2026-12-30 09:05');
  });

  it('encuentra el disparador al final del cursor y lo inserta', () => {
    const snippets = [
      { name: 'Fecha', trigger: 'fecha', body: '${date}' },
      { name: 'Firma', trigger: 'firma', body: '-- Ana\n${cursor}--' },
    ];
    const now = new Date(2026, 0, 2, 3, 4);
    const doc = 'Hoy es fecha';
    expect(findSnippetAt(doc, doc.length, snippets, now)).toEqual({
      from: 7,
      to: 12,
      insert: '2026-01-02',
      cursorOffset: 10,
    });
    expect(findSnippetAt('x fecha más', 8, snippets, now)).toBeNull();
    expect(findSnippetAt(doc, 4, snippets, now)).toBeNull();
    expect(snippetAtCursor('abc', 1, snippets[1], now)).toEqual({
      from: 1,
      to: 1,
      insert: '-- Ana\n--',
      cursorOffset: 7,
    });
  });
});

describe('pegar con formato', () => {
  it('convierte HTML común a Markdown', () => {
    const md = htmlToMarkdown(
      '<h2>Hola</h2><p>Texto <strong>fuerte</strong> y <em>suave</em> con <code>código</code>.</p><ul><li>uno</li><li><a href="https://x.test">dos</a></li></ul><pre><code>let a = 1 &lt; 2;</code></pre>',
    );
    expect(md).toContain('## Hola');
    expect(md).toContain('**fuerte**');
    expect(md).toContain('*suave*');
    expect(md).toContain('`código`');
    expect(md).toContain('- uno');
    expect(md).toContain('[dos](https://x.test)');
    expect(md).toContain('```\nlet a = 1 < 2;\n```');
    expect(htmlToMarkdown('<script>alert(1)</script><p>ok</p>')).toBe('ok');
    expect(htmlToMarkdown('   ')).toBe('');
  });
});

describe('interruptor rápido de tema', () => {
  it('alterna entre claro y oscuro', () => {
    const light = BUILTIN_THEMES.find((theme) => theme.id === 'light')!;
    const dark = BUILTIN_THEMES.find((theme) => theme.id === 'dark')!;
    const system = BUILTIN_THEMES.find((theme) => theme.id === 'system')!;
    expect(quickToggleTheme(light, false)).toBe('dark');
    expect(quickToggleTheme(dark, false)).toBe('light');
    expect(quickToggleTheme(system, false)).toBe('dark');
    expect(quickToggleTheme(system, true)).toBe('light');
  });
});

describe('Git mínimo', () => {
  it('calcula líneas añadidas, modificadas y eliminadas', () => {
    const head = 'uno\ndos\ntres\ncuatro\n';
    const current = 'uno\nDOS\ncuatro\ncinco\n';
    const changes = computeLineChanges(head, current);
    expect(changes.modified).toEqual([2]);
    expect(changes.added).toEqual([4]);
    expect(changes.deletedAt).toContain(2);

    expect(computeLineChanges(null, 'a\nb\n')).toEqual({ added: [1, 2], modified: [], deletedAt: [] });
    expect(computeLineChanges(head, head)).toEqual({ added: [], modified: [], deletedAt: [] });
  });

  it('resume el estado y localiza el archivo en los cambios', () => {
    const status = {
      branch: 'main',
      changes: [
        { path: 'src/app.ts', status: 'modified' as const },
        { path: 'nuevo.txt', status: 'untracked' as const },
      ],
    };
    expect(gitSummary(status)).toBe('⎇ main · 2 cambio(s)');
    expect(gitSummary({ branch: 'main', changes: [] })).toBe('⎇ main');
    expect(gitSummary(null)).toBeNull();
    expect(fileGitLabel(status, 'C:/repo/src/app.ts')).toBe('modified');
    expect(fileGitLabel(status, 'C:/repo/otro.txt')).toBeNull();
  });
});

describe('exportar e importar ajustes', () => {
  it('hace un viaje de ida y vuelta y rechaza archivos inválidos', () => {
    const settings: Settings = {
      ...baseSettings,
      editorFont: 'Fira Code',
      wordWrap: true,
      spellcheck: true,
      formatterPaths: { prettier: 'C:/tools/prettier.cmd' },
      snippets: [{ name: 'Fecha', trigger: 'fecha', body: '${date}' }],
    };
    const text = buildSettingsExport(settings, [{ id: 'mio' }]);
    const parsed = parseSettingsExport(text, baseSettings);
    expect(parsed.settings).toEqual(settings);
    expect(parsed.themes).toEqual([{ id: 'mio' }]);

    expect(() => parseSettingsExport('no es json', baseSettings)).toThrow(/JSON/);
    expect(() => parseSettingsExport('{"format":"otra"}', baseSettings)).toThrow(/no es una exportación/);

    // Campos desconocidos y tipos erróneos se ignoran.
    const partial = JSON.stringify({
      format: 'nextpad-settings',
      version: 1,
      settings: { editorFontSize: 'grande', wordWrap: true, extras: 1, snippets: [{ trigger: 'ok', body: 'x' }] },
    });
    const merged = parseSettingsExport(partial, baseSettings);
    expect(merged.settings.editorFontSize).toBe(14);
    expect(merged.settings.wordWrap).toBe(true);
    expect(merged.settings.snippets).toEqual([{ name: 'ok', trigger: 'ok', body: 'x' }]);
  });
});

describe('importar ajustes de Notepad++', () => {
  it('lee config.xml y stylers.xml y crea ajustes y tema', () => {
    const config = `<?xml version="1.0"?><NotepadPlus>
      <GUIConfigs>
        <GUIConfig name="TabSetting" size="2" replaceBySpace="yes" />
        <GUIConfig name="Scintilla" wrap="yes" />
      </GUIConfigs></NotepadPlus>`;
    const stylers = `<NotepadPlus><LexerStyles>
      <LexerType name="cpp" desc="C++">
        <WordsStyle name="DEFAULT" fgColor="000000" />
        <WordsStyle name="COMMENT" fgColor="008000" />
        <WordsStyle name="KEYWORD" fgColor="0000FF" />
        <WordsStyle name="NUMBER" fgColor="FF8000" />
      </LexerType>
      <LexerType name="desconocido"><WordsStyle name="COMMENT" fgColor="123456" /></LexerType>
      </LexerStyles>
      <GlobalStyles><WidgetStyle name="Default Style" fontName="Consolas" fontSize="12" fgColor="222222" /></GlobalStyles>
    </NotepadPlus>`;
    const result = importNotepadpp(config, stylers);
    expect(result.settings).toEqual({
      tabSize: 2,
      wordWrap: true,
      editorFont: 'Consolas',
      editorFontSize: 12,
    });
    expect(result.theme?.base).toBe('light');
    expect(result.theme?.roles.default).toBe('#222222');
    expect(result.theme?.languages.cpp).toEqual({
      default: '#000000',
      comment: '#008000',
      keyword: '#0000FF',
      number: '#FF8000',
    });
    expect(Object.keys(result.theme?.languages ?? {})).toEqual(['cpp']);

    const empty = importNotepadpp('<NotepadPlus/>', null);
    expect(empty.settings).toEqual({});
    expect(empty.theme).toBeNull();
    expect(empty.notes.join(' ')).toContain('No se encontraron');
  });
});

describe('corrector ortográfico y atajos', () => {
  it('solo activa el corrector en texto plano y Markdown', () => {
    expect(spellcheckEnabled('text', true)).toBe(true);
    expect(spellcheckEnabled('markdown', true)).toBe(true);
    expect(spellcheckEnabled('rust', true)).toBe(false);
    expect(spellcheckEnabled('text', false)).toBe(false);
  });

  it('resuelve Ctrl+Shift+V como pegar texto plano', () => {
    expect(
      resolveShortcut({ key: 'V', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }),
    ).toBe('pastePlain');
    expect(
      resolveShortcut({ key: 'v', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }),
    ).toBeNull();
  });
});
