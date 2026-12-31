export type DocumentEol = '\n' | '\r\n' | '\r';

export interface EditorConfigProps {
  indentStyle?: 'space' | 'tab' | null;
  indentSize?: number | null;
  tabWidth?: number | null;
  endOfLine?: 'lf' | 'crlf' | 'cr' | null;
  trimTrailingWhitespace?: boolean | null;
  insertFinalNewline?: boolean | null;
}

export interface IndentInfo {
  style: 'space' | 'tab';
  size: number;
}

/** Convierte `end_of_line` de EditorConfig en el EOL del documento. */
export function eolFromEditorConfig(props: EditorConfigProps): DocumentEol | null {
  switch (props.endOfLine) {
    case 'lf':
      return '\n';
    case 'crlf':
      return '\r\n';
    case 'cr':
      return '\r';
    default:
      return null;
  }
}

/**
 * Aplica espacios finales y salto de línea final al texto normalizado a `\n`.
 * Devuelve el texto nuevo y si cambió. Debe coincidir con `apply_editorconfig`
 * de `nextpad-core`.
 */
export function applyEditorConfig(
  text: string,
  props: EditorConfigProps,
): { text: string; changed: boolean } {
  if (text.length > 8 * 1024 * 1024) {
    return { text, changed: false };
  }
  let result = text;
  if (props.trimTrailingWhitespace === true) {
    result = result
      .split('\n')
      .map((line) => line.replace(/[ \t]+$/, ''))
      .join('\n');
  }
  if (props.insertFinalNewline === true) {
    if (result.length > 0 && !result.endsWith('\n')) {
      result += '\n';
    }
  } else if (props.insertFinalNewline === false) {
    result = result.replace(/\n+$/, '');
  }
  return { text: result, changed: result !== text };
}

/** Detecta el estilo de indentación (espacios o tabulaciones) y su tamaño. */
export function detectIndent(text: string): IndentInfo {
  let spaceLines = 0;
  let tabLines = 0;
  const widths: number[] = [];
  let visited = 0;
  for (const line of text.split('\n')) {
    if (visited >= 4000) {
      break;
    }
    if (!line.trim()) {
      continue;
    }
    visited += 1;
    if (line.startsWith('\t')) {
      tabLines += 1;
      continue;
    }
    if (line.startsWith(' ')) {
      spaceLines += 1;
      const match = /^ +/.exec(line);
      if (match && match[0].length > 0) {
        widths.push(match[0].length);
      }
    }
  }
  const style: 'space' | 'tab' = tabLines > spaceLines ? 'tab' : 'space';
  let size = 4;
  if (style === 'space' && widths.length > 0) {
    let gcd = widths[0];
    for (const width of widths.slice(1)) {
      gcd = gcdNumber(gcd, width);
    }
    size = gcd >= 1 && gcd <= 16 ? gcd : Math.min(...widths);
    if (size < 1 || size > 16) {
      size = 4;
    }
  }
  return { style, size };
}

function gcdNumber(a: number, b: number): number {
  let x = a;
  let y = b;
  while (y !== 0) {
    const rest = x % y;
    x = y;
    y = rest;
  }
  return x;
}

/** Resolución combinada: EditorConfig manda y, si falta, se detecta el archivo. */
export function resolveIndent(
  props: EditorConfigProps,
  text: string,
  fallbackSize: number,
): { style: 'space' | 'tab'; size: number; source: 'editorconfig' | 'detected' } {
  const hasEditorConfig = Boolean(props.indentStyle || props.indentSize);
  if (hasEditorConfig) {
    const detected = detectIndent(text);
    return {
      style: props.indentStyle ?? detected.style,
      size: Math.max(1, Math.min(16, props.tabWidth ?? props.indentSize ?? detected.size)),
      source: 'editorconfig',
    };
  }
  const detected = detectIndent(text);
  return {
    style: detected.style,
    size: detected.size || fallbackSize,
    source: 'detected',
  };
}
