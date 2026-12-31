import { t } from './i18n';
import { detectLanguage, getLanguage } from '../languages/registry';
import type { Eol, TextDocument } from './ipc';

export const UNTITLED_TITLE = 'Sin título';

export function fileNameFromPath(path: string | null): string {
  if (!path) {
    return t(UNTITLED_TITLE);
  }
  const parts = path.split(/[\\/]/);
  const name = parts[parts.length - 1];
  return name || t(UNTITLED_TITLE);
}

export function documentTitle(fileName: string, dirty: boolean): string {
  return `${dirty ? '*' : ''}${fileName || t(UNTITLED_TITLE)} — NextPad`;
}

export function eolLabel(eol: Eol): string {
  switch (eol) {
    case '\r\n':
      return 'CRLF';
    case '\r':
      return 'CR';
    default:
      return 'LF';
  }
}

export function encodingLabel(encoding: TextDocument['encoding'], bom: boolean): string {
  let base: string;
  switch (encoding) {
    case 'utf-16le':
      base = 'UTF-16 LE';
      break;
    case 'utf-16be':
      base = 'UTF-16 BE';
      break;
    case 'windows-1252':
      base = 'ANSI (Windows-1252)';
      break;
    default:
      base = 'UTF-8';
  }
  return bom ? t("{0} con BOM", [base]) : base;
}

export function documentStats(text: string): { length: number; lines: number } {
  return {
    length: text.length,
    lines: text.split('\n').length,
  };
}

export function suggestedSaveName(path: string | null, languageId?: string): string | null {
  if (path) {
    const name = fileNameFromPath(path);
    return name === UNTITLED_TITLE || name === t(UNTITLED_TITLE) ? 'nota.txt' : name;
  }
  const extension = languageId && languageId !== 'text' ? getLanguage(languageId).extensions[0] : undefined;
  return `nota.${extension || 'txt'}`;
}

export function samePath(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

/** Nombre visible del lenguaje según la ruta, el nombre o la primera línea. */
export function languageLabel(path: string | null, text = ''): string {
  if (!path) {
    return t("Texto plano");
  }
  const language = detectLanguage(path, text);
  if (language) {
    return language.id === 'text' ? t("Texto plano") : language.name;
  }
  const name = fileNameFromPath(path).toLowerCase();
  const dot = name.lastIndexOf('.');
  if (dot <= 0 || dot === name.length - 1) {
    return t("Texto plano");
  }
  return name.slice(dot + 1).toUpperCase();
}
