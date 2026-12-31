/** Coincidencia difusa (subsecuencia) para apertura rápida y paleta de comandos. */

export interface FuzzyResult {
  score: number;
  positions: number[];
}

const BOUNDARY = /[\\/\s_.\-:]/;

function isBoundary(text: string, index: number): boolean {
  if (index === 0) {
    return true;
  }
  const previous = text[index - 1];
  if (BOUNDARY.test(previous)) {
    return true;
  }
  const current = text[index];
  return previous === previous.toLowerCase() && current !== current.toLowerCase();
}

/**
 * Devuelve la puntuación y las posiciones si todos los caracteres de `query`
 * aparecen en `text` en orden. Ignora mayúsculas. Prefiere coincidencias
 * contiguas, al inicio de palabra y cerca del nombre del archivo.
 */
export function fuzzyMatch(query: string, text: string): FuzzyResult | null {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return { score: 0, positions: [] };
  }
  const haystack = text.toLowerCase();
  if (needle.length > haystack.length) {
    return null;
  }
  const positions: number[] = [];
  let score = 0;
  let from = 0;
  let previous = -2;
  for (let q = 0; q < needle.length; q += 1) {
    let found = -1;
    // La primera pasada busca coincidencias contiguas; si no hay, avanza.
    for (let i = from; i < haystack.length; i += 1) {
      if (haystack[i] === needle[q]) {
        found = i;
        break;
      }
    }
    if (found < 0) {
      return null;
    }
    if (found === previous + 1) {
      score += 12;
    } else {
      score -= Math.min(found - previous - 1, 30) * 2;
    }
    if (isBoundary(text, found)) {
      score += 8;
    }
    positions.push(found);
    previous = found;
    from = found + 1;
  }
  const base = text.split(/[\\/]/).pop() ?? text;
  const lastSlash = text.length - base.length;
  if (positions[0] >= lastSlash) {
    score += 20;
  }
  score += Math.min(needle.length, 20);
  score -= Math.min(text.length, 200) * 0.05;
  return { score, positions };
}

export interface RankedItem<T> {
  item: T;
  score: number;
  positions: number[];
}

/** Filtra y ordena elementos por coincidencia difusa con la consulta. */
export function rankItems<T>(
  items: T[],
  query: string,
  key: (item: T) => string,
  limit = 50,
): RankedItem<T>[] {
  const ranked: RankedItem<T>[] = [];
  items.forEach((item, index) => {
    const text = key(item);
    const result = fuzzyMatch(query, text);
    if (result) {
      ranked.push({ item, score: result.score - index * 1e-6, positions: result.positions });
    }
  });
  ranked.sort((a, b) => b.score - a.score);
  return ranked.slice(0, limit);
}
