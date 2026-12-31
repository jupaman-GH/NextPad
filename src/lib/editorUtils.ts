import type { Eol } from './ipc';

export const MIN_FONT_SIZE = 8;
export const MAX_FONT_SIZE = 48;
export const DEFAULT_FONT_SIZE = 14;

export function clampFontSize(size: number): number {
  if (!Number.isFinite(size)) {
    return DEFAULT_FONT_SIZE;
  }
  return Math.max(MIN_FONT_SIZE, Math.min(MAX_FONT_SIZE, Math.round(size)));
}

export function zoomFontSize(current: number, delta: number): number {
  const base = Number.isFinite(current) ? current : DEFAULT_FONT_SIZE;
  return clampFontSize(base + delta);
}

/** Convierte el texto de «Ir a línea» en un número válido dentro del documento. */
export function parseLineNumber(input: string, lineCount: number): number | null {
  const trimmed = input.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < 1) {
    return null;
  }
  return Math.min(value, Math.max(1, lineCount));
}

/** Cambio de fin de línea: marca el documento como modificado. */
export function eolPatch(eol: Eol): { eol: Eol; mixedEol: false; dirty: true } {
  return { eol, mixedEol: false, dirty: true };
}

/** Identificadores de las pestañas que se cierran al usar «Cerrar las demás». */
export function otherTabIds<T extends { id: string }>(tabs: T[], keepId: string): string[] {
  return tabs.filter((tab) => tab.id !== keepId).map((tab) => tab.id);
}

export function dirtyTabCount(tabs: Array<{ dirty: boolean }>): number {
  return tabs.filter((tab) => tab.dirty).length;
}

/** Ordena las pestañas con las fijadas primero, conservando el orden relativo. */
export function pinnedFirst<T extends { pinned: boolean }>(tabs: T[]): T[] {
  return [...tabs.filter((tab) => tab.pinned), ...tabs.filter((tab) => !tab.pinned)];
}

/**
 * Pestañas que se pueden cerrar en «Cerrar las demás» (keepId) o «Cerrar todas»
 * (keepId null). Las fijadas nunca se cierran de forma masiva.
 */
export function closeTargetIds<T extends { id: string; pinned: boolean }>(
  tabs: T[],
  keepId: string | null,
): string[] {
  return tabs.filter((tab) => !tab.pinned && tab.id !== keepId).map((tab) => tab.id);
}
