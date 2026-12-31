import { describe, expect, it } from 'vitest';
import { cursorFromOffset, offsetFromCursor } from './cursor';

describe('cursor helpers', () => {
  const text = 'uno\ndos\ntres';

  it('convierte desplazamiento a línea y columna', () => {
    expect(cursorFromOffset(text, 0)).toEqual({ line: 1, column: 1 });
    expect(cursorFromOffset(text, 3)).toEqual({ line: 1, column: 4 });
    expect(cursorFromOffset(text, 4)).toEqual({ line: 2, column: 1 });
    expect(cursorFromOffset(text, text.length)).toEqual({ line: 3, column: 5 });
    expect(cursorFromOffset(text, 9999)).toEqual({ line: 3, column: 5 });
  });

  it('convierte línea y columna a desplazamiento', () => {
    expect(offsetFromCursor(text, { line: 1, column: 1 })).toBe(0);
    expect(offsetFromCursor(text, { line: 2, column: 1 })).toBe(4);
    expect(offsetFromCursor(text, { line: 3, column: 5 })).toBe(text.length);
    expect(offsetFromCursor(text, { line: 99, column: 99 })).toBe(text.length);
    expect(offsetFromCursor(text, { line: 0, column: 0 })).toBe(0);
  });

  it('ida y vuelta conserva la posición', () => {
    for (let offset = 0; offset <= text.length; offset += 1) {
      expect(offsetFromCursor(text, cursorFromOffset(text, offset))).toBe(offset);
    }
  });
});
