import { RangeSetBuilder, StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView } from '@codemirror/view';

export interface HighlightRange {
  from: number;
  to: number;
}

export interface SearchHighlightState {
  ranges: HighlightRange[];
  current: number;
}

export const setSearchHighlightsEffect = StateEffect.define<SearchHighlightState>();

const emptyState: SearchHighlightState = { ranges: [], current: -1 };

const searchHighlightField = StateField.define<SearchHighlightState>({
  create: () => emptyState,
  update(value, transaction) {
    let next = value;
    for (const effect of transaction.effects) {
      if (effect.is(setSearchHighlightsEffect)) {
        next = effect.value;
      }
    }
    if (transaction.docChanged && next.ranges.length > 0) {
      next = {
        ...next,
        ranges: next.ranges.map((range) => ({
          from: transaction.changes.mapPos(range.from, 1),
          to: transaction.changes.mapPos(range.to, -1),
        })),
      };
    }
    return next;
  },
});

const searchHighlightDecorations = EditorView.decorations.compute(
  [searchHighlightField],
  (state) => {
    const { ranges, current } = state.field(searchHighlightField);
    const length = state.doc.length;
    const builder = new RangeSetBuilder<Decoration>();
    ranges.forEach((range, index) => {
      const from = Math.max(0, Math.min(range.from, length));
      const to = Math.max(from, Math.min(range.to, length));
      if (to <= from) {
        return;
      }
      builder.add(
        from,
        to,
        Decoration.mark({
          class: index === current ? 'cm-search-match current' : 'cm-search-match',
        }),
      );
    });
    return builder.finish();
  },
);

/** Resalta todas las coincidencias de Quick Find y marca la actual. */
export const searchHighlightExtension = [searchHighlightField, searchHighlightDecorations];
