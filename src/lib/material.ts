import { t } from './i18n';
/** Utilidades de materiales de ventana y colores RGBA para la interfaz. */

export type NativeMaterial = 'solid' | 'mica' | 'micaAlt' | 'acrylic';

/** La ventana puede ser totalmente transparente. */
export const WINDOW_OPACITY_MIN = 0;
/** El editor tiene un mínimo de cuerpo para que el texto se lea. */
export const EDITOR_OPACITY_MIN = 0.3;
/** Opacidad mínima del panel acrílico del editor de temas. */
export const FROSTED_PANEL_MIN_OPACITY = 0.5;
export const DEFAULT_EDITOR_OPACITY = 0.85;

function clamp(value: number, min: number, max: number, fallback: number): number {
  const safe = Number.isFinite(value) ? value : fallback;
  return Math.max(min, Math.min(max, safe));
}

/** Opacidad de las barras y bordes de la ventana (0..1). */
export function clampWindowOpacity(opacity: number): number {
  return clamp(opacity, WINDOW_OPACITY_MIN, 1, 0.65);
}

/** Opacidad del editor y los paneles (0.30..1): nunca baja del límite de lectura. */
export function clampEditorOpacity(opacity: number): number {
  return clamp(opacity, EDITOR_OPACITY_MIN, 1, DEFAULT_EDITOR_OPACITY);
}

/** Material nativo de Windows que corresponde al material del tema. */
export function nativeMaterial(material: string): NativeMaterial {
  switch (material) {
    case 'mica':
      return 'mica';
    case 'micaAlt':
      return 'micaAlt';
    case 'acrylic':
      return 'acrylic';
    default:
      return 'solid';
  }
}

export function materialLabel(material: string): string {
  switch (material) {
    case 'mica':
      return 'Mica';
    case 'micaAlt':
      return 'Mica Alt';
    case 'acrylic':
      return t("Acrílico");
    case 'diffuse':
      return t("Difuso");
    default:
      return t("Sólido");
  }
}

/** Convierte #RRGGBB y una opacidad 0..1 en rgba(...). */
export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const value = /^[0-9a-fA-F]{6}$/.test(clean) ? clean : '000000';
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  const clamped = Math.max(0, Math.min(1, Number.isFinite(alpha) ? alpha : 1));
  return `rgba(${r}, ${g}, ${b}, ${clamped.toFixed(3)})`;
}

/** Variables CSS del tinte y la opacidad del material de barras y bordes. */
export function materialStyle(tint: string, opacity: number): Record<string, string> {
  const safe = clampWindowOpacity(opacity);
  return {
    '--material-tint': tint,
    '--material-opacity': String(safe),
    '--material-tint-rgba': hexToRgba(tint, safe * 0.75),
    '--material-surface-rgba': hexToRgba(tint, safe * 0.45),
    '--material-border-rgba': hexToRgba(tint, Math.min(1, safe * 0.6)),
  };
}

/**
 * Variables CSS del editor y los paneles sobre el material.
 * Usan el tinte del área central con más cuerpo: la opacidad nunca baja del límite de lectura.
 */
export function editorMaterialStyle(tint: string, editorOpacity: number): Record<string, string> {
  const safe = clampEditorOpacity(editorOpacity);
  const rgba = hexToRgba(tint, safe);
  return {
    '--editor-opacity': String(safe),
    '--editor-surface-rgba': rgba,
    '--panel-surface-rgba': rgba,
  };
}

/**
 * Variables CSS del panel lateral acrílico (editor de temas). Es difuminado y
 * siempre tiene al menos 50 % de cuerpo; sigue a los deslizadores de opacidad.
 */
export function frostedPanelStyle(
  tint: string,
  windowOpacity: number,
  editorOpacity: number,
): Record<string, string> {
  const base = Math.max(clampWindowOpacity(windowOpacity), clampEditorOpacity(editorOpacity));
  const alpha = FROSTED_PANEL_MIN_OPACITY + (1 - FROSTED_PANEL_MIN_OPACITY) * base;
  const cardAlpha = Math.min(1, alpha + 0.2);
  const controlAlpha = Math.min(1, alpha + 0.35);
  return {
    '--theme-panel-rgba': hexToRgba(tint, alpha),
    '--settings-card-rgba': hexToRgba(tint, cardAlpha),
    '--theme-editor-rgba': hexToRgba(tint, cardAlpha),
    '--theme-control-rgba': hexToRgba(tint, controlAlpha),
  };
}
