import { t } from './i18n';
export type FormatterMode = 'stdin' | 'file';

export interface FormatterDef {
  id: string;
  name: string;
  /** Lenguajes (id de NextPad) que formatea. */
  languages: string[];
  /** Ejecutables candidatos que se buscan en el PATH y rutas habituales. */
  executables: string[];
  /** Argumentos; `{file}` se sustituye por el archivo temporal en modo `file`. */
  args: string[];
  mode: FormatterMode;
  /** Nombre de archivo temporal sugerido (con extensión) en modo `file`. */
  tempName?: string;
  supportsSelection: boolean;
}

export const FORMATTERS: FormatterDef[] = [
  {
    id: 'clang-format',
    name: 'clang-format',
    languages: ['c', 'cpp', 'java', 'javascript', 'typescript', 'json', 'csharp', 'objectivec'],
    executables: ['clang-format'],
    args: ['--style=file', '--assume-filename={file}'],
    mode: 'stdin',
    supportsSelection: true,
  },
  {
    id: 'prettier',
    name: 'Prettier',
    languages: [
      'javascript',
      'typescript',
      'jsx',
      'tsx',
      'json',
      'jsonc',
      'json5',
      'css',
      'scss',
      'less',
      'html',
      'markdown',
      'yaml',
      'graphql',
    ],
    executables: ['prettier'],
    args: ['--stdin-filepath', '{file}'],
    mode: 'stdin',
    supportsSelection: true,
  },
  {
    id: 'black',
    name: 'Black',
    languages: ['python'],
    executables: ['black'],
    args: ['--stdin-filename', '{file}', '-'],
    mode: 'stdin',
    supportsSelection: true,
  },
  {
    id: 'ruff',
    name: 'Ruff',
    languages: ['python'],
    executables: ['ruff'],
    args: ['format', '--stdin-filename', '{file}', '-'],
    mode: 'stdin',
    supportsSelection: true,
  },
  {
    id: 'rustfmt',
    name: 'rustfmt',
    languages: ['rust'],
    executables: ['rustfmt'],
    args: ['--emit', 'stdout', '--edition', '2021'],
    mode: 'stdin',
    supportsSelection: true,
  },
  {
    id: 'gofmt',
    name: 'gofmt',
    languages: ['go'],
    executables: ['gofmt'],
    args: [],
    mode: 'stdin',
    supportsSelection: true,
  },
  {
    id: 'stylua',
    name: 'StyLua',
    languages: ['lua'],
    executables: ['stylua'],
    args: ['-'],
    mode: 'stdin',
    supportsSelection: true,
  },
  {
    id: 'sql-formatter',
    name: 'sql-formatter',
    languages: ['sql'],
    executables: ['sql-formatter'],
    args: ['-l', 'sql'],
    mode: 'stdin',
    supportsSelection: true,
  },
  {
    id: 'xmllint',
    name: 'xmllint',
    languages: ['xml'],
    executables: ['xmllint'],
    args: ['--format', '-'],
    mode: 'stdin',
    supportsSelection: true,
  },
  {
    id: 'php-cs-fixer',
    name: 'PHP-CS-Fixer',
    languages: ['php'],
    executables: ['php-cs-fixer', 'php-cs-fixer.phar'],
    args: ['fix', '{file}', '--using-cache=no', '--quiet'],
    mode: 'file',
    tempName: 'nextpad-format.php',
    supportsSelection: false,
  },
];

export const MAX_FORMAT_CHARS = 2_000_000;
export const FORMAT_TIMEOUT_MS = 5_000;

export interface FormatterRunInput {
  program: string;
  args: string[];
  input: string;
  tempName: string | null;
  timeoutMs: number;
}

export interface FormatterRunOutput {
  output: string;
  stderr: string;
  code: number;
}

/** Dependencias inyectables para probar el flujo con un formateador simulado. */
export interface FormatterDeps {
  detect: (executable: string) => Promise<string | null>;
  run: (input: FormatterRunInput) => Promise<FormatterRunOutput>;
  manualPath?: (id: string) => string;
}

export type FormatOutcome =
  | { ok: true; text: string; tool: string; unchanged: boolean }
  | { ok: false; reason: string };

/** Sustituye `{file}` por la ruta original (prettier/black usan el nombre real). */
export function formatterArgs(def: FormatterDef, filePath: string): string[] {
  return def.args.map((arg) => arg.replace(/\{file\}/g, filePath));
}

/** Formateadores registrados para un lenguaje, en orden de preferencia. */
export function formattersForLanguage(languageId: string): FormatterDef[] {
  return FORMATTERS.filter((def) => def.languages.includes(languageId));
}

export function formatterById(id: string): FormatterDef | undefined {
  return FORMATTERS.find((def) => def.id === id);
}

/**
 * Busca el ejecutable del formateador: primero la ruta manual de Ajustes y
 * luego los candidatos del registro.
 */
export async function resolveFormatter(
  def: FormatterDef,
  deps: FormatterDeps,
): Promise<string | null> {
  const manual = deps.manualPath?.(def.id)?.trim();
  if (manual) {
    return manual;
  }
  for (const candidate of def.executables) {
    const found = await deps.detect(candidate);
    if (found) {
      return found;
    }
  }
  return null;
}

/** Mensaje cuando no hay formateador para el lenguaje indicado. */
export function missingFormatterMessage(languageName: string, def: FormatterDef | undefined): string {
  if (def) {
    return t("No se encontró {0}. Instálalo o escribe su ruta en Ajustes → Formateadores.", [def.name]);
  }
  return t("No hay formateador registrado para {0}.", [languageName]);
}

/**
 * Formatea un texto con el primer formateador disponible para el lenguaje.
 * No modifica nada si falta la herramienta, el texto es demasiado grande o el
 * formateador falla.
 */
export async function formatText(
  languageId: string,
  languageName: string,
  filePath: string,
  text: string,
  deps: FormatterDeps,
  options: { selection?: boolean } = {},
): Promise<FormatOutcome> {
  const candidates = formattersForLanguage(languageId);
  if (candidates.length === 0) {
    return { ok: false, reason: missingFormatterMessage(languageName, undefined) };
  }
  if (text.length > MAX_FORMAT_CHARS) {
    return {
      ok: false,
      reason: t("El texto supera los {0} caracteres; no se formateó.", [MAX_FORMAT_CHARS.toLocaleString('es')]),
    };
  }
  if (options.selection) {
    const selectionDefs = candidates.filter((def) => def.supportsSelection);
    if (selectionDefs.length === 0) {
      return {
        ok: false,
        reason: t("{0} no admite formatear solo la selección; usa «Formatear documento».", [candidates[0].name]),
      };
    }
    candidates.splice(0, candidates.length, ...selectionDefs);
  }
  let chosen: { def: FormatterDef; program: string } | null = null;
  for (const def of candidates) {
    const program = await resolveFormatter(def, deps);
    if (program) {
      chosen = { def, program };
      break;
    }
  }
  if (!chosen) {
    return { ok: false, reason: missingFormatterMessage(languageName, candidates[0]) };
  }
  const { def, program } = chosen;
  try {
    const response = await deps.run({
      program,
      args: formatterArgs(def, filePath),
      input: text,
      tempName: def.mode === 'file' ? def.tempName ?? 'nextpad-format.txt' : null,
      timeoutMs: FORMAT_TIMEOUT_MS,
    });
    if (response.code !== 0) {
      const detail = response.stderr || t("código {0}", [response.code]);
      return { ok: false, reason: t("{0} falló: {1}", [def.name, detail]) };
    }
    if (def.mode === 'stdin' && response.output === '') {
      return { ok: false, reason: t("{0} no devolvió texto formateado.", [def.name]) };
    }
    return { ok: true, text: response.output, tool: def.name, unchanged: response.output === text };
  } catch (error) {
    const detail = typeof error === 'string' ? error : error instanceof Error ? error.message : String(error);
    return { ok: false, reason: detail };
  }
}
