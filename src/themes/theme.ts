import { t } from '../lib/i18n';
import { ROLES, type Language, type Role } from '../languages/types';
import { languageLightColors } from '../languages/registry';
import {
  DEFAULT_EDITOR_OPACITY,
  clampEditorOpacity,
  clampWindowOpacity,
  editorMaterialStyle,
  frostedPanelStyle,
  materialStyle,
} from '../lib/material';

export type ThemeBase = 'light' | 'dark' | 'high-contrast' | 'system';
export type MaterialType = 'solid' | 'mica' | 'micaAlt' | 'acrylic' | 'diffuse';

export interface ThemeMaterial {
  type: MaterialType;
  tint: string;
  /** Tinte del área central (editor y paneles). Vacío = usa el fondo del editor. */
  editorTint: string;
  /** Opacidad de barras y bordes (0..1). */
  opacity: number;
  /** Opacidad del editor y los paneles (0.30..1): tiene un mínimo de lectura. */
  editorOpacity: number;
}

export interface ThemeEffects {
  animations: boolean;
  effects3d: boolean;
  speed: number;
}

export interface EditorColors {
  bg: string;
  text: string;
  cursor: string;
  selection: string;
  selectionInactive: string;
  activeLine: string;
  gutterBg: string;
  gutterText: string;
  indentGuide: string;
  searchMatch: string;
}

export interface UiColors {
  accent: string;
  accentHover: string;
  accentText: string;
  windowBg: string;
  titlebarBg: string;
  toolbarBg: string;
  surface: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  tabActive: string;
  danger: string;
}

export interface Theme {
  id: string;
  name: string;
  base: ThemeBase;
  builtin: boolean;
  material: ThemeMaterial;
  effects: ThemeEffects;
  ui: UiColors;
  editor: EditorColors;
  roles: Record<Role, string>;
  /** Sobrescrituras del usuario: { [languageId]: { [role]: '#RRGGBB' } } */
  languages: Record<string, Partial<Record<Role, string>>>;
}

export const UI_TOKEN_LABELS: Record<keyof UiColors, string> = {
  accent: 'Acento',
  accentHover: 'Acento al pasar',
  accentText: 'Texto sobre acento',
  windowBg: 'Fondo de ventana',
  titlebarBg: 'Barra de título',
  toolbarBg: 'Barra de herramientas',
  surface: 'Superficie',
  border: 'Borde',
  textPrimary: 'Texto principal',
  textSecondary: 'Texto secundario',
  tabActive: 'Pestaña activa',
  danger: 'Peligro',
};

export const EDITOR_COLOR_LABELS: Record<keyof EditorColors, string> = {
  bg: 'Fondo',
  text: 'Texto',
  cursor: 'Cursor',
  selection: 'Selección',
  selectionInactive: 'Selección inactiva',
  activeLine: 'Línea actual',
  gutterBg: 'Fondo de márgenes',
  gutterText: 'Número de línea',
  indentGuide: 'Guías de indentación',
  searchMatch: 'Coincidencia de búsqueda',
};

export const ROLE_LABELS: Record<Role, string> = {
  default: 'Texto normal',
  keyword: 'Palabras clave',
  type: 'Tipos',
  builtin: 'Funciones integradas',
  function: 'Funciones',
  variable: 'Variables',
  parameter: 'Parámetros',
  constant: 'Constantes',
  number: 'Números',
  string: 'Cadenas',
  stringEscape: 'Escapes de cadena',
  character: 'Caracteres',
  regex: 'Expresiones regulares',
  verbatim: 'Texto literal',
  operator: 'Operadores',
  punctuation: 'Puntuación',
  comment: 'Comentarios',
  commentDoc: 'Comentarios de documentación',
  preprocessor: 'Preprocesador',
  annotation: 'Anotaciones / atributos',
  decorator: 'Decoradores',
  tag: 'Etiquetas',
  attribute: 'Atributos',
  value: 'Valores de atributo',
  property: 'Propiedades',
  namespace: 'Espacios de nombres',
  error: 'Errores',
  invalid: 'Inválido',
  link: 'Enlaces',
  heading: 'Encabezados',
  diffAdded: 'Diff: añadido',
  diffRemoved: 'Diff: eliminado',
  diffChanged: 'Diff: cambiado',
  diffHeader: 'Diff: cabecera',
  markupBold: 'Markdown: negrita',
  markupItalic: 'Markdown: cursiva',
  markupStrike: 'Markdown: tachado',
  markupCode: 'Markdown: código',
  markupQuote: 'Markdown: cita',
  markupList: 'Markdown: lista',
};

const LIGHT_ROLES: Record<Role, string> = {
  default: '#1b1f24', keyword: '#0000FF', type: '#267F99', builtin: '#795E26',
  function: '#795E26', variable: '#001080', parameter: '#001080', constant: '#0070C1',
  number: '#B35C00', string: '#A31515', stringEscape: '#EE0000', character: '#A31515',
  regex: '#811F3F', verbatim: '#A31515', operator: '#000080', punctuation: '#1b1f24',
  comment: '#008000', commentDoc: '#008080', preprocessor: '#804000',
  annotation: '#FF8000', decorator: '#FF8000', tag: '#8000FF', attribute: '#FF0000',
  value: '#0000FF', property: '#0000FF', namespace: '#267F99', error: '#FF0000',
  invalid: '#FF0000', link: '#0000AA', heading: '#0000FF', diffAdded: '#0080FF',
  diffRemoved: '#808040', diffChanged: '#FF8000', diffHeader: '#8000FF',
  markupBold: '#000000', markupItalic: '#000000', markupStrike: '#808080',
  markupCode: '#000088', markupQuote: '#555555', markupList: '#555555',
};

const DARK_ROLES: Record<Role, string> = {
  default: '#d7dce4', keyword: '#569CD6', type: '#4EC9B0', builtin: '#DCDCAA',
  function: '#DCDCAA', variable: '#9CDCFE', parameter: '#9CDCFE', constant: '#4FC1FF',
  number: '#B5CEA8', string: '#CE9178', stringEscape: '#D7BA7D', character: '#CE9178',
  regex: '#D16969', verbatim: '#CE9178', operator: '#D4D4D4', punctuation: '#D4D4D4',
  comment: '#6A9955', commentDoc: '#608B4E', preprocessor: '#9B9B9B',
  annotation: '#DCDCAA', decorator: '#DCDCAA', tag: '#569CD6', attribute: '#9CDCFE',
  value: '#CE9178', property: '#9CDCFE', namespace: '#4EC9B0', error: '#F44747',
  invalid: '#F44747', link: '#3794FF', heading: '#569CD6', diffAdded: '#8CC265',
  diffRemoved: '#F14C4C', diffChanged: '#E2C08D', diffHeader: '#569CD6',
  markupBold: '#D4D4D4', markupItalic: '#D4D4D4', markupStrike: '#808080',
  markupCode: '#CE9178', markupQuote: '#6A9955', markupList: '#6796E6',
};

const CONTRAST_ROLES: Record<Role, string> = {
  default: '#ffffff', keyword: '#ffff00', type: '#00ffff', builtin: '#00ff00',
  function: '#00ff00', variable: '#ffffff', parameter: '#ffffff', constant: '#00ffff',
  number: '#ff80ff', string: '#ffaa00', stringEscape: '#ff80ff', character: '#ffaa00',
  regex: '#ff80ff', verbatim: '#ffaa00', operator: '#ffffff', punctuation: '#ffffff',
  comment: '#00ff00', commentDoc: '#00ff99', preprocessor: '#ff80ff',
  annotation: '#ffff00', decorator: '#ffff00', tag: '#00ffff', attribute: '#ffff00',
  value: '#ffaa00', property: '#00ffff', namespace: '#00ffff', error: '#ff5555',
  invalid: '#ff5555', link: '#00ffff', heading: '#ffff00', diffAdded: '#00ff00',
  diffRemoved: '#ff5555', diffChanged: '#ffff00', diffHeader: '#00ffff',
  markupBold: '#ffffff', markupItalic: '#ffffff', markupStrike: '#bfbfbf',
  markupCode: '#ffaa00', markupQuote: '#00ff00', markupList: '#00ffff',
};

const LIGHT_UI: UiColors = {
  accent: '#2563eb', accentHover: '#1e53c7', accentText: '#ffffff',
  windowBg: '#f3f5f8', titlebarBg: '#e9edf3', toolbarBg: '#f3f5f8',
  surface: '#ffffff', border: '#dde3ea', textPrimary: '#171a1f',
  textSecondary: '#5b6575', tabActive: '#ffffff', danger: '#d13438',
};

const DARK_UI: UiColors = {
  accent: '#5cb8ff', accentHover: '#7fcbff', accentText: '#0b1520',
  windowBg: '#15171c', titlebarBg: '#111317', toolbarBg: '#15171c',
  surface: '#1c1f26', border: '#2c323d', textPrimary: '#e8ecf1',
  textSecondary: '#a4adbc', tabActive: '#232730', danger: '#ff6b6b',
};

const CONTRAST_UI: UiColors = {
  accent: '#ffff00', accentHover: '#ffff66', accentText: '#000000',
  windowBg: '#000000', titlebarBg: '#000000', toolbarBg: '#000000',
  surface: '#000000', border: '#ffffff', textPrimary: '#ffffff',
  textSecondary: '#f0f0f0', tabActive: '#000000', danger: '#ff5555',
};

const LIGHT_EDITOR: EditorColors = {
  bg: '#ffffff', text: '#1b1f24', cursor: '#1b1f24', selection: '#2563eb',
  selectionInactive: '#9ca3af', activeLine: '#f2f6fc', gutterBg: '#ffffff',
  gutterText: '#6b7280', indentGuide: '#d5dbe3', searchMatch: '#f59e0b',
};

const DARK_EDITOR: EditorColors = {
  bg: '#16181d', text: '#d7dce4', cursor: '#d7dce4', selection: '#5cb8ff',
  selectionInactive: '#4b5563', activeLine: '#1d222b', gutterBg: '#16181d',
  gutterText: '#7d8798', indentGuide: '#2c323d', searchMatch: '#f59e0b',
};

const CONTRAST_EDITOR: EditorColors = {
  bg: '#000000', text: '#ffffff', cursor: '#ffffff', selection: '#00ffff',
  selectionInactive: '#808080', activeLine: '#1a1a1a', gutterBg: '#000000',
  gutterText: '#ffffff', indentGuide: '#666666', searchMatch: '#ffff00',
};

const DEFAULT_MATERIAL: ThemeMaterial = {
  type: 'solid',
  tint: '#2563eb',
  editorTint: '',
  opacity: 0.65,
  editorOpacity: DEFAULT_EDITOR_OPACITY,
};
const DEFAULT_EFFECTS: ThemeEffects = { animations: true, effects3d: true, speed: 1 };

export const BUILTIN_THEMES: Theme[] = [
  {
    id: 'system', name: 'Sistema', base: 'system', builtin: true,
    material: { ...DEFAULT_MATERIAL }, effects: { ...DEFAULT_EFFECTS },
    ui: { ...LIGHT_UI }, editor: { ...LIGHT_EDITOR }, roles: { ...LIGHT_ROLES }, languages: {},
  },
  {
    id: 'light', name: 'Claro', base: 'light', builtin: true,
    material: { ...DEFAULT_MATERIAL }, effects: { ...DEFAULT_EFFECTS },
    ui: { ...LIGHT_UI }, editor: { ...LIGHT_EDITOR }, roles: { ...LIGHT_ROLES }, languages: {},
  },
  {
    id: 'dark', name: 'Oscuro', base: 'dark', builtin: true,
    material: { ...DEFAULT_MATERIAL }, effects: { ...DEFAULT_EFFECTS },
    ui: { ...DARK_UI }, editor: { ...DARK_EDITOR }, roles: { ...DARK_ROLES }, languages: {},
  },
  {
    id: 'contrast', name: 'Alto contraste', base: 'high-contrast', builtin: true,
    material: { ...DEFAULT_MATERIAL }, effects: { ...DEFAULT_EFFECTS },
    ui: { ...CONTRAST_UI }, editor: { ...CONTRAST_EDITOR }, roles: { ...CONTRAST_ROLES }, languages: {},
  },
];

export function cloneTheme(theme: Theme): Theme {
  return JSON.parse(JSON.stringify(theme)) as Theme;
}

/** Tema con colores concretos: 'system' se resuelve según el sistema operativo. */
export function resolveTheme(theme: Theme, systemDark: boolean): Theme {
  if (theme.base !== 'system') {
    return theme;
  }
  const preset = BUILTIN_THEMES.find((item) => item.id === (systemDark ? 'dark' : 'light')) as Theme;
  return {
    ...preset,
    id: theme.id,
    name: theme.name,
    material: theme.material,
    effects: theme.effects,
    languages: theme.languages,
  };
}

export function themeBaseClass(theme: Theme): 'light' | 'dark' {
  return theme.base === 'light' ? 'light' : 'dark';
}

/** Paleta efectiva de roles para un lenguaje: override del usuario > paleta clara original > tema. */
export function languagePalette(language: Language | null, theme: Theme): Record<Role, string> {
  const resolved = resolveTheme(theme, false);
  const palette: Record<Role, string> = { ...resolved.roles };
  if (language) {
    if (resolved.base === 'light') {
      const light = languageLightColors(language);
      for (const [role, color] of Object.entries(light)) {
        if (color) palette[role as Role] = color;
      }
    }
    const overrides = resolved.languages[language.id] ?? {};
    for (const [role, color] of Object.entries(overrides)) {
      if (color) palette[role as Role] = color;
    }
  }
  return palette;
}

/** Color efectivo de un rol para el editor de temas. */
export function effectiveRoleColor(
  language: Language | null,
  role: Role,
  theme: Theme,
  systemDark: boolean,
): string {
  const resolved = resolveTheme(theme, systemDark);
  const override = language ? resolved.languages[language.id]?.[role] : undefined;
  if (override) return override;
  if (language && resolved.base === 'light') {
    const light = languageLightColors(language)[role];
    if (light) return light;
  }
  return resolved.roles[role];
}

export function paletteStyle(language: Language | null, theme: Theme): Record<string, string> {
  const palette = languagePalette(language, theme);
  const style: Record<string, string> = {};
  for (const role of ROLES) {
    style[`--tok-${role}`] = palette[role];
  }
  return style;
}

export function validateTheme(raw: unknown): Theme | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Partial<Theme>;
  if (typeof data.id !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(data.id)) return null;
  if (typeof data.name !== 'string' || !data.name.trim()) return null;
  if (!data.base || !['light', 'dark', 'high-contrast'].includes(data.base)) return null;
  const sample = cloneTheme(BUILTIN_THEMES[1]);
  const theme: Theme = {
    id: data.id,
    name: data.name.trim().slice(0, 60),
    base: data.base,
    builtin: false,
    material: {
      ...sample.material,
      ...(data.material ?? {}),
      editorTint:
        typeof data.material?.editorTint === 'string' && /^#[0-9a-fA-F]{6}$/.test(data.material.editorTint)
          ? data.material.editorTint.toUpperCase()
          : '',
      opacity: clampWindowOpacity(Number(data.material?.opacity)),
      editorOpacity: clampEditorOpacity(Number(data.material?.editorOpacity)),
    },
    effects: { ...sample.effects, ...(data.effects ?? {}) },
    ui: { ...sample.ui, ...(data.ui ?? {}) },
    editor: { ...sample.editor, ...(data.editor ?? {}) },
    roles: { ...sample.roles },
    languages: {},
  };
  const basePreset =
    data.base === 'dark' ? BUILTIN_THEMES[2] : data.base === 'high-contrast' ? BUILTIN_THEMES[3] : BUILTIN_THEMES[1];
  theme.roles = { ...basePreset.roles, ...(data.roles ?? {}) } as Record<Role, string>;
  if (data.languages && typeof data.languages === 'object') {
    for (const [langId, roles] of Object.entries(data.languages)) {
      if (!roles || typeof roles !== 'object') continue;
      const clean: Partial<Record<Role, string>> = {};
      for (const [role, color] of Object.entries(roles)) {
        if (ROLES.includes(role as Role) && typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color)) {
          clean[role as Role] = color.toUpperCase();
        }
      }
      theme.languages[langId] = clean;
    }
  }
  return theme;
}

/** Aplica los tokens del tema como variables CSS en la raíz del documento. */
export function applyThemeToDocument(theme: Theme, systemDark: boolean): void {
  const resolved = resolveTheme(theme, systemDark);
  const root = document.documentElement;
  root.dataset.theme = themeBaseClass(resolved);
  root.dataset.themeId = resolved.id;
  root.dataset.animations = resolved.effects.animations ? 'on' : 'off';
  root.dataset.effects3d = resolved.effects.effects3d ? 'on' : 'off';
  const style = root.style;
  const ui = resolved.ui;
  style.setProperty('--accent', ui.accent);
  style.setProperty('--accent-hover', ui.accentHover);
  style.setProperty('--accent-text', ui.accentText);
  style.setProperty('--window-bg', ui.windowBg);
  style.setProperty('--titlebar-bg', ui.titlebarBg);
  style.setProperty('--toolbar-bg', ui.toolbarBg);
  style.setProperty('--surface', ui.surface);
  style.setProperty('--border', ui.border);
  style.setProperty('--text-primary', ui.textPrimary);
  style.setProperty('--text-secondary', ui.textSecondary);
  style.setProperty('--tab-active', ui.tabActive);
  style.setProperty('--danger', ui.danger);
  style.setProperty('--hover', `color-mix(in srgb, ${ui.textPrimary} 10%, transparent)`);
  const editor = resolved.editor;
  style.setProperty('--editor-bg', editor.bg);
  style.setProperty('--editor-text', editor.text);
  style.setProperty('--editor-cursor', editor.cursor);
  style.setProperty('--editor-selection', editor.selection);
  style.setProperty('--editor-selection-inactive', editor.selectionInactive);
  style.setProperty('--editor-active-line', editor.activeLine);
  style.setProperty('--editor-gutter-bg', editor.gutterBg);
  style.setProperty('--editor-gutter-text', editor.gutterText);
  style.setProperty('--editor-indent-guide', editor.indentGuide);
  style.setProperty('--editor-search-match', editor.searchMatch);
  const material = resolved.material;
  root.dataset.material = material.type;
  for (const [name, value] of Object.entries(materialStyle(material.tint, material.opacity))) {
    style.setProperty(name, value);
  }
  for (const [name, value] of Object.entries(
    editorMaterialStyle(material.editorTint || editor.bg, material.editorOpacity),
  )) {
    style.setProperty(name, value);
  }
  for (const [name, value] of Object.entries(
    frostedPanelStyle(material.editorTint || editor.bg, material.opacity, material.editorOpacity),
  )) {
    style.setProperty(name, value);
  }
  style.setProperty('--animation-speed', String(resolved.effects.speed));
}

// ---------------------------------------------------------------------------
// Contraste WCAG
// ---------------------------------------------------------------------------

function channel(value: number): number {
  const norm = value / 255;
  return norm <= 0.03928 ? norm / 12.92 : ((norm + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return 0;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

export function contrastWarning(foreground: string, background: string): string | null {
  const ratio = contrastRatio(foreground, background);
  if (ratio >= 4.5) return null;
  return t("Contraste {0}:1 (WCAG AA pide 4.5:1)", [ratio.toFixed(2)]);
}
