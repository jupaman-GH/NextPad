import { Prec, RangeSetBuilder, StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView, GutterMarker, gutter } from '@codemirror/view';

export const toggleBookmarkEffect = StateEffect.define<number>();
export const setBookmarksEffect = StateEffect.define<number[]>();

/** Líneas con marcador (1 = primera línea), ordenadas. */
export const bookmarkField = StateField.define<number[]>({
  create: () => [],
  update(lines, transaction) {
    let next = lines;
    for (const effect of transaction.effects) {
      if (effect.is(toggleBookmarkEffect)) {
        const line = effect.value;
        next = next.includes(line)
          ? next.filter((item) => item !== line)
          : [...next, line].sort((a, b) => a - b);
      } else if (effect.is(setBookmarksEffect)) {
        next = [...new Set(effect.value.filter((item) => Number.isInteger(item) && item > 0))].sort(
          (a, b) => a - b,
        );
      }
    }
    return next;
  },
});

class BookmarkMarker extends GutterMarker {
  elementClass = 'cm-bookmark-marker';

  toDOM(): Node {
    const span = document.createElement('span');
    span.className = 'cm-bookmark-marker';
    span.textContent = '⚑';
    return span;
  }
}

const bookmarkMarker = new BookmarkMarker();

const bookmarkGutter = gutter({
  class: 'cm-bookmark-gutter',
  markers(view) {
    const builder = new RangeSetBuilder<GutterMarker>();
    const doc = view.state.doc;
    const lines = view.state.field(bookmarkField, false) ?? [];
    for (const number of lines) {
      if (number >= 1 && number <= doc.lines) {
        const from = doc.line(number).from;
        builder.add(from, from, bookmarkMarker);
      }
    }
    return builder.finish();
  },
  initialSpacer: () => bookmarkMarker,
  domEventHandlers: {
    mousedown(view, line) {
      const number = view.state.doc.lineAt(line.from).number;
      view.dispatch({ effects: toggleBookmarkEffect.of(number) });
      return true;
    },
  },
});

const bookmarkLineDecorations = EditorView.decorations.compute([bookmarkField], (state) => {
  const lines = state.field(bookmarkField);
  const doc = state.doc;
  const builder = new RangeSetBuilder<Decoration>();
  for (const number of lines) {
    if (number >= 1 && number <= doc.lines) {
      const from = doc.line(number).from;
      builder.add(from, from, Decoration.line({ class: 'cm-bookmark-line' }));
    }
  }
  return builder.finish();
});

/** Canal lateral con marcador por línea, clic para alternar y fondo de línea. */
export const bookmarkExtension = [bookmarkField, Prec.high(bookmarkGutter), bookmarkLineDecorations];
