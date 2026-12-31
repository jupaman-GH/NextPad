import { describe, expect, it } from 'vitest';
import { editorMaterialStyle, frostedPanelStyle, hexToRgba, materialLabel, materialStyle, nativeMaterial } from './material';
import { BUILTIN_THEMES, applyThemeToDocument, resolveTheme } from '../themes/theme';

describe('materiales de ventana', () => {
  it('separa los materiales nativos de los que dibuja la interfaz', () => {
    expect(nativeMaterial('solid')).toBe('solid');
    expect(nativeMaterial('mica')).toBe('mica');
    expect(nativeMaterial('micaAlt')).toBe('micaAlt');
    expect(nativeMaterial('acrylic')).toBe('acrylic');
    expect(nativeMaterial('diffuse')).toBe('solid');
    expect(nativeMaterial('otro')).toBe('solid');
    expect(materialLabel('micaAlt')).toBe('Mica Alt');
    expect(materialLabel('diffuse')).toBe('Difuso');
    expect(materialLabel('solid')).toBe('Sólido');
  });

  it('convierte el tinte y la opacidad a variables rgba', () => {
    expect(hexToRgba('#2563eb', 0.5)).toBe('rgba(37, 99, 235, 0.500)');
    expect(hexToRgba('#ffffff', 2)).toBe('rgba(255, 255, 255, 1.000)');
    expect(hexToRgba('#ffffff', -1)).toBe('rgba(255, 255, 255, 0.000)');
    expect(hexToRgba('malo', 0.5)).toBe('rgba(0, 0, 0, 0.500)');
    const vars = materialStyle('#2563eb', 0.65);
    expect(vars['--material-tint']).toBe('#2563eb');
    expect(vars['--material-opacity']).toBe('0.65');
    expect(vars['--material-surface-rgba']).toBe('rgba(37, 99, 235, 0.293)');
  });

  it('el tinte central usa el fondo del editor si está vacío y la opacidad baja hasta el 30 %', () => {
    expect(editorMaterialStyle('#AABBCC', 0.1)['--editor-surface-rgba']).toBe('rgba(170, 187, 204, 0.300)');
    expect(editorMaterialStyle('#AABBCC', 1)['--panel-surface-rgba']).toBe('rgba(170, 187, 204, 1.000)');
  });

  it('el panel del editor de temas es acrílico con al menos 50 % de cuerpo y sigue la opacidad', () => {
    expect(frostedPanelStyle('#112233', 0, 0.3)['--theme-panel-rgba']).toBe('rgba(17, 34, 51, 0.650)');
    expect(frostedPanelStyle('#112233', 0, 0.3)['--settings-card-rgba']).toBe('rgba(17, 34, 51, 0.850)');
    expect(frostedPanelStyle('#112233', 0, 0.3)['--theme-editor-rgba']).toBe('rgba(17, 34, 51, 0.850)');
    expect(frostedPanelStyle('#112233', 0, 0.3)['--theme-control-rgba']).toBe('rgba(17, 34, 51, 1.000)');
    expect(frostedPanelStyle('#112233', 1, 1)['--theme-panel-rgba']).toBe('rgba(17, 34, 51, 1.000)');
    expect(frostedPanelStyle('#112233', 1, 1)['--settings-card-rgba']).toBe('rgba(17, 34, 51, 1.000)');
    expect(frostedPanelStyle('#112233', 0.2, 0.85)['--theme-panel-rgba']).toBe('rgba(17, 34, 51, 0.925)');
    expect(frostedPanelStyle('#112233', 0.2, 0.85)['--settings-card-rgba']).toBe('rgba(17, 34, 51, 1.000)');
  });

  it('aplica el material del tema como atributo del documento', () => {
    const store = new Map<string, string>();
    const dataset: Record<string, string> = {};
    const previousDocument = (globalThis as { document?: unknown }).document;
    (globalThis as { document?: unknown }).document = {
      documentElement: {
        dataset,
        style: { setProperty: (name: string, value: string) => store.set(name, value) },
      },
    };
    try {
      const theme = BUILTIN_THEMES[2];
      const withMaterial = {
        ...theme,
        material: {
          type: 'mica' as const,
          tint: '#2563EB',
          editorTint: '#112233',
          opacity: 0.7,
          editorOpacity: 0.85,
        },
      };
      applyThemeToDocument(withMaterial, false);
      expect(dataset.material).toBe('mica');
      expect(store.get('--material-surface-rgba')).toContain('rgba(37, 99, 235, 0.315)');
      expect(store.get('--editor-surface-rgba')).toBe('rgba(17, 34, 51, 0.850)');
      expect(store.get('--panel-surface-rgba')).toBe('rgba(17, 34, 51, 0.850)');
      applyThemeToDocument(resolveTheme(BUILTIN_THEMES[0], false), false);
      expect(dataset.material).toBe('solid');
    } finally {
      (globalThis as { document?: unknown }).document = previousDocument;
    }
  });
});
