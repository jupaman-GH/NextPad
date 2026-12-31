import { RangeSetBuilder } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  ViewPlugin,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view';
import { StateEffect, StateField } from '@codemirror/state';
import { getLanguage } from '../languages/registry';
import type { Language } from '../languages/types';
import type { DetectedSection } from '../lib/detection';

export type SectionPalette = Partial<Record<string, string>>;
export type PaletteResolver = (languageId: string) => SectionPalette;

/** Efecto para reemplazar las secciones de lenguaje de un documento. */
export const setSectionsEffect = StateEffect.define<DetectedSection[]>();
/** Efecto para recalcular los colores (cambio de tema). */
export const refreshSectionsEffect = StateEffect.define<null>();

function mapSections(
  sections: DetectedSection[],
  changes: { mapPos: (pos: number, assoc?: number) => number },
): DetectedSection[] {
  const next: DetectedSection[] = [];
  for (const section of sections) {
    const from = changes.mapPos(section.from, 1);
    const to = changes.mapPos(section.to, -1);
    if (to > from) {
      next.push({ from, to, languageId: section.languageId });
    }
  }
  return next;
}

/** Secciones de lenguaje dentro del documento (para archivos de texto mixto). */
export const sectionsField = StateField.define<DetectedSection[]>({
  create: () => [],
  update(value, transaction) {
    let next = value;
    for (const effect of transaction.effects) {
      if (effect.is(setSectionsEffect)) {
        next = effect.value.map((section) => ({ ...section }));
      }
    }
    if (transaction.docChanged) {
      next = mapSections(next, transaction.changes);
    }
    return next;
  },
});

interface Token {
  from: number;
  to: number;
  role: string;
}

interface LineState {
  blockComment: boolean;
}

const KEYWORD_ROLE: Record<string, string> = {
  '0': 'keyword',
  '1': 'builtin',
  '2': 'type',
  '3': 'variable',
  '4': 'type',
  '5': 'meta',
};

const keywordCache = new Map<string, Map<string, string>>();

function keywordMap(language: Language): Map<string, string> {
  const cached = keywordCache.get(language.id);
  if (cached) {
    return cached;
  }
  const map = new Map<string, string>();
  for (const [group, words] of Object.entries(language.keywords ?? {})) {
    const role = KEYWORD_ROLE[group] ?? 'keyword';
    for (const word of words.split(/\s+/)) {
      if (word) {
        map.set(word, role);
        const lower = word.toLowerCase();
        if (!map.has(lower)) {
          map.set(lower, role);
        }
      }
    }
  }
  keywordCache.set(language.id, map);
  return map;
}

interface CommentSyntax {
  line: string;
  blockStart: string;
  blockEnd: string;
}

function commentSyntax(language: Language): CommentSyntax {
  let line = (language.comments?.line ?? '').trim();
  let blockStart = (language.comments?.blockStart ?? '').trim();
  let blockEnd = (language.comments?.blockEnd ?? '').trim();
  if (language.id === 'html' || language.id === 'xml' || language.id === 'vue') {
    blockStart = '<!--';
    blockEnd = '-->';
  }
  if (language.id === 'python') {
    line = line || '#';
  }
  return { line, blockStart, blockEnd };
}

const MARKUP_LANGUAGES = new Set(['html', 'xml', 'vue', 'svg']);

function tokenizeMarkupLine(line: string, language: Language, state: LineState, comments: CommentSyntax): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  const push = (from: number, to: number, role: string) => {
    if (to > from) {
      tokens.push({ from, to, role });
    }
  };
  while (index < line.length) {
    if (state.blockComment) {
      const end = comments.blockEnd ? line.indexOf(comments.blockEnd, index) : -1;
      if (end < 0) {
        push(index, line.length, 'comment');
        return tokens;
      }
      push(index, end + comments.blockEnd.length, 'comment');
      index = end + comments.blockEnd.length;
      state.blockComment = false;
      continue;
    }
    if (comments.blockStart && line.startsWith(comments.blockStart, index)) {
      state.blockComment = true;
      const end = comments.blockEnd ? line.indexOf(comments.blockEnd, index + comments.blockStart.length) : -1;
      if (end < 0) {
        push(index, line.length, 'comment');
        return tokens;
      }
      push(index, end + comments.blockEnd.length, 'comment');
      state.blockComment = false;
      index = end + comments.blockEnd.length;
      continue;
    }
    const char = line[index];
    if (char === '<' && /[a-zA-Z!/?]/.test(line[index + 1] ?? '')) {
      const match = /^<\/?([a-zA-Z][\w:-]*)?/.exec(line.slice(index));
      if (match) {
        if (line.startsWith('<!', index)) {
          const close = line.indexOf('>', index);
          const endPos = close < 0 ? line.length : close + 1;
          push(index, endPos, 'meta');
          index = endPos;
          continue;
        }
        push(index, index + 1, 'tag');
        if (match[1]) {
          push(index + (line[index + 1] === '/' ? 2 : 1), index + match[0].length, 'tag');
        }
        index += match[0].length;
        // Atributos hasta cerrar la etiqueta.
        while (index < line.length && line[index] !== '>') {
          const rest = line.slice(index);
          const ws = /^\s+/.exec(rest);
          if (ws) {
            index += ws[0].length;
            continue;
          }
          const close = /^\/?>/.exec(line.slice(index));
          if (close) {
            push(index, index + close[0].length, 'tag');
            index += close[0].length;
            break;
          }
          const attr = /^[^\s=/>]+/.exec(line.slice(index));
          if (attr) {
            push(index, index + attr[0].length, 'attribute');
            index += attr[0].length;
            continue;
          }
          const eq = /^=/.exec(line.slice(index));
          if (eq) {
            push(index, index + 1, 'operator');
            index += 1;
            continue;
          }
          const quote = line[index];
          if (quote === '"' || quote === "'") {
            let end = index + 1;
            while (end < line.length && line[end] !== quote) {
              end += 1;
            }
            end = Math.min(line.length, end + 1);
            push(index, end, 'string');
            index = end;
            continue;
          }
          index += 1;
        }
        continue;
      }
    }
    if (char === '{' && language.id === 'html') {
      // Contenido de <style>: CSS sencillo.
      const end = line.indexOf('}', index);
      const stop = end < 0 ? line.length : end + 1;
      const inner = line.slice(index, stop);
      const css = /([.#]?[\w-]+)(\s*\{)/.exec(inner);
      if (css) {
        push(index + css.index, index + css.index + css[1].length, 'tag');
      }
      push(index, stop, 'punctuation');
      index = stop;
      continue;
    }
    index += 1;
  }
  return tokens;
}

/** Tokeniza una línea de código y devuelve rangos con su rol de color. */
export function tokenizeLine(
  line: string,
  languageId: string,
  state: LineState,
): Token[] {
  if (!line) {
    return [];
  }
  const language = getLanguage(languageId);
  if (language.id === 'text') {
    return [];
  }
  const comments = commentSyntax(language);
  if (MARKUP_LANGUAGES.has(language.id)) {
    return tokenizeMarkupLine(line, language, state, comments);
  }
  const tokens: Token[] = [];
  const keywords = keywordMap(language);
  const push = (from: number, to: number, role: string) => {
    if (to > from) {
      tokens.push({ from, to, role });
    }
  };
  let index = 0;
  while (index < line.length) {
    const char = line[index];
    if (state.blockComment) {
      const end = comments.blockEnd ? line.indexOf(comments.blockEnd, index) : -1;
      if (end < 0) {
        push(index, line.length, 'comment');
        return tokens;
      }
      push(index, end + comments.blockEnd.length, 'comment');
      index = end + comments.blockEnd.length;
      state.blockComment = false;
      continue;
    }
    if (char === ' ' || char === '\t') {
      index += 1;
      continue;
    }
    if (comments.blockStart && line.startsWith(comments.blockStart, index)) {
      state.blockComment = true;
      const end = comments.blockEnd ? line.indexOf(comments.blockEnd, index + comments.blockStart.length) : -1;
      if (end < 0) {
        push(index, line.length, 'comment');
        return tokens;
      }
      push(index, end + comments.blockEnd.length, 'comment');
      state.blockComment = false;
      index = end + comments.blockEnd.length;
      continue;
    }
    if (comments.line && line.startsWith(comments.line, index)) {
      push(index, line.length, 'comment');
      return tokens;
    }
    if (char === '"' || (char === "'" && comments.line !== "'") || char === '`') {
      const quote = char;
      let end = index + 1;
      while (end < line.length) {
        if (line[end] === '\\') {
          end += 2;
          continue;
        }
        if (line[end] === quote) {
          end += 1;
          break;
        }
        end += 1;
      }
      push(index, Math.min(end, line.length), 'string');
      index = end;
      continue;
    }
    if (/[0-9]/.test(char)) {
      const match = /^(0x[0-9a-fA-F]+|\d+(\.\d+)?([eE][+-]?\d+)?)/.exec(line.slice(index));
      if (match) {
        push(index, index + match[0].length, 'number');
        index += match[0].length;
        continue;
      }
    }
    if (/[A-Za-z_@$]/.test(char)) {
      const match = /^[A-Za-z_@$][\w$-]*/.exec(line.slice(index));
      if (match) {
        const word = match[0];
        let role: string | undefined = keywords.get(word) ?? keywords.get(word.toLowerCase());
        if (!role) {
          const nextChar = line[index + word.length];
          if (nextChar === '(') {
            role = 'function';
          }
        }
        if (role) {
          push(index, index + word.length, role);
        }
        index += word.length;
        continue;
      }
    }
    if (/[+\-*/%=<>!&|^~?:]/.test(char)) {
      const match = /^[+\-*/%=<>!&|^~?:]+/.exec(line.slice(index));
      if (match) {
        push(index, index + match[0].length, 'operator');
        index += match[0].length;
        continue;
      }
    }
    if (/[{}()[\];,.#]/.test(char)) {
      push(index, index + 1, 'punctuation');
      index += 1;
      continue;
    }
    index += 1;
  }
  return tokens;
}

function buildDecorations(
  view: EditorView,
  resolvePalette: PaletteResolver,
): DecorationSet {
  const sections = view.state.field(sectionsField, false) ?? [];
  if (sections.length === 0) {
    return Decoration.none;
  }
  const doc = view.state.doc;
  const ranges: Array<{ from: number; to: number; decoration: Decoration }> = [];
  const paletteCache = new Map<string, SectionPalette>();
  const paletteFor = (languageId: string): SectionPalette => {
    let palette = paletteCache.get(languageId);
    if (!palette) {
      palette = resolvePalette(languageId);
      paletteCache.set(languageId, palette);
    }
    return palette;
  };
  const visibleFrom = view.viewport.from;
  const visibleTo = view.viewport.to;

  for (const section of sections) {
    if (section.to < visibleFrom || section.from > visibleTo) {
      continue;
    }
    const palette = paletteFor(section.languageId);
    const startLine = doc.lineAt(Math.max(0, Math.min(section.from, doc.length))).number;
    const endPos = Math.max(0, Math.min(section.to, doc.length));
    const endLine = doc.lineAt(endPos).number;
    const state: LineState = { blockComment: false };
    for (let number = startLine; number <= endLine; number += 1) {
      const line = doc.line(number);
      const tokens = tokenizeLine(line.text, section.languageId, state);
      for (const token of tokens) {
        if (token.role === 'default') {
          continue;
        }
        const color = palette[token.role];
        if (!color) {
          continue;
        }
        const from = Math.max(line.from + token.from, section.from);
        const to = Math.min(line.from + token.to, section.to);
        if (to <= from) {
          continue;
        }
        ranges.push({
          from,
          to,
          decoration: Decoration.mark({
            attributes: { style: `color:${color}` },
          }),
        });
      }
    }
  }
  ranges.sort((a, b) => a.from - b.from || a.to - b.to);
  const builder = new RangeSetBuilder<Decoration>();
  let lastTo = -1;
  for (const range of ranges) {
    if (range.from < lastTo) {
      continue;
    }
    builder.add(range.from, range.to, range.decoration);
    lastTo = range.to;
  }
  return builder.finish();
}

/** Extensión que pinta los tokens de cada sección con la paleta de su lenguaje. */
export function createSectionHighlighter(resolvePalette: PaletteResolver) {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;

      constructor(view: EditorView) {
        this.decorations = buildDecorations(view, resolvePalette);
      }

      update(update: ViewUpdate) {
        const refresh = update.transactions.some((transaction) =>
          transaction.effects.some((effect) => effect.is(refreshSectionsEffect)),
        );
        const sectionsChanged =
          update.startState.field(sectionsField, false) !== update.state.field(sectionsField, false);
        if (update.docChanged || update.viewportChanged || refresh || sectionsChanged) {
          this.decorations = buildDecorations(update.view, resolvePalette);
        }
      }
    },
    { decorations: (plugin) => plugin.decorations },
  );
}
