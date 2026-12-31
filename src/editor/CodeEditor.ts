import { t } from '../lib/i18n';
import {
  Annotation,
  Compartment,
  EditorSelection,
  EditorState,
  RangeSetBuilder,
  StateEffect,
  StateField,
  Transaction,
  type Extension,
  type TransactionSpec,
} from '@codemirror/state';
import {
  Decoration,
  EditorView,
  ViewPlugin,
  crosshairCursor,
  drawSelection,
  dropCursor,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  highlightWhitespace,
  keymap,
  lineNumbers,
  rectangularSelection,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view';
import {
  bracketMatching,
  defaultHighlightStyle,
  foldGutter,
  foldKeymap,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
} from '@codemirror/language';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { highlightSelectionMatches, openSearchPanel } from '@codemirror/search';
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
} from '@codemirror/autocomplete';
import { lintKeymap, linter, type Diagnostic } from '@codemirror/lint';
import { languageExtension, languageSupportsFold } from '../languages/cm';
import type { Cursor, Settings } from '../lib/ipc';
import { validateDocument, VALIDATED_LANGUAGES, type Problem } from '../lib/validation';
import { minimapExtension, minimapSpacing } from './minimap';
import { colorPickerExtension } from './colorPicker';
import { searchHighlightExtension, setSearchHighlightsEffect, type HighlightRange } from './searchHighlight';
import { bookmarkExtension, bookmarkField, setBookmarksEffect, toggleBookmarkEffect } from './bookmarks';
import { clampStep, type MacroStep } from '../lib/macro';
import { findSnippetAt, type Snippet } from '../lib/snippets';
import { gitDiffExtension, setGitChangesEffect, type GitLineChange } from './gitDiff';
import {
  createSectionHighlighter,
  refreshSectionsEffect,
  sectionsField,
  setSectionsEffect,
  type PaletteResolver,
} from './languageSections';
import type { DetectedSection } from '../lib/detection';

/** Idiomas donde se activa el corrector ortográfico nativo del WebView. */
export function spellcheckEnabled(languageId: string, enabled: boolean): boolean {
  return enabled && (languageId === 'text' || languageId === 'markdown');
}

export interface EditorOptions {
  fontFamily: string;
  fontSize: number;
  wordWrap: boolean;
  tabSize: number;
  showWhitespace: boolean;
  indentGuides: boolean;
  minimap: boolean;
  autoClosePairs: boolean;
  spellcheck: boolean;
}

export function editorOptionsFromSettings(
  settings: Pick<
    Settings,
    | 'editorFont'
    | 'editorFontSize'
    | 'wordWrap'
    | 'tabSize'
    | 'showWhitespace'
    | 'indentGuides'
    | 'minimap'
    | 'autoClosePairs'
    | 'spellcheck'
  >,
): EditorOptions {
  return {
    fontFamily: settings.editorFont,
    fontSize: settings.editorFontSize,
    wordWrap: settings.wordWrap,
    tabSize: settings.tabSize,
    showWhitespace: settings.showWhitespace,
    indentGuides: settings.indentGuides,
    minimap: settings.minimap,
    autoClosePairs: settings.autoClosePairs,
    spellcheck: settings.spellcheck,
  };
}

export interface EditorCallbacks {
  onDocChanged: (tabId: string, stats: { length: number; lines: number }, overwrite: boolean) => void;
  onCursor: (tabId: string, cursor: Cursor, selected: number, overwrite: boolean) => void;
  onDiagnostics?: (tabId: string, problems: Problem[]) => void;
  /** Clic derecho en el editor; el App muestra su propio menú contextual. */
  onContextMenu?: (tabId: string, x: number, y: number) => void;
  /**
   * Pegado de texto. Si devuelve `true`, el App ya insertó el texto y CodeMirror
   * no hace el pegado por su cuenta.
   */
  onPaste?: (tabId: string, text: string, from: number, to: number) => boolean;
}

export interface PaneHandle {
  view: EditorView;
  setTab: (tabId: string) => void;
  dispose: () => void;
}

const syncAnnotation = Annotation.define<boolean>();
const toggleOverwriteEffect = StateEffect.define<null>();

const overwriteField = StateField.define<boolean>({
  create: () => false,
  update(value, transaction) {
    let next = value;
    for (const effect of transaction.effects) {
      if (effect.is(toggleOverwriteEffect)) {
        next = !next;
      }
    }
    return next;
  },
});

function toggleOverwriteCommand(view: EditorView): boolean {
  view.dispatch({ effects: toggleOverwriteEffect.of(null) });
  return true;
}

const overwriteInput = EditorView.domEventHandlers({
  keydown(event, view) {
    if (!view.state.field(overwriteField, false)) {
      return false;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) {
      return false;
    }
    if (event.key.length !== 1) {
      return false;
    }
    const selection = view.state.selection.main;
    if (!selection.empty) {
      return false;
    }
    const pos = selection.head;
    const line = view.state.doc.lineAt(pos);
    if (pos >= line.to) {
      return false;
    }
    const next = view.state.doc.sliceString(pos, line.to);
    const codePoint = next.codePointAt(0) ?? 0;
    const size = codePoint > 0xffff ? 2 : 1;
    view.dispatch({
      changes: { from: pos, to: Math.min(pos + size, line.to), insert: event.key },
      selection: { anchor: pos + event.key.length },
      userEvent: 'input.type',
      scrollIntoView: true,
    });
    return true;
  },
});

const overwriteExtension: Extension = [
  overwriteField,
  keymap.of([{ key: 'Insert', run: toggleOverwriteCommand }]),
  overwriteInput,
];

function buildIndentDecorations(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const doc = view.state.doc;
  const startLine = doc.lineAt(view.viewport.from).number;
  const endLine = doc.lineAt(view.viewport.to).number;
  const tabSize = view.state.tabSize;
  for (let number = startLine; number <= endLine; number += 1) {
    const line = doc.line(number);
    if (!line.text) {
      continue;
    }
    let columns = 0;
    for (let index = 0; index < line.text.length; index += 1) {
      const char = line.text[index];
      if (char === ' ') {
        columns += 1;
      } else if (char === '\t') {
        columns += tabSize - (columns % tabSize);
      } else {
        break;
      }
    }
    const levels = Math.floor(columns / tabSize);
    if (levels > 0) {
      builder.add(
        line.from,
        line.from,
        Decoration.line({
          attributes: {
            class: 'cm-indent-guide',
            style: `--indent-tab:${tabSize}ch;background-size:${levels * tabSize}ch 100%`,
          },
        }),
      );
    }
  }
  return builder.finish();
}

const indentGuidePlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = buildIndentDecorations(view);
    }

    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged || update.geometryChanged) {
        this.decorations = buildIndentDecorations(update.view);
      }
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

function fontTheme(options: EditorOptions): Extension {
  const family = `'${options.fontFamily.replace(/'/g, "\\'")}', 'Cascadia Mono', Consolas, monospace`;
  return EditorView.theme({
    '&': { fontSize: `${options.fontSize}px`, height: '100%' },
    '.cm-scroller': { fontFamily: family, lineHeight: '1.55' },
    '.cm-content': { color: 'var(--editor-text)', caretColor: 'var(--editor-text)' },
  });
}

function readOnlyExtension(readOnly: boolean): Extension {
  return readOnly ? [EditorState.readOnly.of(true), EditorView.editable.of(false)] : [];
}

/**
 * Coordina un EditorState por documento y una o dos vistas (panel normal y
 * panel dividido). El texto vive en CodeMirror; React solo guarda metadatos.
 */
export class EditorManager {
  private states = new Map<string, EditorState>();
  private views = new Set<EditorView>();
  private tabOfView = new WeakMap<EditorView, string>();
  private callbacks: EditorCallbacks;
  private options: EditorOptions;
  private wrapCompartment = new Compartment();
  private tabCompartment = new Compartment();
  private readOnlyCompartment = new Compartment();
  private whitespaceCompartment = new Compartment();
  private indentCompartment = new Compartment();
  private fontCompartment = new Compartment();
  private languageCompartment = new Compartment();
  private foldCompartment = new Compartment();
  private minimapCompartment = new Compartment();
  private closeBracketsCompartment = new Compartment();
  private colorCompartment = new Compartment();
  private lintCompartment = new Compartment();
  private columnCompartment = new Compartment();
  private spellCompartment = new Compartment();
  private snippets: Snippet[] = [];
  private columnMode = false;
  private tabLanguage = new Map<string, string>();
  private pendingReveal = new Map<string, { from: number; to: number }>();
  private indentOverrides = new Map<string, { tabSize: number; useTabs: boolean }>();
  private recordingMacro = false;
  private recordedSteps: MacroStep[] = [];
  private paletteResolver: PaletteResolver = () => ({});
  private sectionHighlighter = createSectionHighlighter((id) => this.paletteResolver(id));

  constructor(options: EditorOptions, callbacks: EditorCallbacks) {
    this.options = options;
    this.callbacks = callbacks;
  }

  /** Fija la función que da la paleta de colores de cada lenguaje (según el tema activo). */
  setPaletteResolver(resolver: PaletteResolver): void {
    this.paletteResolver = resolver;
    this.refreshSectionHighlight();
  }

  private editorEventHandlers(): Extension {
    return EditorView.domEventHandlers({
      contextmenu: (event, view) => {
        if (!this.callbacks.onContextMenu) {
          return false;
        }
        const tabId = this.tabOfView.get(view);
        if (!tabId) {
          return false;
        }
        const mouse = event as MouseEvent;
        this.callbacks.onContextMenu(tabId, mouse.clientX, mouse.clientY);
        event.preventDefault();
        return true;
      },
      paste: (event, view) => {
        const tabId = this.tabOfView.get(view);
        if (!tabId || !this.callbacks.onPaste) {
          return false;
        }
        const text = (event as ClipboardEvent).clipboardData?.getData('text/plain') ?? '';
        if (!text) {
          return false;
        }
        const range = view.state.selection.main;
        const handled = this.callbacks.onPaste(tabId, text, range.from, range.to);
        if (handled) {
          event.preventDefault();
        }
        return handled;
      },
    });
  }

  /** Reemplaza las secciones de lenguaje con color propio (texto mixto). */
  setSections(tabId: string, sections: DetectedSection[]): void {
    const state = this.states.get(tabId);
    if (!state) {
      return;
    }
    const updated = state.update({ effects: setSectionsEffect.of(sections) }).state;
    this.states.set(tabId, updated);
    this.syncViews(tabId, updated);
  }

  getSections(tabId: string): DetectedSection[] {
    const state = this.viewForTab(tabId)?.state ?? this.states.get(tabId);
    return [...(state?.field(sectionsField, false) ?? [])];
  }

  /** Asigna un lenguaje a un rango (por ejemplo, la selección o el texto pegado). */
  addSection(tabId: string, from: number, to: number, languageId: string): void {
    const state = this.states.get(tabId);
    if (!state || to <= from) {
      return;
    }
    const length = state.doc.length;
    const start = Math.max(0, Math.min(from, length));
    const end = Math.max(start, Math.min(to, length));
    const rest = this.getSections(tabId)
      .filter((section) => section.to <= start || section.from >= end)
      .map((section) => ({ ...section }));
    rest.push({ from: start, to: end, languageId });
    rest.sort((a, b) => a.from - b.from);
    this.setSections(tabId, rest);
  }

  /** Quita el color propio de lenguaje de un rango. */
  clearSectionsRange(tabId: string, from: number, to: number): void {
    const next: DetectedSection[] = [];
    for (const section of this.getSections(tabId)) {
      if (section.to <= from || section.from >= to) {
        next.push({ ...section });
        continue;
      }
      if (section.from < from) {
        next.push({ from: section.from, to: from, languageId: section.languageId });
      }
      if (section.to > to) {
        next.push({ from: to, to: section.to, languageId: section.languageId });
      }
    }
    this.setSections(tabId, next);
  }

  /** Recalcula los colores de las secciones (por ejemplo, tras cambiar de tema). */
  refreshSectionHighlight(): void {
    for (const [tabId, state] of [...this.states]) {
      if ((state.field(sectionsField, false) ?? []).length === 0) {
        continue;
      }
      const updated = state.update({ effects: refreshSectionsEffect.of(null) }).state;
      this.states.set(tabId, updated);
      let dispatched = false;
      for (const view of this.views) {
        if (this.tabOfView.get(view) === tabId) {
          view.dispatch({ effects: refreshSectionsEffect.of(null) });
          this.states.set(tabId, view.state);
          dispatched = true;
        }
      }
      if (!dispatched) {
        this.states.set(tabId, updated);
      }
    }
  }

  private syncViews(tabId: string, state: EditorState): void {
    for (const view of this.views) {
      if (this.tabOfView.get(view) === tabId) {
        view.setState(state);
      }
    }
  }

  /** Texto seleccionado en la vista activa del documento. */
  getSelectedText(tabId: string): string {
    const state = this.viewForTab(tabId)?.state ?? this.states.get(tabId);
    if (!state) {
      return '';
    }
    const range = state.selection.main;
    return range.empty ? '' : state.sliceDoc(range.from, range.to);
  }

  /** Extensiones equivalentes a basicSetup, con el cierre de pares configurable. */
  private baseSetup(): Extension[] {
    return [
      lineNumbers(),
      highlightActiveLineGutter(),
      highlightSpecialChars(),
      history(),
      drawSelection(),
      dropCursor(),
      EditorState.allowMultipleSelections.of(true),
      indentOnInput(),
      syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
      bracketMatching(),
      autocompletion(),
      crosshairCursor(),
      highlightActiveLine(),
      highlightSelectionMatches(),
      keymap.of([
        { key: 'Tab', run: (view) => this.expandSnippetAtCursor(view) },
        ...closeBracketsKeymap,
        ...defaultKeymap,
        ...historyKeymap,
        ...foldKeymap,
        ...completionKeymap,
        ...lintKeymap,
      ]),
    ];
  }

  private lintExtension(tabId: string, languageId: string): Extension {
    if (!VALIDATED_LANGUAGES.has(languageId)) {
      return [];
    }
    return linter(
      (view) => {
        const current = this.tabLanguage.get(tabId) ?? languageId;
        const problems = validateDocument(current, view.state.doc.toString());
        this.callbacks.onDiagnostics?.(tabId, problems);
        const diagnostics: Diagnostic[] = problems.map((problem) => ({
          from: problem.from,
          to: Math.max(problem.from, Math.min(problem.to, view.state.doc.length)),
          severity: problem.severity,
          message: t("{0} (línea {1}, columna {2})", [problem.message, problem.line, problem.column]),
        }));
        return diagnostics;
      },
      { delay: 300 },
    );
  }

  private extensions(readOnly: boolean, languageId: string, tabId: string): Extension[] {
    const options = this.options;
    return [
      ...this.baseSetup(),
      this.languageCompartment.of(languageExtension(languageId) as Extension),
      this.foldCompartment.of(this.foldExtension(languageId)),
      this.closeBracketsCompartment.of(options.autoClosePairs ? closeBrackets() : []),
      this.wrapCompartment.of(options.wordWrap ? EditorView.lineWrapping : []),
      this.tabCompartment.of(this.tabExtension(tabId)),
      this.readOnlyCompartment.of(readOnlyExtension(readOnly)),
      this.whitespaceCompartment.of(options.showWhitespace ? highlightWhitespace() : []),
      this.indentCompartment.of(options.indentGuides ? indentGuidePlugin : []),
      this.fontCompartment.of(fontTheme(options)),
      this.minimapCompartment.of(options.minimap ? [minimapExtension, minimapSpacing] : []),
      this.colorCompartment.of(colorPickerExtension(languageId)),
      this.lintCompartment.of(this.lintExtension(tabId, languageId)),
      this.columnCompartment.of(this.columnExtension()),
      this.spellCompartment.of(this.spellExtension(languageId)),
      gitDiffExtension,
      searchHighlightExtension,
      bookmarkExtension,
      overwriteExtension,
      sectionsField,
      this.sectionHighlighter,
      this.editorEventHandlers(),
      EditorView.updateListener.of((update) => this.handleUpdate(update)),
    ];
  }

  private foldExtension(languageId: string): Extension {
    return languageSupportsFold(languageId) ? foldGutter() : [];
  }

  private spellExtension(languageId: string): Extension {
    if (!spellcheckEnabled(languageId, this.options.spellcheck)) {
      return [];
    }
    return EditorView.contentAttributes.of({ spellcheck: 'true', lang: 'es' });
  }

  setSpellcheck(enabled: boolean): void {
    if (this.options.spellcheck === enabled) {
      return;
    }
    this.options = { ...this.options, spellcheck: enabled };
    for (const [tabId, state] of [...this.states]) {
      const languageId = this.tabLanguage.get(tabId) ?? 'text';
      this.states.set(
        tabId,
        state.update({ effects: this.spellCompartment.reconfigure(this.spellExtension(languageId)) }).state,
      );
    }
    for (const view of this.views) {
      const tabId = this.tabOfView.get(view);
      const state = tabId ? this.states.get(tabId) : undefined;
      if (state) {
        view.setState(state);
      }
    }
  }

  setSnippets(snippets: Snippet[]): void {
    this.snippets = snippets;
  }

  private expandSnippetAtCursor(view: EditorView): boolean {
    if (this.snippets.length === 0) {
      return false;
    }
    const selection = view.state.selection.main;
    if (!selection.empty) {
      return false;
    }
    const found = findSnippetAt(view.state.doc.toString(), selection.head, this.snippets);
    if (!found) {
      return false;
    }
    view.dispatch({
      changes: { from: found.from, to: found.to, insert: found.insert },
      selection: { anchor: found.from + found.cursorOffset },
      userEvent: 'input.snippet',
      scrollIntoView: true,
    });
    return true;
  }

  getCursorOffset(tabId: string): number {
    const state = this.viewForTab(tabId)?.state ?? this.states.get(tabId);
    return state?.selection.main.head ?? 0;
  }

  /** Inserta texto en la selección actual (snippets, pegar como texto plano…). */
  insertAtSelection(tabId: string, text: string, cursorOffset?: number): void {
    const state = this.viewForTab(tabId)?.state ?? this.states.get(tabId);
    if (!state) {
      return;
    }
    const range = state.selection.main;
    const insert = text.replace(/\r\n?/g, '\n');
    const anchor = range.from + (cursorOffset ?? insert.length);
    this.applySpec(tabId, {
      changes: { from: range.from, to: range.to, insert },
      selection: { anchor },
      userEvent: 'input.paste',
      scrollIntoView: true,
    });
    this.focus(tabId);
  }

  setGitChanges(tabId: string, changes: GitLineChange): void {
    this.applySpec(tabId, { effects: setGitChangesEffect.of(changes) });
  }

  ensureState(
    tabId: string,
    text: string,
    readOnly: boolean,
    cursor?: Cursor | null,
    languageId = 'text',
  ): void {
    if (this.states.has(tabId)) {
      this.setLanguage(tabId, languageId);
      return;
    }
    this.tabLanguage.set(tabId, languageId);
    let state = EditorState.create({ doc: text, extensions: this.extensions(readOnly, languageId, tabId) });
    if (cursor && cursor.line >= 1) {
      const lineNumber = Math.min(Math.max(1, Math.floor(cursor.line)), state.doc.lines);
      const line = state.doc.line(lineNumber);
      const column = Math.max(0, Math.min(Math.floor(cursor.column) - 1, line.length));
      state = state.update({ selection: EditorSelection.cursor(line.from + column) }).state;
    }
    this.states.set(tabId, state);
  }

  stats(tabId: string): { length: number; lines: number } {
    const state = this.states.get(tabId);
    if (!state) {
      return { length: 0, lines: 1 };
    }
    return { length: state.doc.length, lines: state.doc.lines };
  }

  getText(tabId: string): string {
    return this.states.get(tabId)?.doc.toString() ?? '';
  }

  removeTab(tabId: string): void {
    this.states.delete(tabId);
    this.tabLanguage.delete(tabId);
    this.indentOverrides.delete(tabId);
  }

  setLanguage(tabId: string, languageId: string): void {
    if (this.tabLanguage.get(tabId) === languageId) {
      return;
    }
    const state = this.states.get(tabId);
    if (!state) {
      return;
    }
    this.tabLanguage.set(tabId, languageId);
    this.callbacks.onDiagnostics?.(tabId, []);
    const updated = state.update({
      effects: [
        this.languageCompartment.reconfigure(languageExtension(languageId) as Extension),
        this.foldCompartment.reconfigure(this.foldExtension(languageId)),
        this.colorCompartment.reconfigure(colorPickerExtension(languageId)),
        this.lintCompartment.reconfigure(this.lintExtension(tabId, languageId)),
        this.spellCompartment.reconfigure(this.spellExtension(languageId)),
      ],
    }).state;
    this.states.set(tabId, updated);
    for (const view of this.views) {
      if (this.tabOfView.get(view) === tabId) {
        view.setState(updated);
      }
    }
  }

  getLanguage(tabId: string): string {
    return this.tabLanguage.get(tabId) ?? 'text';
  }

  private columnExtension(): Extension {
    return rectangularSelection(this.columnMode ? { eventFilter: () => true } : undefined);
  }

  private tabExtension(tabId: string): Extension {
    const override = this.indentOverrides.get(tabId);
    const tabSize = override?.tabSize ?? this.options.tabSize;
    const useTabs = override?.useTabs ?? false;
    const unit = useTabs ? '\t' : ' '.repeat(tabSize);
    return [EditorState.tabSize.of(tabSize), indentUnit.of(unit)];
  }

  /** Indentación por archivo (EditorConfig o detectada al abrir). */
  setIndentOverride(
    tabId: string,
    indent: { tabSize: number; useTabs: boolean } | null,
  ): void {
    if (indent) {
      this.indentOverrides.set(tabId, {
        tabSize: Math.max(1, Math.min(16, Math.floor(indent.tabSize))),
        useTabs: indent.useTabs,
      });
    } else {
      this.indentOverrides.delete(tabId);
    }
    const state = this.states.get(tabId);
    if (state) {
      const updated = state.update({
        effects: this.tabCompartment.reconfigure(this.tabExtension(tabId)),
      }).state;
      this.states.set(tabId, updated);
      for (const view of this.views) {
        if (this.tabOfView.get(view) === tabId) {
          view.setState(updated);
        }
      }
    }
  }

  startMacroRecording(): void {
    this.recordingMacro = true;
    this.recordedSteps = [];
  }

  stopMacroRecording(): MacroStep[] {
    this.recordingMacro = false;
    const steps = this.recordedSteps;
    this.recordedSteps = [];
    return steps;
  }

  isRecordingMacro(): boolean {
    return this.recordingMacro;
  }

  getRecordedSteps(): MacroStep[] {
    return [...this.recordedSteps];
  }

  /** Reproduce una macro paso a paso; las posiciones se ajustan al documento actual. */
  playMacro(tabId: string, steps: MacroStep[]): number {
    let applied = 0;
    for (const step of steps) {
      const state = this.viewForTab(tabId)?.state ?? this.states.get(tabId);
      if (!state) {
        break;
      }
      const safe = clampStep(step, state.doc.length);
      if (safe.from === safe.to && !safe.insert) {
        continue;
      }
      this.applySpec(tabId, {
        changes: { from: safe.from, to: safe.to, insert: safe.insert },
        userEvent: 'input.macro',
      });
      applied += 1;
    }
    return applied;
  }

  /** Modo columna: arrastrar con el ratón selecciona un rectángulo en todas las líneas. */
  setColumnMode(enabled: boolean): void {
    if (this.columnMode === enabled) {
      return;
    }
    this.columnMode = enabled;
    const effects = [this.columnCompartment.reconfigure(this.columnExtension())];
    for (const [tabId, state] of [...this.states]) {
      this.states.set(tabId, state.update({ effects }).state);
    }
    for (const view of this.views) {
      const tabId = this.tabOfView.get(view);
      if (!tabId) {
        continue;
      }
      const state = this.states.get(tabId);
      if (state) {
        view.setState(state);
      }
    }
  }

  getColumnMode(): boolean {
    return this.columnMode;
  }

  private applySpec(tabId: string, spec: TransactionSpec): boolean {
    const view = this.viewForTab(tabId);
    if (view) {
      view.dispatch(spec);
      return true;
    }
    const state = this.states.get(tabId);
    if (!state) {
      return false;
    }
    const transaction = state.update(spec);
    this.states.set(tabId, transaction.state);
    if (transaction.docChanged) {
      const doc = transaction.state.doc;
      this.callbacks.onDocChanged(
        tabId,
        { length: doc.length, lines: doc.lines },
        transaction.state.field(overwriteField, false) ?? false,
      );
    }
    return true;
  }

  /** Reemplaza rangos en una sola transacción (una sola acción de deshacer). */
  replaceRanges(tabId: string, edits: Array<{ from: number; to: number; insert: string }>): number {
    if (edits.length === 0) {
      return 0;
    }
    const sorted = [...edits].sort((a, b) => a.from - b.from || a.to - b.to);
    this.applySpec(tabId, {
      changes: sorted.map((edit) => ({ from: edit.from, to: edit.to, insert: edit.insert })),
      userEvent: 'input.replace',
    });
    return sorted.length;
  }

  setSearchHighlights(tabId: string, ranges: HighlightRange[], current: number): void {
    this.applySpec(tabId, {
      effects: setSearchHighlightsEffect.of({ ranges, current }),
    });
  }

  getSelectionRange(tabId: string): { from: number; to: number } | null {
    const state = this.viewForTab(tabId)?.state ?? this.states.get(tabId);
    if (!state) {
      return null;
    }
    const range = state.selection.main;
    return range.empty ? null : { from: range.from, to: range.to };
  }

  selectRange(tabId: string, from: number, to: number): void {
    const view = this.viewForTab(tabId);
    if (!view) {
      return;
    }
    const length = view.state.doc.length;
    const start = Math.max(0, Math.min(from, length));
    const end = Math.max(start, Math.min(to, length));
    view.dispatch({
      selection: EditorSelection.range(start, end),
      effects: EditorView.scrollIntoView(start, { y: 'center' }),
      userEvent: 'select',
    });
  }

  /** Va a una línea y columna (base 1) y selecciona `length` caracteres. */
  gotoLineColumn(tabId: string, line: number, column: number, length = 0): void {
    const rangeAt = (doc: EditorState['doc']): { from: number; to: number } => {
      const number = Math.min(Math.max(1, Math.floor(line)), doc.lines);
      const info = doc.line(number);
      const from = info.from + Math.max(0, Math.min(Math.floor(column) - 1, info.length));
      const to = Math.min(info.to, from + Math.max(0, Math.floor(length)));
      return { from, to };
    };
    const view = this.viewForTab(tabId);
    if (!view) {
      // La pestaña aún no está en pantalla: se guarda la selección para cuando se muestre.
      const state = this.states.get(tabId);
      if (!state) {
        return;
      }
      const { from, to } = rangeAt(state.doc);
      this.pendingReveal.set(tabId, { from, to });
      this.applySpec(tabId, { selection: EditorSelection.range(from, to), userEvent: 'select' });
      return;
    }
    const { from, to } = rangeAt(view.state.doc);
    this.pendingReveal.delete(tabId);
    view.dispatch({
      selection: EditorSelection.range(from, to),
      effects: EditorView.scrollIntoView(from, { y: 'center' }),
      userEvent: 'select',
    });
    view.focus();
  }

  getBookmarks(tabId: string): number[] {
    const state = this.viewForTab(tabId)?.state ?? this.states.get(tabId);
    if (!state) {
      return [];
    }
    return [...(state.field(bookmarkField, false) ?? [])];
  }

  setBookmarks(tabId: string, lines: number[]): void {
    this.applySpec(tabId, { effects: setBookmarksEffect.of(lines) });
  }

  /** Alterna el marcador en la línea del cursor y devuelve la lista actual. */
  toggleBookmark(tabId: string): number[] {
    const state = this.viewForTab(tabId)?.state ?? this.states.get(tabId);
    if (!state) {
      return [];
    }
    const line = state.doc.lineAt(state.selection.main.head).number;
    this.applySpec(tabId, { effects: toggleBookmarkEffect.of(line) });
    return this.getBookmarks(tabId);
  }

  /** Salta al marcador siguiente o anterior; devuelve la línea o null si no hay. */
  jumpBookmark(tabId: string, direction: 1 | -1): number | null {
    const state = this.viewForTab(tabId)?.state ?? this.states.get(tabId);
    if (!state) {
      return null;
    }
    const lines = [...(state.field(bookmarkField, false) ?? [])]
      .filter((line) => line >= 1 && line <= state.doc.lines)
      .sort((a, b) => a - b);
    if (lines.length === 0) {
      return null;
    }
    const current = state.doc.lineAt(state.selection.main.head).number;
    let target: number;
    if (direction > 0) {
      target = lines.find((line) => line > current) ?? lines[0];
    } else {
      target = [...lines].reverse().find((line) => line < current) ?? lines[lines.length - 1];
    }
    this.gotoLine(tabId, target);
    return target;
  }

  setOptions(next: EditorOptions): void {
    this.options = next;
    const shared = [
      this.wrapCompartment.reconfigure(next.wordWrap ? EditorView.lineWrapping : []),
      this.whitespaceCompartment.reconfigure(next.showWhitespace ? highlightWhitespace() : []),
      this.indentCompartment.reconfigure(next.indentGuides ? indentGuidePlugin : []),
      this.fontCompartment.reconfigure(fontTheme(next)),
      this.minimapCompartment.reconfigure(next.minimap ? [minimapExtension, minimapSpacing] : []),
      this.closeBracketsCompartment.reconfigure(next.autoClosePairs ? closeBrackets() : []),
    ];
    for (const [tabId, state] of [...this.states]) {
      const languageId = this.tabLanguage.get(tabId) ?? 'text';
      this.states.set(
        tabId,
        state.update({
          effects: [
            ...shared,
            this.tabCompartment.reconfigure(this.tabExtension(tabId)),
            this.spellCompartment.reconfigure(this.spellExtension(languageId)),
          ],
        }).state,
      );
    }
    for (const view of this.views) {
      const tabId = this.tabOfView.get(view);
      if (!tabId) {
        continue;
      }
      const state = this.states.get(tabId);
      if (state) {
        view.setState(state);
      }
    }
  }

  setReadOnly(tabId: string, readOnly: boolean): void {
    const state = this.states.get(tabId);
    if (!state) {
      return;
    }
    const updated = state.update({
      effects: this.readOnlyCompartment.reconfigure(readOnlyExtension(readOnly)),
    }).state;
    this.states.set(tabId, updated);
    for (const view of this.views) {
      if (this.tabOfView.get(view) === tabId) {
        view.setState(updated);
      }
    }
  }

  attachPane(container: HTMLElement, tabId: string): PaneHandle {
    if (!this.states.has(tabId)) {
      this.ensureState(tabId, '', false, null, 'text');
    }
    const view = new EditorView({
      state: this.states.get(tabId) as EditorState,
      parent: container,
    });
    this.views.add(view);
    this.tabOfView.set(view, tabId);
    return {
      view,
      setTab: (nextTabId: string) => {
        const state = this.states.get(nextTabId);
        if (!state) {
          return;
        }
        this.tabOfView.set(view, nextTabId);
        view.setState(state);
        const pending = this.pendingReveal.get(nextTabId);
        if (pending) {
          this.pendingReveal.delete(nextTabId);
          const length = view.state.doc.length;
          const from = Math.max(0, Math.min(pending.from, length));
          const to = Math.max(from, Math.min(pending.to, length));
          view.dispatch({
            selection: EditorSelection.range(from, to),
            effects: EditorView.scrollIntoView(from, { y: 'center' }),
            userEvent: 'select',
          });
          view.focus();
        }
      },
      dispose: () => {
        this.views.delete(view);
        this.tabOfView.delete(view);
        view.destroy();
      },
    };
  }

  private viewForTab(tabId: string): EditorView | null {
    for (const view of this.views) {
      if (this.tabOfView.get(view) === tabId) {
        return view;
      }
    }
    return null;
  }

  focus(tabId: string): void {
    this.viewForTab(tabId)?.focus();
  }

  openSearch(tabId: string): void {
    const view = this.viewForTab(tabId);
    if (!view) {
      return;
    }
    view.focus();
    openSearchPanel(view);
  }

  gotoLine(tabId: string, lineNumber: number): void {
    const view = this.viewForTab(tabId);
    if (!view) {
      return;
    }
    const doc = view.state.doc;
    const number = Math.min(Math.max(1, Math.floor(lineNumber)), doc.lines);
    const pos = doc.line(number).from;
    view.dispatch({
      selection: EditorSelection.cursor(pos),
      effects: EditorView.scrollIntoView(pos, { y: 'center' }),
      userEvent: 'select',
    });
    view.focus();
  }

  toggleOverwrite(tabId: string): void {
    const view = this.viewForTab(tabId);
    if (view) {
      toggleOverwriteCommand(view);
    }
  }

  private handleUpdate(update: ViewUpdate): void {
    const view = update.view;
    const tabId = this.tabOfView.get(view);
    if (!tabId || !this.states.has(tabId)) {
      return;
    }
    const overwrite = update.state.field(overwriteField, false) ?? false;
    const synced = update.transactions.some((transaction) => transaction.annotation(syncAnnotation));
    if (update.docChanged && !synced && this.recordingMacro) {
      update.changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => {
        const insert = inserted.toString();
        if (fromA !== toA || insert) {
          this.recordedSteps.push({ from: fromA, to: toA, insert });
          if (this.recordedSteps.length > 5000) {
            this.recordedSteps.shift();
          }
        }
      });
    }
    if (update.docChanged) {
      this.states.set(tabId, update.state);
      if (!synced) {
        for (const other of this.views) {
          if (other === view || this.tabOfView.get(other) !== tabId) {
            continue;
          }
          other.dispatch({
            changes: update.changes,
            annotations: [syncAnnotation.of(true), Transaction.addToHistory.of(false)],
          });
        }
        // La selección de la vista que edita es la que se conserva al cambiar de pestaña.
        this.states.set(tabId, update.state);
        const doc = update.state.doc;
        this.callbacks.onDocChanged(tabId, { length: doc.length, lines: doc.lines }, overwrite);
      }
    }
    const overwriteChanged = (update.startState.field(overwriteField, false) ?? false) !== overwrite;
    if (!synced && (update.docChanged || update.selectionSet || overwriteChanged)) {
      const state = update.state;
      const head = state.selection.main.head;
      const line = state.doc.lineAt(head);
      let selected = 0;
      for (const range of state.selection.ranges) {
        selected += range.to - range.from;
      }
      this.callbacks.onCursor(
        tabId,
        { line: line.number, column: head - line.from + 1 },
        selected,
        overwrite,
      );
    }
  }
}
