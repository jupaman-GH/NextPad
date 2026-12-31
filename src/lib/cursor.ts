import type { Cursor } from './ipc';

/** Convierte un desplazamiento del texto en línea y columna (base 1). */
export function cursorFromOffset(text: string, offset: number): Cursor {
  const clamped = Math.max(0, Math.min(offset, text.length));
  const before = text.slice(0, clamped);
  const lines = before.split('\n');
  return {
    line: lines.length,
    column: lines[lines.length - 1].length + 1,
  };
}

/** Convierte línea y columna (base 1) en un desplazamiento del texto. */
export function offsetFromCursor(text: string, cursor: Cursor): number {
  const lines = text.split('\n');
  const line = Math.max(1, Math.min(Math.floor(cursor.line) || 1, lines.length));
  let offset = 0;
  for (let index = 0; index < line - 1; index += 1) {
    offset += lines[index].length + 1;
  }
  const column = Math.max(0, Math.min((Math.floor(cursor.column) || 1) - 1, lines[line - 1].length));
  return offset + column;
}
