import { t } from '../lib/i18n';
import { RangeSetBuilder, StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view';

export interface GitLineChange {
  added: number[];
  modified: number[];
  deletedAt: number[];
}

export const setGitChangesEffect = StateEffect.define<GitLineChange>();

const emptyChanges: GitLineChange = { added: [], modified: [], deletedAt: [] };

const gitChangesField = StateField.define<GitLineChange>({
  create: () => emptyChanges,
  update(value, transaction) {
    let next = value;
    for (const effect of transaction.effects) {
      if (effect.is(setGitChangesEffect)) {
        next = effect.value;
      }
    }
    return next;
  },
});

function buildDecorations(view: EditorView): DecorationSet {
  const changes = view.state.field(gitChangesField, false) ?? emptyChanges;
  const doc = view.state.doc;
  const builder = new RangeSetBuilder<Decoration>();
  const marks: Array<{ line: number; cls: string; title: string }> = [];
  for (const line of changes.added) {
    marks.push({ line, cls: 'cm-git-added', title: t("Añadido en Git") });
  }
  for (const line of changes.modified) {
    marks.push({ line, cls: 'cm-git-modified', title: t("Modificado en Git") });
  }
  for (const line of changes.deletedAt) {
    marks.push({ line, cls: 'cm-git-deleted', title: t("Línea eliminada en Git") });
  }
  marks.sort((a, b) => a.line - b.line);
  const seen = new Set<number>();
  for (const mark of marks) {
    const number = Math.max(1, Math.min(mark.line, doc.lines));
    if (seen.has(number)) {
      continue;
    }
    seen.add(number);
    const info = doc.line(number);
    builder.add(
      info.from,
      info.from,
      Decoration.line({
        class: mark.cls,
        attributes: { title: mark.title, 'data-git-line': String(number) },
      }),
    );
  }
  return builder.finish();
}

const gitDiffPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = buildDecorations(view);
    }

    update(update: ViewUpdate) {
      if (
        update.docChanged ||
        update.startState.field(gitChangesField, false) !== update.state.field(gitChangesField, false)
      ) {
        this.decorations = buildDecorations(update.view);
      }
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

export const gitDiffExtension = [gitChangesField, gitDiffPlugin];
