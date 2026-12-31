import { t } from './i18n';
import { diffLines } from './diff';

export type GitFileStatus =
  | 'modified'
  | 'added'
  | 'deleted'
  | 'untracked'
  | 'renamed'
  | 'conflict'
  | 'other';

export interface GitChange {
  path: string;
  status: GitFileStatus;
}

export interface GitStatus {
  branch: string;
  changes: GitChange[];
}

export interface LineChanges {
  /** Líneas añadidas respecto a HEAD (1 = primera línea). */
  added: number[];
  /** Líneas modificadas respecto a HEAD. */
  modified: number[];
  /** Líneas del documento actual tras las que se eliminó texto de HEAD. */
  deletedAt: number[];
}

/** Cambios por línea entre el texto de HEAD y el documento actual. */
export function computeLineChanges(headText: string | null, currentText: string): LineChanges {
  const added: number[] = [];
  const modified: number[] = [];
  const deletedAt: number[] = [];
  if (headText === null) {
    // Archivo nuevo o sin seguimiento: todas las líneas cuentan como añadidas.
    const total = currentText.replace(/\r\n?/g, '\n').split('\n').length - (currentText.endsWith('\n') ? 1 : 0);
    for (let line = 1; line <= total; line += 1) {
      added.push(line);
    }
    return { added, modified, deletedAt };
  }
  const diff = diffLines(headText, currentText);
  let pendingDel = 0;
  let lastRight = 0;
  for (const line of diff.lines) {
    if (line.type === 'del') {
      pendingDel += 1;
      continue;
    }
    if (line.type === 'add' && line.right !== null) {
      if (pendingDel > 0) {
        modified.push(line.right);
        pendingDel -= 1;
      } else {
        added.push(line.right);
      }
      lastRight = line.right;
      continue;
    }
    if (pendingDel > 0) {
      deletedAt.push(lastRight);
      pendingDel = 0;
    }
    if (line.right !== null) {
      lastRight = line.right;
    }
  }
  if (pendingDel > 0) {
    deletedAt.push(lastRight);
  }
  return { added, modified, deletedAt };
}

/** Texto corto para la barra de estado a partir del estado de Git. */
export function gitSummary(status: GitStatus | null): string | null {
  if (!status) {
    return null;
  }
  const branch = status.branch || 'HEAD';
  if (status.changes.length === 0) {
    return `⎇ ${branch}`;
  }
  return t("⎇ {0} · {1} cambio(s)", [branch, status.changes.length]);
}

/** Etiqueta del cambio de un archivo concreto. */
export function fileGitLabel(status: GitStatus | null, path: string): GitFileStatus | null {
  if (!status || !path) {
    return null;
  }
  const normalized = path.replace(/\\/g, '/').toLowerCase();
  const found = status.changes.find((change) => {
    const changed = change.path.replace(/\\/g, '/').toLowerCase();
    return normalized.endsWith(changed) || changed.endsWith(normalized.split('/').pop() ?? '');
  });
  return found?.status ?? null;
}
