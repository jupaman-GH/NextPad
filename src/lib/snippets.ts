/** Snippets personales: expansión por disparador y variables de fecha/hora. */

export interface Snippet {
  name: string;
  trigger: string;
  body: string;
}

export const MAX_SNIPPETS = 100;
export const MAX_SNIPPET_BODY = 4000;

function cleanTrigger(value: string): string {
  return value.trim().slice(0, 30);
}

/** Valida y sanea la lista de snippets guardada en ajustes. */
export function sanitizeSnippets(raw: unknown): Snippet[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const out: Snippet[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object' || out.length >= MAX_SNIPPETS) {
      continue;
    }
    const data = item as Partial<Snippet>;
    const trigger = cleanTrigger(typeof data.trigger === 'string' ? data.trigger : '');
    const body = typeof data.body === 'string' ? data.body.slice(0, MAX_SNIPPET_BODY) : '';
    if (!trigger || !/^[A-Za-z0-9_-]+$/.test(trigger) || !body) {
      continue;
    }
    const key = trigger.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    const name = (typeof data.name === 'string' ? data.name.trim() : '') || trigger;
    out.push({ name: name.slice(0, 60), trigger, body });
  }
  return out;
}

function pad(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

/** Expande un snippet: `${cursor}` marca el cursor, `${date}`, `${time}` y `${datetime}`. */
export function expandSnippet(
  body: string,
  now: Date = new Date(),
): { text: string; cursorOffset: number } {
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  let text = body
    .replace(/\$\{date\}/g, date)
    .replace(/\$\{time\}/g, time)
    .replace(/\$\{datetime\}/g, `${date} ${time}`);
  const marker = text.indexOf('${cursor}');
  let cursorOffset = text.length;
  if (marker >= 0) {
    text = `${text.slice(0, marker)}${text.slice(marker + '${cursor}'.length)}`;
    cursorOffset = marker;
  }
  return { text, cursorOffset };
}

export interface SnippetInsert {
  from: number;
  to: number;
  insert: string;
  cursorOffset: number;
}

/** Busca el snippet cuyo disparador termina justo en `pos` (expansión con Tab). */
export function findSnippetAt(
  docText: string,
  pos: number,
  snippets: Snippet[],
  now: Date = new Date(),
): SnippetInsert | null {
  if (pos <= 0 || pos > docText.length) {
    return null;
  }
  let start = pos;
  while (start > 0 && /[A-Za-z0-9_-]/.test(docText[start - 1])) {
    start -= 1;
  }
  if (start === pos) {
    return null;
  }
  const word = docText.slice(start, pos);
  const snippet = snippets.find((item) => item.trigger === word);
  if (!snippet) {
    return null;
  }
  const { text, cursorOffset } = expandSnippet(snippet.body, now);
  return { from: start, to: pos, insert: text, cursorOffset };
}

/** Cambio para insertar un snippet por su id (desde la paleta o el menú). */
export function snippetAtCursor(
  docText: string,
  pos: number,
  snippet: Snippet,
  now: Date = new Date(),
): SnippetInsert {
  const { text, cursorOffset } = expandSnippet(snippet.body, now);
  const safe = Math.max(0, Math.min(pos, docText.length));
  return { from: safe, to: safe, insert: text, cursorOffset };
}
