import { describe, expect, it } from 'vitest';
import { clampFontSize, dirtyTabCount, eolPatch, otherTabIds, parseLineNumber, zoomFontSize } from './editorUtils';
import { fileNameFromPath, languageLabel, samePath, suggestedSaveName } from './document';
import { resolveShortcut } from './shortcuts';

describe('atajos de teclado', () => {
  const base = { ctrlKey: true, metaKey: false, shiftKey: false, altKey: false };

  it('resuelve los atajos de archivo y edición', () => {
    expect(resolveShortcut({ ...base, key: 'n' })).toBe('new');
    expect(resolveShortcut({ ...base, key: 'o' })).toBe('open');
    expect(resolveShortcut({ ...base, key: 's' })).toBe('save');
    expect(resolveShortcut({ ...base, key: 'S', shiftKey: true })).toBe('saveAs');
    expect(resolveShortcut({ ...base, key: 's', altKey: true })).toBe('saveAll');
    expect(resolveShortcut({ ...base, key: 'w' })).toBe('close');
    expect(resolveShortcut({ ...base, key: 'f' })).toBe('find');
    expect(resolveShortcut({ ...base, key: 'g' })).toBe('gotoLine');
  });

  it('resuelve zoom y rechaza combinaciones desconocidas', () => {
    expect(resolveShortcut({ ...base, key: '=' })).toBe('zoomIn');
    expect(resolveShortcut({ ...base, key: '+' })).toBe('zoomIn');
    expect(resolveShortcut({ ...base, key: '-' })).toBe('zoomOut');
    expect(resolveShortcut({ ...base, key: '0' })).toBe('zoomReset');
    expect(resolveShortcut({ ...base, key: 'x' })).toBeNull();
    expect(resolveShortcut({ ...base, ctrlKey: false, metaKey: false, key: 's' })).toBeNull();
    expect(resolveShortcut({ ...base, key: 's', shiftKey: true, altKey: true })).toBeNull();
  });
});

describe('utilidades del editor', () => {
  it('limita el tamaño de fuente y aplica zoom', () => {
    expect(clampFontSize(4)).toBe(8);
    expect(clampFontSize(99)).toBe(48);
    expect(clampFontSize(Number.NaN)).toBe(14);
    expect(zoomFontSize(14, 2)).toBe(16);
    expect(zoomFontSize(48, 1)).toBe(48);
  });

  it('valida y limita el número de línea', () => {
    expect(parseLineNumber('12', 100)).toBe(12);
    expect(parseLineNumber(' 7 ', 100)).toBe(7);
    expect(parseLineNumber('999', 100)).toBe(100);
    expect(parseLineNumber('0', 100)).toBeNull();
    expect(parseLineNumber('-3', 100)).toBeNull();
    expect(parseLineNumber('abc', 100)).toBeNull();
    expect(parseLineNumber('', 100)).toBeNull();
  });

  it('marca el cambio de fin de línea como modificación', () => {
    expect(eolPatch('\r\n')).toEqual({ eol: '\r\n', mixedEol: false, dirty: true });
  });

  it('calcula pestañas a cerrar y pestañas modificadas', () => {
    const tabs = [
      { id: 'a', dirty: true },
      { id: 'b', dirty: false },
      { id: 'c', dirty: true },
    ];
    expect(otherTabIds(tabs, 'b')).toEqual(['a', 'c']);
    expect(otherTabIds(tabs, 'z')).toEqual(['a', 'b', 'c']);
    expect(dirtyTabCount(tabs)).toBe(2);
  });
});

describe('documento y lenguaje', () => {
  it('muestra el nombre y el lenguaje según la extensión', () => {
    expect(fileNameFromPath('C:\\temp\\nota.txt')).toBe('nota.txt');
    expect(fileNameFromPath(null)).toBe('Sin título');
    expect(samePath('C:/A.txt', 'c:/a.txt')).toBe(true);
    expect(suggestedSaveName(null)).toBe('nota.txt');
    expect(languageLabel(null)).toBe('Texto plano');
    expect(languageLabel('C:/src/main.rs')).toBe('Rust');
    expect(languageLabel('C:/src/app.tsx')).toBe('TypeScript');
    expect(languageLabel('C:/repo/Makefile')).toBe('Makefile');
    expect(languageLabel('C:/repo/Dockerfile')).toBe('Dockerfile');
    expect(languageLabel('C:/datos.xyz')).toBe('XYZ');
    expect(languageLabel('C:/nota.txt')).toBe('Texto plano');
  });
});
