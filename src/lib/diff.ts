export type DiffLineType = 'equal' | 'add' | 'del';

export interface DiffLine {
  type: DiffLineType;
  text: string;
  /** Número de línea en el archivo izquierdo (null en líneas añadidas). */
  left: number | null;
  /** Número de línea en el archivo derecho (null en líneas eliminadas). */
  right: number | null;
}

export interface DiffResult {
  lines: DiffLine[];
  added: number;
  removed: number;
  changed: boolean;
}

/** Divide en líneas conservando el contenido; ignora el último salto vacío. */
export function splitLines(text: string): string[] {
  if (!text) {
    return [];
  }
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines;
}

const MAX_TABLE_CELLS = 4_000_000;

function pushBlock(
  lines: DiffLine[],
  left: string[],
  right: string[],
  leftStart: number,
  rightStart: number,
) {
  left.forEach((text, index) => {
    lines.push({ type: 'del', text, left: leftStart + index + 1, right: null });
  });
  right.forEach((text, index) => {
    lines.push({ type: 'add', text, left: null, right: rightStart + index + 1 });
  });
}

/**
 * Compara dos textos línea por línea (subsecuencia común más larga). Si la
 * tabla intermedia es demasiado grande, compara el bloque central como
 * eliminado + añadido para no bloquear la interfaz.
 */
export function diffLines(leftText: string, rightText: string): DiffResult {
  const left = splitLines(leftText);
  const right = splitLines(rightText);

  let prefix = 0;
  while (prefix < left.length && prefix < right.length && left[prefix] === right[prefix]) {
    prefix += 1;
  }
  let suffix = 0;
  while (
    suffix < left.length - prefix &&
    suffix < right.length - prefix &&
    left[left.length - 1 - suffix] === right[right.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const lines: DiffLine[] = [];
  for (let index = 0; index < prefix; index += 1) {
    lines.push({ type: 'equal', text: left[index], left: index + 1, right: index + 1 });
  }

  const leftMiddle = left.slice(prefix, left.length - suffix);
  const rightMiddle = right.slice(prefix, right.length - suffix);
  const leftOffset = prefix;
  const rightOffset = prefix;

  if (leftMiddle.length === 0 || rightMiddle.length === 0) {
    pushBlock(lines, leftMiddle, rightMiddle, leftOffset, rightOffset);
  } else if (leftMiddle.length * rightMiddle.length > MAX_TABLE_CELLS) {
    pushBlock(lines, leftMiddle, rightMiddle, leftOffset, rightOffset);
  } else {
    const rows = leftMiddle.length + 1;
    const cols = rightMiddle.length + 1;
    // LCS con tabla plana: lcs[i][j] = longitud común de leftMiddle[i..] y rightMiddle[j..].
    const table = new Uint32Array(rows * cols);
    for (let i = leftMiddle.length - 1; i >= 0; i -= 1) {
      for (let j = rightMiddle.length - 1; j >= 0; j -= 1) {
        if (leftMiddle[i] === rightMiddle[j]) {
          table[i * cols + j] = table[(i + 1) * cols + j + 1] + 1;
        } else {
          const down = table[(i + 1) * cols + j];
          const rightValue = table[i * cols + j + 1];
          table[i * cols + j] = down >= rightValue ? down : rightValue;
        }
      }
    }
    let i = 0;
    let j = 0;
    let pendingDel: string[] = [];
    let pendingAdd: string[] = [];
    const flush = () => {
      if (pendingDel.length === 0 && pendingAdd.length === 0) {
        return;
      }
      pushBlock(
        lines,
        pendingDel,
        pendingAdd,
        leftOffset + i - pendingDel.length,
        rightOffset + j - pendingAdd.length,
      );
      pendingDel = [];
      pendingAdd = [];
    };
    while (i < leftMiddle.length && j < rightMiddle.length) {
      if (leftMiddle[i] === rightMiddle[j]) {
        flush();
        lines.push({
          type: 'equal',
          text: leftMiddle[i],
          left: leftOffset + i + 1,
          right: rightOffset + j + 1,
        });
        i += 1;
        j += 1;
      } else if (table[(i + 1) * cols + j] >= table[i * cols + j + 1]) {
        pendingDel.push(leftMiddle[i]);
        i += 1;
      } else {
        pendingAdd.push(rightMiddle[j]);
        j += 1;
      }
    }
    while (i < leftMiddle.length) {
      pendingDel.push(leftMiddle[i]);
      i += 1;
    }
    while (j < rightMiddle.length) {
      pendingAdd.push(rightMiddle[j]);
      j += 1;
    }
    flush();
  }

  for (let index = suffix; index > 0; index -= 1) {
    const leftNumber = left.length - index + 1;
    const rightNumber = right.length - index + 1;
    lines.push({
      type: 'equal',
      text: left[leftNumber - 1],
      left: leftNumber,
      right: rightNumber,
    });
  }

  let added = 0;
  let removed = 0;
  for (const line of lines) {
    if (line.type === 'add') {
      added += 1;
    } else if (line.type === 'del') {
      removed += 1;
    }
  }
  return { lines, added, removed, changed: added > 0 || removed > 0 };
}
