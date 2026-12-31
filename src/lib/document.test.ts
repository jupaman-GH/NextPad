import { describe, expect, it } from 'vitest';
import {
  documentStats,
  documentTitle,
  encodingLabel,
  eolLabel,
  fileNameFromPath,
  suggestedSaveName,
} from './document';

describe('utilidades de documento', () => {
  it('extrae el nombre de rutas de Windows y POSIX', () => {
    expect(fileNameFromPath('C:\\Users\\ana\\notas.txt')).toBe('notas.txt');
    expect(fileNameFromPath('/home/ana/notas.txt')).toBe('notas.txt');
    expect(fileNameFromPath(null)).toBe('Sin título');
  });

  it('marca el título cuando hay cambios sin guardar', () => {
    expect(documentTitle('notas.txt', false)).toBe('notas.txt — NextPad');
    expect(documentTitle('notas.txt', true)).toBe('*notas.txt — NextPad');
    expect(documentTitle('', false)).toBe('Sin título — NextPad');
  });

  it('muestra etiquetas de EOL, codificación y BOM', () => {
    expect(eolLabel('\r\n')).toBe('CRLF');
    expect(eolLabel('\n')).toBe('LF');
    expect(eolLabel('\r')).toBe('CR');
    expect(encodingLabel('utf-8', false)).toBe('UTF-8');
    expect(encodingLabel('utf-8', true)).toBe('UTF-8 con BOM');
    expect(encodingLabel('utf-16le', true)).toBe('UTF-16 LE con BOM');
  });

  it('cuenta longitud y líneas del texto', () => {
    expect(documentStats('')).toEqual({ length: 0, lines: 1 });
    expect(documentStats('uno\ndos\ntres')).toEqual({ length: 12, lines: 3 });
  });

  it('propone un nombre al guardar', () => {
    expect(suggestedSaveName(null)).toBe('nota.txt');
    expect(suggestedSaveName(null, 'text')).toBe('nota.txt');
    expect(suggestedSaveName(null, 'vb')).toBe('nota.vb');
    expect(suggestedSaveName(null, 'markdown')).toBe('nota.md');
    expect(suggestedSaveName('C:\\temp\\carta.txt')).toBe('carta.txt');
  });
});
