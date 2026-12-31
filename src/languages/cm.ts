import {
  HighlightStyle,
  LanguageSupport,
  StreamLanguage,
  StringStream,
  syntaxHighlighting,
  type Language as CmLanguage,
} from '@codemirror/language';
import { Tag, tags } from '@lezer/highlight';
import { cpp, cppLanguage } from '@codemirror/lang-cpp';
import { java, javaLanguage } from '@codemirror/lang-java';
import { javascript, javascriptLanguage, typescriptLanguage } from '@codemirror/lang-javascript';
import { python, pythonLanguage } from '@codemirror/lang-python';
import { json, jsonLanguage } from '@codemirror/lang-json';
import { html, htmlLanguage } from '@codemirror/lang-html';
import { css, cssLanguage } from '@codemirror/lang-css';
import { xml, xmlLanguage } from '@codemirror/lang-xml';
import { rust, rustLanguage } from '@codemirror/lang-rust';
import { go, goLanguage } from '@codemirror/lang-go';
import { php, phpLanguage } from '@codemirror/lang-php';
import { sql, StandardSQL } from '@codemirror/lang-sql';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { yaml, yamlLanguage } from '@codemirror/lang-yaml';
import { diff as diffMode } from '@codemirror/legacy-modes/mode/diff';
import { shell } from '@codemirror/legacy-modes/mode/shell';
import { powerShell } from '@codemirror/legacy-modes/mode/powershell';
import { lua } from '@codemirror/legacy-modes/mode/lua';
import { ruby } from '@codemirror/legacy-modes/mode/ruby';
import { perl } from '@codemirror/legacy-modes/mode/perl';
import { r } from '@codemirror/legacy-modes/mode/r';
import { swift } from '@codemirror/legacy-modes/mode/swift';
import { haskell } from '@codemirror/legacy-modes/mode/haskell';
import { clojure } from '@codemirror/legacy-modes/mode/clojure';
import { scheme } from '@codemirror/legacy-modes/mode/scheme';
import { commonLisp } from '@codemirror/legacy-modes/mode/commonlisp';
import { vb } from '@codemirror/legacy-modes/mode/vb';
import { pascal } from '@codemirror/legacy-modes/mode/pascal';
import { tcl } from '@codemirror/legacy-modes/mode/tcl';
import { d } from '@codemirror/legacy-modes/mode/d';
import { erlang } from '@codemirror/legacy-modes/mode/erlang';
import { forth } from '@codemirror/legacy-modes/mode/forth';
import { fortran } from '@codemirror/legacy-modes/mode/fortran';
import { cobol } from '@codemirror/legacy-modes/mode/cobol';
import { cmake } from '@codemirror/legacy-modes/mode/cmake';
import { properties } from '@codemirror/legacy-modes/mode/properties';
import { toml } from '@codemirror/legacy-modes/mode/toml';
import { dockerFile } from '@codemirror/legacy-modes/mode/dockerfile';
import { nsis } from '@codemirror/legacy-modes/mode/nsis';
import { verilog } from '@codemirror/legacy-modes/mode/verilog';
import { vhdl } from '@codemirror/legacy-modes/mode/vhdl';
import { smalltalk } from '@codemirror/legacy-modes/mode/smalltalk';
import { gas } from '@codemirror/legacy-modes/mode/gas';
import { octave } from '@codemirror/legacy-modes/mode/octave';
import { coffeeScript } from '@codemirror/legacy-modes/mode/coffeescript';
import { csharp, objectiveC } from '@codemirror/legacy-modes/mode/clike';
import { sCSS, less } from '@codemirror/legacy-modes/mode/css';
import { oCaml } from '@codemirror/legacy-modes/mode/mllike';
import { stex } from '@codemirror/legacy-modes/mode/stex';
import { allLanguagesList, getLanguage } from './registry';
import type { Language, Role } from './types';

/** Tags propios para roles que no tienen equivalente estándar en lxml/Lezer. */
export const roleTag: Partial<Record<Role, Tag>> = {};
for (const role of ['diffAdded', 'diffRemoved', 'diffChanged', 'diffHeader', 'commentDoc'] as Role[]) {
  roleTag[role] = Tag.define();
}

export const highlightStyle = HighlightStyle.define([
  { tag: [tags.keyword, tags.controlKeyword, tags.definitionKeyword, tags.moduleKeyword, tags.operatorKeyword, tags.self], color: 'var(--tok-keyword)' },
  { tag: [tags.typeName, tags.className, tags.namespace, tags.standard(tags.typeName)], color: 'var(--tok-type)' },
  { tag: [tags.standard(tags.name), tags.standard(tags.variableName), tags.standard(tags.propertyName)], color: 'var(--tok-builtin)' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName), tags.definition(tags.function(tags.variableName))], color: 'var(--tok-function)' },
  { tag: [tags.variableName, tags.definition(tags.variableName)], color: 'var(--tok-variable)' },
  { tag: tags.propertyName, color: 'var(--tok-property)' },
  { tag: [tags.number, tags.integer, tags.float], color: 'var(--tok-number)' },
  { tag: [tags.bool, tags.null, tags.atom, tags.constant(tags.name), tags.constant(tags.variableName)], color: 'var(--tok-constant)' },
  { tag: tags.character, color: 'var(--tok-character)' },
  { tag: tags.string, color: 'var(--tok-string)' },
  { tag: tags.escape, color: 'var(--tok-stringEscape)' },
  { tag: tags.regexp, color: 'var(--tok-regex)' },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: 'var(--tok-comment)' },
  { tag: [tags.docComment, roleTag.commentDoc as Tag], color: 'var(--tok-commentDoc)' },
  { tag: [tags.meta, tags.documentMeta, tags.processingInstruction, tags.macroName], color: 'var(--tok-preprocessor)' },
  { tag: tags.annotation, color: 'var(--tok-annotation)' },
  { tag: tags.attributeName, color: 'var(--tok-attribute)' },
  { tag: tags.attributeValue, color: 'var(--tok-value)' },
  { tag: [tags.tagName, tags.angleBracket], color: 'var(--tok-tag)' },
  { tag: [tags.operator, tags.derefOperator, tags.arithmeticOperator, tags.logicOperator, tags.bitwiseOperator, tags.compareOperator, tags.updateOperator, tags.definitionOperator, tags.typeOperator, tags.controlOperator], color: 'var(--tok-operator)' },
  { tag: [tags.punctuation, tags.separator, tags.bracket, tags.squareBracket, tags.paren, tags.brace], color: 'var(--tok-punctuation)' },
  { tag: tags.invalid, color: 'var(--tok-invalid)' },
  { tag: tags.link, color: 'var(--tok-link)' },
  { tag: [tags.heading, tags.heading1, tags.heading2, tags.heading3, tags.heading4, tags.heading5, tags.heading6], color: 'var(--tok-heading)', fontWeight: '700' },
  { tag: tags.strong, color: 'var(--tok-markupBold)', fontWeight: '700' },
  { tag: tags.emphasis, color: 'var(--tok-markupItalic)', fontStyle: 'italic' },
  { tag: tags.strikethrough, color: 'var(--tok-markupStrike)', textDecoration: 'line-through' },
  { tag: tags.monospace, color: 'var(--tok-markupCode)' },
  { tag: tags.quote, color: 'var(--tok-markupQuote)' },
  { tag: tags.list, color: 'var(--tok-markupList)' },
  { tag: tags.contentSeparator, color: 'var(--tok-comment)' },
  { tag: tags.inserted, color: 'var(--tok-diffAdded)' },
  { tag: tags.deleted, color: 'var(--tok-diffRemoved)' },
  { tag: tags.changed, color: 'var(--tok-diffChanged)' },
  { tag: roleTag.diffAdded as Tag, color: 'var(--tok-diffAdded)' },
  { tag: roleTag.diffRemoved as Tag, color: 'var(--tok-diffRemoved)' },
  { tag: roleTag.diffChanged as Tag, color: 'var(--tok-diffChanged)' },
  { tag: roleTag.diffHeader as Tag, color: 'var(--tok-diffHeader)' },
]);

export const highlightExtension = syntaxHighlighting(highlightStyle);

const TOKEN_TABLE: Record<string, Tag> = {
  keyword: tags.keyword,
  builtin: tags.standard(tags.variableName),
  type: tags.typeName,
  variable: tags.variableName,
  string: tags.string,
  number: tags.number,
  comment: tags.comment,
  commentDoc: roleTag.commentDoc as Tag,
  operator: tags.operator,
  punctuation: tags.punctuation,
  property: tags.propertyName,
  tag: tags.tagName,
  attribute: tags.attributeName,
  meta: tags.meta,
  constant: tags.atom,
  atom: tags.atom,
  error: tags.invalid,
  invalid: tags.invalid,
  heading: tags.heading,
  header: tags.heading,
  link: tags.link,
  def: tags.function(tags.variableName),
  'variable-2': tags.function(tags.variableName),
  'variable-3': tags.typeName,
  'string-2': tags.regexp,
  qualifier: tags.typeName,
  inserted: roleTag.diffAdded as Tag,
  deleted: roleTag.diffRemoved as Tag,
  changed: roleTag.diffChanged as Tag,
  diffHeader: roleTag.diffHeader as Tag,
};

function genericParser(language: Language) {
  const keywords = new Map<string, string>();
  for (const [group, words] of Object.entries(language.keywords ?? {})) {
    const token =
      group === '0' ? 'keyword' : group === '1' ? 'builtin' : group === '2' || group === '4' ? 'type'
        : group === '3' ? 'variable' : group === '5' ? 'meta' : 'keyword';
    for (const word of words.split(/\s+/)) {
      if (word) keywords.set(word, token);
    }
  }
  const lineComment = (language.comments?.line ?? '').trim();
  const blockStart = language.comments?.blockStart;
  const blockEnd = language.comments?.blockEnd;
  const hasBlock = Boolean(blockStart && blockEnd && blockStart !== blockEnd);

  return {
    startState: () => ({ block: false }),
    token(stream: StringStream, state: { block: boolean }): string | null {
      if (state.block) {
        while (!stream.eol()) {
          if (blockEnd && stream.match(blockEnd)) {
            state.block = false;
            break;
          }
          stream.next();
        }
        return 'comment';
      }
      if (stream.eatSpace()) return null;
      if (hasBlock && blockStart && stream.match(blockStart)) {
        state.block = true;
        while (!stream.eol()) {
          if (blockEnd && stream.match(blockEnd)) {
            state.block = false;
            break;
          }
          stream.next();
        }
        return 'comment';
      }
      if (lineComment && stream.match(lineComment)) {
        stream.skipToEnd();
        return 'comment';
      }
      const next = stream.peek();
      if (next === '"' || next === "'" || next === '`') {
        const quote = stream.next();
        while (!stream.eol()) {
          const ch = stream.next();
          if (ch === '\\') stream.next();
          else if (ch === quote) break;
        }
        return 'string';
      }
      if (next && /[0-9]/.test(next)) {
        stream.match(/^0x[0-9a-f]+|^\d+(\.\d+)?([eE][+-]?\d+)?/i);
        return 'number';
      }
      if (next && /[A-Za-z_@$]/.test(next)) {
        stream.match(/^[\w@$-]+/);
        const word = stream.current();
        return keywords.get(word) ?? keywords.get(word.toLowerCase()) ?? null;
      }
      if (next && /[+\-*/%=<>!&|^~?:]/.test(next)) {
        stream.match(/^[+\-*/%=<>!&|^~?:]+/);
        return 'operator';
      }
      if (next && /[{}()[\];,.#]/.test(next)) {
        stream.next();
        return 'punctuation';
      }
      stream.next();
      return null;
    },
    tokenTable: TOKEN_TABLE,
  };
}

function delimiterParser(delimiter: string) {
  return {
    startState: () => ({}),
    token(stream: StringStream): string | null {
      if (stream.eatSpace()) return null;
      if (stream.match('#')) {
        stream.skipToEnd();
        return 'comment';
      }
      if (stream.peek() === '"') {
        stream.next();
        while (!stream.eol()) {
          const ch = stream.next();
          if (ch === '"') break;
        }
        return 'string';
      }
      if (stream.match(delimiter)) return 'punctuation';
      if (stream.match(/^-?\d+(\.\d+)?/)) return 'number';
      if (stream.match(/^[^"#\n]+?(?=\t|,|$)/)) return null;
      stream.next();
      return null;
    },
    tokenTable: TOKEN_TABLE,
  };
}

const officialSupport: Record<string, () => LanguageSupport> = {
  c: cpp,
  cpp,
  java,
  javascript: () => javascript({ jsx: true }),
  typescript: () => javascript({ typescript: true, jsx: true }),
  python,
  json,
  jsonc: json,
  jsonl: json,
  html,
  css,
  xml,
  rust,
  go,
  php,
  sql: () => sql({ dialect: StandardSQL }),
  yaml,
};

const officialLanguage: Record<string, CmLanguage> = {
  cpp: cppLanguage,
  c: cppLanguage,
  java: javaLanguage,
  javascript: javascriptLanguage,
  typescript: typescriptLanguage,
  python: pythonLanguage,
  json: jsonLanguage,
  jsonc: jsonLanguage,
  jsonl: jsonLanguage,
  html: htmlLanguage,
  css: cssLanguage,
  xml: xmlLanguage,
  rust: rustLanguage,
  go: goLanguage,
  php: phpLanguage,
  markdown: markdownLanguage,
  yaml: yamlLanguage,
};

// Parámetros de los modos legacy (modo, argumento opcional).
const legacyModes: Record<string, () => unknown> = {
  diff: () => diffMode,
  bash: () => shell,
  powershell: () => powerShell,
  lua: () => lua,
  ruby: () => ruby,
  perl: () => perl,
  r: () => r,
  swift: () => swift,
  haskell: () => haskell,
  clojure: () => clojure,
  scheme: () => scheme,
  lisp: () => commonLisp,
  vb: () => vb,
  pascal: () => pascal,
  tcl: () => tcl,
  d: () => d,
  erlang: () => erlang,
  forth: () => forth,
  fortran: () => fortran,
  fortran77: () => fortran,
  cobol: () => cobol,
  cmake: () => cmake,
  ini: () => properties,
  props: () => properties,
  toml: () => toml,
  dockerfile: () => dockerFile,
  nsis: () => nsis,
  verilog: () => verilog,
  vhdl: () => vhdl,
  smalltalk: () => smalltalk,
  asm: () => gas,
  matlab: () => octave,
  coffeescript: () => coffeeScript,
  cs: () => csharp,
  objc: () => objectiveC,
  scss: () => sCSS,
  less: () => less,
  caml: () => oCaml,
  latex: () => stex,
  tex: () => stex,
};

const languageObjects = new Map<string, CmLanguage>();
const languageExtensions = new Map<string, unknown>();

function legacyLanguage(id: string): CmLanguage | null {
  const cached = languageObjects.get(id);
  if (cached) return cached;
  const factory = legacyModes[id];
  if (!factory) return null;
  const parser = factory() as Parameters<typeof StreamLanguage.define>[0];
  const spec =
    id === 'diff'
      ? {
          ...parser,
          tokenTable: {
            ...(parser.tokenTable ?? {}),
            inserted: roleTag.diffAdded as Tag,
            deleted: roleTag.diffRemoved as Tag,
            meta: roleTag.diffHeader as Tag,
            header: roleTag.diffHeader as Tag,
          },
        }
      : parser;
  const language = StreamLanguage.define(spec);
  languageObjects.set(id, language);
  return language;
}

/** Objeto Language de CodeMirror para anidar en HTML, Markdown o PHP. */
export function nestedLanguageFor(info: string): CmLanguage | null {
  const raw = info.trim().toLowerCase().split(/\s+/)[0] ?? '';
  if (!raw) return null;
  const aliases: Record<string, string> = {
    js: 'javascript', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript',
    ts: 'typescript', tsx: 'typescript',
    py: 'python', python3: 'python',
    'c++': 'cpp', cc: 'cpp', cxx: 'cpp', h: 'cpp', hpp: 'cpp',
    rs: 'rust', golang: 'go',
    jsonc: 'json', json5: 'json', jsonl: 'json',
    md: 'markdown', mdx: 'markdown',
    yml: 'yaml', sh: 'bash', shell: 'bash', zsh: 'bash', ps1: 'powershell',
    html5: 'html', htm: 'html', svg: 'xml', xhtml: 'html',
    scss: 'scss', sass: 'scss', less: 'less',
    tex: 'latex', latex: 'latex',
  };
  const id = aliases[raw] ?? raw;
  if (id === 'php') return phpLanguage;
  const official = officialLanguage[id];
  if (official) return official;
  if (getLanguage(id).id === id) {
    return legacyLanguage(id) ?? StreamLanguage.define(genericParser(getLanguage(id)));
  }
  // Buscar por nombre visible o extensión.
  const match = allLanguagesList().find(
    (language) =>
      language.name.toLowerCase() === raw ||
      language.extensions.some((ext) => ext.toLowerCase() === raw) ||
      (language.filenames ?? []).some((name) => name.toLowerCase() === raw),
  );
  if (match) {
    return legacyLanguage(match.id) ?? StreamLanguage.define(genericParser(match));
  }
  return null;
}

/** Indica si el lenguaje tiene plegado de código (solo los lenguajes con parser propio). */
export function languageSupportsFold(id: string): boolean {
  return id === 'markdown' || Boolean(officialSupport[id]);
}

/** Extensión de lenguaje para un id de NextPad (oficial, legacy o genérica). */
export function languageExtension(id: string): unknown {
  if (languageExtensions.has(id)) {
    return languageExtensions.get(id);
  }
  let extension: unknown = [];
  if (id === 'markdown') {
    extension = [
      markdown({
        base: markdownLanguage,
        codeLanguages: (info: string) => nestedLanguageFor(info),
      }),
      highlightExtension,
    ];
  } else if (officialSupport[id]) {
    extension = [officialSupport[id](), highlightExtension];
  } else if (id === 'text') {
    extension = [highlightExtension];
  } else if (legacyModes[id]) {
    const nested = nestedLanguageFor(id);
    extension = nested ? [nested, highlightExtension] : [highlightExtension];
  } else if (id === 'csv' || id === 'tsv') {
    const parser = delimiterParser(id === 'csv' ? ',' : '\t');
    extension = [StreamLanguage.define(parser), highlightExtension];
  } else {
    const data = getLanguage(id);
    if (data.id === 'text') {
      extension = [highlightExtension];
    } else {
      extension = [StreamLanguage.define(genericParser(data)), highlightExtension];
    }
  }
  languageExtensions.set(id, extension);
  return extension;
}
