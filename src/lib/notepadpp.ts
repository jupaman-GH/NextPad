import { t } from './i18n';
import type { Settings } from './ipc';
import type { Role } from '../languages/types';

/** Importación de ajustes de Notepad++ (`config.xml` y `stylers.xml`). */

export interface NotepadppThemeSource {
  name: string;
  base: 'light';
  roles: Partial<Record<Role, string>>;
  languages: Record<string, Partial<Record<Role, string>>>;
}

export interface NotepadppImport {
  settings: Partial<Settings>;
  theme: NotepadppThemeSource | null;
  notes: string[];
}

function parseAttrs(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([A-Za-z_][\w:-]*)\s*=\s*"([^"]*)"/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(tag)) !== null) {
    attrs[match[1]] = match[2];
  }
  return attrs;
}

function findGuiConfig(xml: string, name: string): Record<string, string> | null {
  const re = new RegExp(`<GUIConfig\\s+name="${name}"([^>]*?)\\/?>`, 'i');
  const match = re.exec(xml);
  return match ? parseAttrs(match[1]) : null;
}

const LEXER_LANGUAGES: Record<string, string> = {
  cpp: 'cpp',
  c: 'c',
  cs: 'cs',
  java: 'java',
  python: 'python',
  xml: 'xml',
  hypertext: 'html',
  css: 'css',
  javascript: 'javascript',
  json: 'json',
  sql: 'sql',
  rust: 'rust',
  go: 'go',
  php: 'php',
  ruby: 'ruby',
  lua: 'lua',
  markdown: 'markdown',
  yaml: 'yaml',
  dos: 'batch',
  bash: 'bash',
  powershell: 'powershell',
};

const STYLE_ROLES: Record<string, Role> = {
  DEFAULT: 'default',
  COMMENT: 'comment',
  COMMENTLINE: 'comment',
  COMMENTDOC: 'commentDoc',
  COMMENTBLOCK: 'comment',
  NUMBER: 'number',
  KEYWORD: 'keyword',
  KEYWORD1: 'keyword',
  KEYWORD2: 'keyword',
  KEYWORD3: 'keyword',
  KEYWORD4: 'keyword',
  STRING: 'string',
  CHAR: 'character',
  OPERATOR: 'operator',
  PREPROCESSOR: 'preprocessor',
  IDENTIFIER: 'variable',
  FUNC: 'function',
  VARIABLE: 'variable',
  TYPE: 'type',
  TAG: 'tag',
  ATTRIBUTE: 'attribute',
  VALUE: 'value',
  PROPERTY: 'property',
  ENTITY: 'constant',
  INSTRUCTION: 'keyword',
  MARKUP: 'heading',
  ERROR: 'error',
};

function colorFrom(value: string | undefined, fallback?: string): string | null {
  if (!value) {
    return fallback ?? null;
  }
  const hex = value.trim().replace(/^#/, '').toUpperCase();
  if (/^[0-9A-F]{6}$/.test(hex)) {
    return `#${hex}`;
  }
  return fallback ?? null;
}

function parseStylers(xml: string): NotepadppImport['theme'] {
  const roles: Partial<Record<Role, string>> = {};
  const languages: Record<string, Partial<Record<Role, string>>> = {};

  const defaultStyle = /<WidgetStyle\s+name="Default Style"([^>]*)\/?>/i.exec(xml);
  if (defaultStyle) {
    const attrs = parseAttrs(defaultStyle[1]);
    const fg = colorFrom(attrs.fgColor);
    if (fg) {
      roles.default = fg;
    }
  }

  const lexerRe = /<LexerType\s+name="([^"]+)"[^>]*>([\s\S]*?)<\/LexerType>/gi;
  let lexer: RegExpExecArray | null;
  while ((lexer = lexerRe.exec(xml)) !== null) {
    const languageId = LEXER_LANGUAGES[lexer[1].toLowerCase()];
    if (!languageId) {
      continue;
    }
    const target: Partial<Record<Role, string>> = {};
    const styleRe = /<WordsStyle\s+([^>]*?)\/?>/gi;
    let style: RegExpExecArray | null;
    while ((style = styleRe.exec(lexer[2])) !== null) {
      const attrs = parseAttrs(style[1]);
      const styleName = (attrs.name ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      const role = STYLE_ROLES[styleName];
      const fg = colorFrom(attrs.fgColor);
      if (role && fg && !target[role]) {
        target[role] = fg;
      }
    }
    if (Object.keys(target).length > 0) {
      languages[languageId] = target;
    }
  }

  if (Object.keys(roles).length === 0 && Object.keys(languages).length === 0) {
    return null;
  }
  return { name: 'Notepad++ (importado)', base: 'light', roles, languages };
}

/** Lee `config.xml` y opcionalmente `stylers.xml` de Notepad++. */
export function importNotepadpp(configXml: string, stylersXml?: string | null): NotepadppImport {
  const settings: Partial<Settings> = {};
  const notes: string[] = [];

  const tab = findGuiConfig(configXml, 'TabSetting');
  if (tab) {
    const size = Number(tab.size);
    if (Number.isFinite(size) && size >= 1) {
      settings.tabSize = Math.max(1, Math.min(16, Math.round(size)));
    }
    if (/^yes$/i.test(tab.replaceBySpace ?? '')) {
      notes.push(t("Tabulación con espacios."));
    } else if (/^no$/i.test(tab.replaceBySpace ?? '')) {
      notes.push(t("Tabulación con tabuladores."));
    }
  }

  const wrap = /name="Scintilla"[\s\S]*?wrap="(yes|no)"/i.exec(configXml);
  if (wrap) {
    settings.wordWrap = wrap[1].toLowerCase() === 'yes';
  }

  let theme: NotepadppImport['theme'] = null;
  if (stylersXml) {
    theme = parseStylers(stylersXml);
    if (theme && typeof theme.roles.default === 'string') {
      // La fuente por defecto de Notepad++ está en stylers.xml (Default Style).
      const defaultStyle = /<WidgetStyle\s+name="Default Style"([^>]*)\/?>/i.exec(stylersXml);
      if (defaultStyle) {
        const attrs = parseAttrs(defaultStyle[1]);
        if (attrs.fontName) {
          settings.editorFont = attrs.fontName.trim().slice(0, 80);
        }
        const size = Number(attrs.fontSize);
        if (Number.isFinite(size) && size >= 8) {
          settings.editorFontSize = Math.max(8, Math.min(48, Math.round(size)));
        }
      }
    }
  }

  if (Object.keys(settings).length === 0 && !theme) {
    notes.push(t("No se encontraron ajustes compatibles en los archivos XML."));
  }
  return { settings, theme, notes };
}
