import type { Language, Role } from './types';
import { ROLES } from './types';

const modules = import.meta.glob('../../languages/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, Language>;

const allLanguages = Object.values(modules).sort((a, b) => a.name.localeCompare(b.name));
const byId = new Map<string, Language>();
for (const language of allLanguages) {
  byId.set(language.id, language);
}

const filenameMap = new Map<string, string>();
const extMap = new Map<string, string[]>();

for (const language of allLanguages) {
  for (const name of language.filenames ?? []) {
    filenameMap.set(name.toLowerCase(), language.id);
  }
  for (const ext of language.extensions ?? []) {
    if (!ext) continue;
    const list = extMap.get(ext.toLowerCase()) ?? [];
    if (!list.includes(language.id)) list.push(language.id);
    extMap.set(ext.toLowerCase(), list);
  }
}

export function allLanguagesList(): Language[] {
  return allLanguages;
}

export function getLanguage(id: string | null | undefined): Language {
  return (id ? byId.get(id) : undefined) ?? (byId.get('text') as Language);
}

export function hasLanguage(id: string): boolean {
  return byId.has(id);
}

function baseName(path: string): string {
  const parts = path.split(/[\\/]/);
  return parts[parts.length - 1] ?? path;
}

function resolveTex(text: string): string {
  if (/\\documentclass|\\usepackage|\\begin\{|\\section\b|\\newcommand|\\label\{/.test(text)) {
    return 'latex';
  }
  return 'tex';
}

/** Detecta el lenguaje por nombre exacto, extensión y patrones de primera línea. */
export function detectLanguage(path: string | null, text = ''): Language | null {
  if (!path) {
    return null;
  }
  const name = baseName(path).toLowerCase();
  if (!name) {
    return null;
  }
  if (name === 'dockerfile' || name.startsWith('dockerfile.') || name.startsWith('containerfile')) {
    return getLanguage('dockerfile');
  }
  if (name === '.env' || name.startsWith('.env.')) {
    return getLanguage('dotenv');
  }
  const exact = filenameMap.get(name);
  if (exact) {
    return getLanguage(exact);
  }
  const dot = name.lastIndexOf('.');
  let candidates: string[] | undefined;
  if (dot > 0 && dot < name.length - 1) {
    const ext = name.slice(dot + 1);
    candidates = extMap.get(ext);
    if (candidates && ext === 'tex') {
      return getLanguage(resolveTex(text));
    }
  }
  if (candidates && candidates.length > 0) {
    return getLanguage(candidates[0]);
  }
  // Patrones de primera línea de los lenguajes heredados (por ejemplo shebangs).
  if (text) {
    const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
    for (const language of allLanguages) {
      for (const pattern of language.firstLine ?? []) {
        try {
          if (new RegExp(pattern, 'i').test(firstLine)) {
            return language;
          }
        } catch {
          // Patrón Lua no compatible con RegExp: se ignora.
        }
      }
    }
  }
  return null;
}

export function detectLanguageId(path: string | null, text = ''): string {
  return detectLanguage(path, text)?.id ?? 'text';
}

/** Color claro original de cada rol a partir de los estilos del lenguaje. */
export function languageLightColors(language: Language | null): Partial<Record<Role, string>> {
  const result: Partial<Record<Role, string>> = {};
  if (!language) {
    return result;
  }
  const best = new Map<string, { id: number; fg?: string }>();
  for (const style of Object.values(language.styles)) {
    if (!style.fg || !ROLES.includes(style.role as Role)) {
      continue;
    }
    const current = best.get(style.role);
    if (!current || style.id < current.id) {
      best.set(style.role, { id: style.id, fg: style.fg });
    }
  }
  for (const [role, value] of best) {
    if (value.fg) {
      result[role as Role] = value.fg;
    }
  }
  return result;
}
