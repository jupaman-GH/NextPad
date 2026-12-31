import { t } from './i18n';
import type { SearchHit, SearchOptions } from './ipc';

export interface CompiledSearch {
  regex: RegExp | null;
  error: string | null;
}

export interface TextMatch {
  from: number;
  to: number;
  line: number;
  column: number;
  text: string;
}

export interface TextEdit {
  from: number;
  to: number;
  insert: string;
}

export interface Range {
  from: number;
  to: number;
}

export interface ReplaceResult {
  text: string;
  count: number;
  error: string | null;
}

export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Construye la expresión regular de búsqueda. Devuelve error si el patrón es inválido. */
export function compileSearch(query: string, options: SearchOptions): CompiledSearch {
  if (!query) {
    return { regex: null, error: null };
  }
  let source = options.regex ? query : escapeRegExp(query);
  if (options.wholeWord) {
    source = `(?<![\\w$])(?:${source})(?![\\w$])`;
  }
  try {
    return { regex: new RegExp(source, options.caseSensitive ? 'g' : 'gi'), error: null };
  } catch (error) {
    return {
      regex: null,
      error: error instanceof Error ? error.message : t("Expresión regular inválida."),
    };
  }
}

function lineStarts(text: string): number[] {
  const starts = [0];
  for (let index = 0; index < text.length; index += 1) {
    if (text.charCodeAt(index) === 10) {
      starts.push(index + 1);
    }
  }
  return starts;
}

function positionAt(starts: number[], index: number): { line: number; column: number } {
  let low = 0;
  let high = starts.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (starts[middle] <= index) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }
  return { line: low + 1, column: index - starts[low] + 1 };
}

/** Todas las coincidencias del texto, con línea y columna (base 1). */
export function findMatches(
  text: string,
  query: string,
  options: SearchOptions,
  limit = 20000,
  range?: Range | null,
): TextMatch[] {
  const { regex } = compileSearch(query, options);
  if (!regex) {
    return [];
  }
  const starts = lineStarts(text);
  const matches: TextMatch[] = [];
  regex.lastIndex = 0;
  let found: RegExpExecArray | null;
  while ((found = regex.exec(text)) !== null && matches.length < limit) {
    const from = found.index;
    const to = from + found[0].length;
    if (found[0].length === 0) {
      // Avanza para evitar un bucle infinito con patrones vacíos (por ejemplo `^`).
      regex.lastIndex = from + 1;
      if (regex.lastIndex > text.length) {
        break;
      }
    }
    if (range && (from < range.from || to > range.to)) {
      continue;
    }
    const position = positionAt(starts, from);
    matches.push({
      from,
      to,
      line: position.line,
      column: position.column,
      text: found[0],
    });
  }
  return matches;
}

/** Siguiente índice de coincidencia; -1 si no hay ninguna. */
export function stepMatch(count: number, current: number, backwards: boolean, wrap: boolean): number {
  if (count <= 0) {
    return -1;
  }
  if (current < 0) {
    return backwards ? count - 1 : 0;
  }
  const next = backwards ? current - 1 : current + 1;
  if (next < 0) {
    return wrap ? count - 1 : current;
  }
  if (next >= count) {
    return wrap ? 0 : current;
  }
  return next;
}

/** Expande `$1`, `$&`, `$$`, `` $` ``, `$'` y `$<nombre>` en un reemplazo con regex. */
export function expandGroups(
  match: RegExpExecArray,
  replacement: string,
  fullText?: string,
): string {
  return replacement.replace(
    /\$(\$|&|`|'|\d{1,2}|<([^>]+)>)/g,
    (whole, token: string, name: string | undefined) => {
      if (token === '$') {
        return '$';
      }
      if (token === '&') {
        return match[0];
      }
      if (token === '`') {
        return fullText && typeof match.index === 'number' ? fullText.slice(0, match.index) : whole;
      }
      if (token === "'") {
        return fullText && typeof match.index === 'number'
          ? fullText.slice(match.index + match[0].length)
          : whole;
      }
      if (name !== undefined) {
        if (!match.groups) {
          return whole;
        }
        return match.groups[name] ?? '';
      }
      const group = Number(token);
      if (group >= 1 && group < match.length) {
        return match[group] ?? '';
      }
      return whole;
    },
  );
}

/**
 * Cambios para reemplazar todas las coincidencias. No modifica el texto; el
 * editor aplica los cambios en una sola transacción (una sola acción de deshacer).
 */
export function computeReplaceEdits(
  text: string,
  query: string,
  replacement: string,
  options: SearchOptions,
  range?: Range | null,
  limit = 20000,
): { edits: TextEdit[]; error: string | null } {
  const { regex, error } = compileSearch(query, options);
  if (!regex) {
    return { edits: [], error };
  }
  const edits: TextEdit[] = [];
  regex.lastIndex = 0;
  let found: RegExpExecArray | null;
  while ((found = regex.exec(text)) !== null && edits.length < limit) {
    const from = found.index;
    const to = from + found[0].length;
    if (found[0].length === 0) {
      regex.lastIndex = from + 1;
      if (regex.lastIndex > text.length) {
        break;
      }
    }
    if (range && (from < range.from || to > range.to)) {
      continue;
    }
    const insert = options.regex ? expandGroups(found, replacement, text) : replacement;
    edits.push({ from, to, insert });
  }
  return { edits, error: null };
}

/** Aplica cambios ordenados y sin solapamiento sobre un texto. */
export function applyEdits(text: string, edits: TextEdit[]): string {
  if (edits.length === 0) {
    return text;
  }
  let result = '';
  let cursor = 0;
  for (const edit of edits) {
    if (edit.from < cursor) {
      continue;
    }
    result += text.slice(cursor, edit.from) + edit.insert;
    cursor = edit.to;
  }
  return result + text.slice(cursor);
}

export function replaceAllInText(
  text: string,
  query: string,
  replacement: string,
  options: SearchOptions,
  range?: Range | null,
): ReplaceResult {
  const { edits, error } = computeReplaceEdits(text, query, replacement, options, range);
  if (error) {
    return { text, count: 0, error };
  }
  return { text: applyEdits(text, edits), count: edits.length, error: null };
}

/** Cambio para reemplazar una sola coincidencia. */
export function computeReplaceEdit(
  text: string,
  query: string,
  replacement: string,
  options: SearchOptions,
  match: { from: number; to: number },
): TextEdit | null {
  const { regex } = compileSearch(query, options);
  if (!regex || match.from < 0 || match.to > text.length || match.from > match.to) {
    return null;
  }
  if (!options.regex) {
    return { from: match.from, to: match.to, insert: replacement };
  }
  const slice = text.slice(match.from, match.to);
  const single = new RegExp(regex.source, regex.flags.replace('g', ''));
  const found = single.exec(slice);
  if (!found) {
    return null;
  }
  return { from: match.from, to: match.to, insert: expandGroups(found, replacement, slice) };
}

/** Convierte la lista de extensiones escrita por el usuario en una lista limpia. */
export function parseExtensions(input: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of input.split(/[\s,;]+/)) {
    const clean = part.trim().replace(/^\*+/, '').replace(/^\.+/, '').toLowerCase();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      result.push(clean);
    }
  }
  return result;
}

export function fileHasExtension(path: string, extensions: string[]): boolean {
  if (extensions.length === 0) {
    return true;
  }
  const base = path.replace(/\\/g, '/').split('/').pop() ?? '';
  const dot = base.lastIndexOf('.');
  if (dot <= 0 || dot === base.length - 1) {
    return false;
  }
  return extensions.includes(base.slice(dot + 1).toLowerCase());
}

export interface TabText {
  id: string;
  path: string;
  title: string;
  text: string;
}

/**
 * Busca en todas las pestañas abiertas. Devuelve como máximo una coincidencia
 * por línea, igual que la búsqueda en carpeta.
 */
export function searchOpenTabs(
  tabs: TabText[],
  query: string,
  options: SearchOptions,
  extensions: string[] = [],
  limit = 500,
): SearchHit[] {
  const hits: SearchHit[] = [];
  for (const tab of tabs) {
    if (hits.length >= limit) {
      break;
    }
    if (tab.path && !fileHasExtension(tab.path, extensions)) {
      continue;
    }
    if (!tab.path && extensions.length > 0) {
      continue;
    }
    const matches = findMatches(tab.text, query, options, limit, null);
    const seenLines = new Set<number>();
    for (const match of matches) {
      if (hits.length >= limit) {
        break;
      }
      if (seenLines.has(match.line)) {
        continue;
      }
      seenLines.add(match.line);
      const lines = tab.text.split('\n');
      const lineText = (lines[match.line - 1] ?? '').replace(/\r$/, '');
      hits.push({
        path: tab.path,
        tabId: tab.id,
        line: match.line,
        column: match.column,
        length: match.to - match.from,
        preview: lineText.trim().slice(0, 200),
      });
    }
  }
  return hits;
}

/** Clave de agrupación para resultados de búsqueda (archivo o pestaña sin título). */
export function hitGroupKey(hit: Pick<SearchHit, 'path' | 'tabId'>): string {
  return hit.path || `tab:${hit.tabId ?? ''}`;
}
