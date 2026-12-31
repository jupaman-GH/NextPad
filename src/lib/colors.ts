/** Búsqueda y normalización de colores hexadecimales para el selector inline. */

export interface ColorMatch {
  from: number;
  to: number;
  text: string;
  /** Color normalizado en formato #rrggbb. */
  hex: string;
  /** Sufijo de transparencia de 2 dígitos si el color era #rgba o #rrggbbaa. */
  alpha: string;
}

const HEX_COLOR = /(?<![0-9a-zA-Z_&])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![0-9a-zA-Z_])/g;

export const COLOR_LANGUAGES = new Set([
  'css',
  'scss',
  'sass',
  'less',
  'html',
  'xml',
  'json',
  'jsonc',
  'yaml',
  'toml',
  'javascript',
  'typescript',
  'php',
  'markdown',
]);

/** Expande #rgb, #rgba, #rrggbb o #rrggbbaa a #rrggbb más transparencia. */
export function expandHex(value: string): { hex: string; alpha: string } | null {
  const raw = value.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]+$/.test(raw)) {
    return null;
  }
  let digits: string;
  let alpha = '';
  if (raw.length === 3 || raw.length === 4) {
    digits = raw
      .slice(0, 3)
      .split('')
      .map((char) => char + char)
      .join('');
    if (raw.length === 4) {
      alpha = raw[3] + raw[3];
    }
  } else if (raw.length === 6 || raw.length === 8) {
    digits = raw.slice(0, 6);
    if (raw.length === 8) {
      alpha = raw.slice(6);
    }
  } else {
    return null;
  }
  return { hex: `#${digits}`.toLowerCase(), alpha: alpha.toLowerCase() };
}

/** Devuelve todos los colores hexadecimales del texto, en orden y sin solapes. */
export function findColors(text: string, limit = 2000): ColorMatch[] {
  const result: ColorMatch[] = [];
  HEX_COLOR.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = HEX_COLOR.exec(text)) !== null) {
    if (result.length >= limit) {
      break;
    }
    const expanded = expandHex(match[0]);
    if (!expanded) {
      continue;
    }
    result.push({
      from: match.index,
      to: match.index + match[0].length,
      text: match[0],
      hex: expanded.hex,
      alpha: expanded.alpha,
    });
  }
  return result;
}

/** Texto de reemplazo al elegir un color nuevo, conservando la transparencia. */
export function colorReplacement(match: ColorMatch, hex: string): string {
  const expanded = expandHex(hex);
  if (!expanded) {
    return match.text;
  }
  return `${expanded.hex}${match.alpha}`;
}
