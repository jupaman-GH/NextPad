import { t } from './i18n';
import type { Settings } from './ipc';
import { sanitizeSnippets } from './snippets';

export const SETTINGS_EXPORT_FORMAT = 'nextpad-settings';
export const SETTINGS_EXPORT_VERSION = 1;

export interface SettingsExportFile {
  format: string;
  version: number;
  settings: Settings;
  themes: unknown[];
}

/** Serializa ajustes y temas en un archivo JSON portable. */
export function buildSettingsExport(settings: Settings, themes: unknown[]): string {
  const data: SettingsExportFile = {
    format: SETTINGS_EXPORT_FORMAT,
    version: SETTINGS_EXPORT_VERSION,
    settings,
    themes,
  };
  return JSON.stringify(data, null, 2);
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Combina ajustes importados con los actuales, tomando solo campos conocidos. */
export function mergeImportedSettings(fallback: Settings, raw: unknown): Settings {
  if (!raw || typeof raw !== 'object') {
    return fallback;
  }
  const data = raw as Record<string, unknown>;
  const str = (key: string, current: string): string =>
    typeof data[key] === 'string' ? (data[key] as string) : current;
  const bool = (key: string, current: boolean): boolean => asBoolean(data[key], current);
  const num = (key: string, current: number): number => asNumber(data[key], current);
  const formatterPaths: Record<string, string> = {};
  if (data.formatterPaths && typeof data.formatterPaths === 'object' && !Array.isArray(data.formatterPaths)) {
    for (const [key, value] of Object.entries(data.formatterPaths as Record<string, unknown>)) {
      if (typeof value === 'string' && value.trim()) {
        formatterPaths[key] = value;
      }
    }
  } else {
    Object.assign(formatterPaths, fallback.formatterPaths);
  }
  return {
    theme: str('theme', fallback.theme) as Settings['theme'],
    themeId: str('themeId', fallback.themeId),
    editorFont: str('editorFont', fallback.editorFont),
    editorFontSize: num('editorFontSize', fallback.editorFontSize),
    wordWrap: bool('wordWrap', fallback.wordWrap),
    showStatusBar: bool('showStatusBar', fallback.showStatusBar),
    showWhitespace: bool('showWhitespace', fallback.showWhitespace),
    indentGuides: bool('indentGuides', fallback.indentGuides),
    tabSize: num('tabSize', fallback.tabSize),
    restoreSession: bool('restoreSession', fallback.restoreSession),
    maxRecent: num('maxRecent', fallback.maxRecent),
    sidebarWidth: num('sidebarWidth', fallback.sidebarWidth),
    showSidebar: bool('showSidebar', fallback.showSidebar),
    sidePanelOpen: bool('sidePanelOpen', fallback.sidePanelOpen),
    language: str('language', fallback.language) === 'en' ? 'en' : 'es',
    workspace: str('workspace', fallback.workspace),
    minimap: bool('minimap', fallback.minimap),
    breadcrumb: bool('breadcrumb', fallback.breadcrumb),
    autoClosePairs: bool('autoClosePairs', fallback.autoClosePairs),
    formatOnSave: bool('formatOnSave', fallback.formatOnSave),
    formatOnOpen: bool('formatOnOpen', fallback.formatOnOpen),
    autoDetectLanguage: bool('autoDetectLanguage', fallback.autoDetectLanguage),
    autoDetectMaxKb: num('autoDetectMaxKb', fallback.autoDetectMaxKb),
    autosave: bool('autosave', fallback.autosave),
    autosaveDelayMs: num('autosaveDelayMs', fallback.autosaveDelayMs),
    editorConfig: bool('editorConfig', fallback.editorConfig),
    spellcheck: bool('spellcheck', fallback.spellcheck),
    formatterPaths,
    snippets: data.snippets ? sanitizeSnippets(data.snippets) : fallback.snippets,
  };
}

/** Lee un archivo de exportación de ajustes; lanza un error claro si no es válido. */
export function parseSettingsExport(text: string, fallback: Settings): { settings: Settings; themes: unknown[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(t("El archivo de ajustes no es un JSON válido."));
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error(t("El archivo de ajustes está vacío o tiene un formato incorrecto."));
  }
  const data = parsed as Partial<SettingsExportFile>;
  if (data.format !== SETTINGS_EXPORT_FORMAT || typeof data.settings !== 'object' || data.settings === null) {
    throw new Error(t("El archivo no es una exportación de ajustes de NextPad."));
  }
  const themes = Array.isArray(data.themes) ? data.themes : [];
  return { settings: mergeImportedSettings(fallback, data.settings), themes };
}
