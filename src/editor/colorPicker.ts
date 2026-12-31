import { t } from '../lib/i18n';
import {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view';
import { RangeSetBuilder, type Extension } from '@codemirror/state';
import { COLOR_LANGUAGES, colorReplacement, findColors, type ColorMatch } from '../lib/colors';

class ColorWidget extends WidgetType {
  constructor(readonly match: ColorMatch) {
    super();
  }

  eq(other: ColorWidget): boolean {
    return (
      other.match.from === this.match.from &&
      other.match.to === this.match.to &&
      other.match.text === this.match.text
    );
  }

  toDOM(view: EditorView): HTMLElement {
    const wrap = document.createElement('span');
    wrap.className = 'cm-color-swatch';
    wrap.style.setProperty('--swatch', this.match.hex);
    wrap.title = t("{0} · clic para cambiar el color", [this.match.hex]);
    const match = this.match;
    wrap.addEventListener('mousedown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const input = document.createElement('input');
      input.type = 'color';
      input.className = 'cm-color-input';
      input.value = match.hex;
      input.setAttribute('aria-label', t("Cambiar color {0}", [match.hex]));
      wrap.appendChild(input);
      input.addEventListener('change', () => {
        const replacement = colorReplacement(match, input.value);
        const doc = view.state.doc;
        if (match.to <= doc.length && doc.sliceString(match.from, match.to) === match.text) {
          view.dispatch({
            changes: { from: match.from, to: match.to, insert: replacement },
            userEvent: 'input.color',
          });
        }
        input.remove();
        view.focus();
      });
      input.addEventListener('blur', () => input.remove());
      input.click();
    });
    return wrap;
  }

  ignoreEvent(): boolean {
    return true;
  }
}

function buildDecorations(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const doc = view.state.doc;
  for (const range of view.visibleRanges) {
    const text = doc.sliceString(range.from, range.to);
    for (const match of findColors(text, 400)) {
      const from = range.from + match.from;
      const to = range.from + match.to;
      if (to > range.to) {
        continue;
      }
      builder.add(from, from, Decoration.widget({ widget: new ColorWidget({ ...match, from, to }), side: 1 }));
    }
  }
  return builder.finish();
}

/** Muestras de color inline para CSS, HTML, JSON, YAML y otros lenguajes con colores. */
export function colorPickerExtension(languageId: string): Extension {
  if (!COLOR_LANGUAGES.has(languageId)) {
    return [];
  }
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;

      constructor(view: EditorView) {
        this.decorations = buildDecorations(view);
      }

      update(update: ViewUpdate) {
        if (update.docChanged || update.viewportChanged) {
          this.decorations = buildDecorations(update.view);
        }
      }
    },
    { decorations: (plugin) => plugin.decorations },
  );
}
