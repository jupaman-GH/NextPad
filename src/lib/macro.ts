import { t } from './i18n';
export interface MacroStep {
  from: number;
  to: number;
  insert: string;
}

export interface Macro {
  id: string;
  name: string;
  steps: MacroStep[];
}

/** Valida la lista de macros cargada de `macros.json` o de un archivo JSON. */
export function parseMacros(raw: unknown): Macro[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { macros?: unknown }).macros)
      ? (raw as { macros: unknown[] }).macros
      : [];
  const result: Macro[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const record = item as Record<string, unknown>;
    const id = typeof record.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(record.id) ? record.id : null;
    if (!id || seen.has(id)) {
      continue;
    }
    const name = typeof record.name === 'string' && record.name.trim() ? record.name.trim().slice(0, 80) : t("Macro {0}", [result.length + 1]);
    seen.add(id);
    result.push({ id, name, steps: sanitizeSteps(record.steps) });
    if (result.length >= 200) {
      break;
    }
  }
  return result;
}

/** Descripción corta de un paso para la lista del editor de macros. */
export function describeStep(step: MacroStep): string {
  const removed = step.to - step.from;
  if (removed > 0 && step.insert) {
    return t("Reemplazar {0} carácter(es)", [removed]);
  }
  if (removed > 0) {
    return t("Borrar {0} carácter(es)", [removed]);
  }
  if (step.insert) {
    return t("Insertar texto");
  }
  return t("Sin cambio");
}

/** Valida y normaliza una lista de pasos (posiciones no negativas y ordenadas). */
export function sanitizeSteps(steps: unknown): MacroStep[] {
  if (!Array.isArray(steps)) {
    return [];
  }
  const result: MacroStep[] = [];
  for (const raw of steps) {
    if (!raw || typeof raw !== 'object') {
      continue;
    }
    const item = raw as Record<string, unknown>;
    const from = Math.max(0, Math.floor(Number(item.from) || 0));
    const to = Math.max(from, Math.floor(Number(item.to) || from));
    const insert = typeof item.insert === 'string' ? item.insert : '';
    result.push({ from, to, insert });
    if (result.length >= 5000) {
      break;
    }
  }
  return result;
}

/** Posición segura para reproducir un paso sobre un documento actual. */
export function clampStep(step: MacroStep, docLength: number): MacroStep {
  const from = Math.max(0, Math.min(step.from, docLength));
  const to = Math.max(from, Math.min(step.to, docLength));
  return { from, to, insert: step.insert };
}

/** Limpia el nombre de una macro y le pone uno por defecto si está vacío. */
export function macroName(name: string, existing: Macro[]): string {
  const trimmed = name.trim().slice(0, 80);
  if (trimmed) {
    return trimmed;
  }
  const base = t("Macro");
  let index = existing.length + 1;
  const names = new Set(existing.map((item) => item.name.toLowerCase()));
  while (names.has(`${base} ${index}`.toLowerCase())) {
    index += 1;
  }
  return `${base} ${index}`;
}

/** Texto resumen para la barra de estado cuando se graba una macro. */
export function recordingSummary(steps: MacroStep[]): string {
  const total = steps.reduce((sum, step) => sum + step.insert.length, 0);
  return t("{0} paso(s) · {1} carácter(es) insertado(s)", [steps.length, total]);
}
