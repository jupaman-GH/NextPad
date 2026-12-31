export interface LanguageComment {
  line?: string;
  blockStart?: string;
  blockEnd?: string;
}

export interface LanguageStyle {
  id: number;
  role: string;
  fg?: string;
  bg?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
}

export interface Language {
  id: string;
  name: string;
  origin: 'notepadnext' | 'nextpad';
  source?: string;
  lexer: string;
  extensions: string[];
  filenames?: string[];
  firstLine?: string[];
  tabSize?: number;
  useTabs?: boolean;
  comments?: LanguageComment;
  keywords?: Record<string, string>;
  styles: Record<string, LanguageStyle>;
}

/** Roles semánticos de NextPad. Deben coincidir con scripts/role-map.mjs. */
export const ROLES = [
  'default',
  'keyword',
  'type',
  'builtin',
  'function',
  'variable',
  'parameter',
  'constant',
  'number',
  'string',
  'stringEscape',
  'character',
  'regex',
  'verbatim',
  'operator',
  'punctuation',
  'comment',
  'commentDoc',
  'preprocessor',
  'annotation',
  'decorator',
  'tag',
  'attribute',
  'value',
  'property',
  'namespace',
  'error',
  'invalid',
  'link',
  'heading',
  'diffAdded',
  'diffRemoved',
  'diffChanged',
  'diffHeader',
  'markupBold',
  'markupItalic',
  'markupStrike',
  'markupCode',
  'markupQuote',
  'markupList',
] as const;

export type Role = (typeof ROLES)[number];
