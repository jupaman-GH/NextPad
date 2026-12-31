import { t, setLanguage } from './lib/i18n';
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import {
  documentTitle,
  encodingLabel,
  fileNameFromPath,
  samePath,
  suggestedSaveName,
  UNTITLED_TITLE,
} from './lib/document';
import { allLanguagesList, detectLanguageId, getLanguage, hasLanguage } from './languages/registry';
import {
  clampFontSize,
  dirtyTabCount,
  closeTargetIds,
  eolPatch,
  parseLineNumber,
  pinnedFirst,
  zoomFontSize,
} from './lib/editorUtils';
import { filterCommands, type CommandItem } from './lib/commands';
import { pathSegments } from './lib/breadcrumb';
import {
  compileSearch,
  computeReplaceEdit,
  computeReplaceEdits,
  findMatches,
  parseExtensions,
  searchOpenTabs,
  stepMatch,
} from './lib/search';
import { outlineFor, type OutlineItem } from './lib/outline';
import { VALIDATED_LANGUAGES, type Problem } from './lib/validation';
import {
  applyEditorConfig,
  eolFromEditorConfig,
  resolveIndent,
  type EditorConfigProps,
} from './lib/editorconfig';
import {
  FORMATTERS,
  formatText,
  formattersForLanguage,
  type FormatterDeps,
} from './lib/formatters';
import { macroName, parseMacros, type Macro } from './lib/macro';
import { renderMarkdown } from './lib/markdown';
import { sanitizeSnippets, snippetAtCursor, type Snippet } from './lib/snippets';
import { htmlToMarkdown } from './lib/paste';
import {
  detectLanguageOfText,
  detectSections,
  distinctLanguages,
  groupSectionsByLanguage,
  withinDetectionLimit,
  type DetectedSection,
} from './lib/detection';
import { quickToggleTheme } from './lib/themeQuick';
import { computeLineChanges, gitSummary, type GitStatus } from './lib/git';
import { buildSettingsExport, parseSettingsExport } from './lib/settingsExport';
import { importNotepadpp } from './lib/notepadpp';
import { resolveShortcut } from './lib/shortcuts';
import {
  addRecent,
  appInfo,
  applyWindowMaterial,
  checkUpdate,
  clearRecovery,
  clearRecent,
  detectFormatter,
  editorConfigFor,
  fileMetadata,
  gitHeadText,
  gitStatus,
  initialFiles,
  installUpdate,
  listRecovery,
  loadMacros,
  loadRecent,
  loadSession,
  loadSettings,
  loadThemes,
  runFormatter,
  saveMacros,
  saveTheme,
  deleteTheme,
  pickOpenFile,
  pickFolder,
  pickSaveFile,
  readTextFile,
  removeRecent,
  replaceFolder,
  saveSession,
  saveSettings,
  searchFolder,
  workspaceFiles,
  workspaceTree,
  writeRecovery,
  writeTextFile,
  type AppInfo,
  type Cursor,
  type Encoding,
  type Eol,
  type FolderNode,
  type RecoveryDoc,
  type SearchHit,
  type SearchOptions,
  type Session,
  type Settings,
  type TextDocument,
  type UpdateInfo,
} from './lib/ipc';
import { EditorManager, editorOptionsFromSettings, type EditorCallbacks } from './editor/CodeEditor';
import { EditorPane } from './editor/EditorPane';
import { ThemeEditor } from './components/ThemeEditor';
import { Dialog } from './components/Dialog';
import { SidePanel, type SidePanelTab } from './components/SidePanel';
import { QuickOpen, fileQuickItems, type QuickItem } from './components/QuickOpen';
import { FindReplaceBar, type FindPatch } from './components/FindReplaceBar';
import { DiffView } from './components/DiffView';
import { MacrosDialog } from './components/MacrosDialog';
import { MenuBar, type MenuDef, type MenuEntry } from './components/MenuBar';
import { QuickToolbar } from './components/QuickToolbar';
import {
  BUILTIN_THEMES,
  applyThemeToDocument,
  languagePalette,
  paletteStyle,
  resolveTheme,
  validateTheme,
  type Theme,
} from './themes/theme';

interface TabIndent {
  size: number;
  style: 'space' | 'tab';
  source: 'editorconfig' | 'detected';
}

interface Tab {
  id: string;
  path: string;
  languageId: string;
  encoding: Encoding;
  eol: Eol;
  bom: boolean;
  dirty: boolean;
  cursor: Cursor;
  readonly: boolean;
  mixedEol: boolean;
  length: number;
  lines: number;
  selected: number;
  overwrite: boolean;
  pinned: boolean;
  indent: TabIndent | null;
}

interface QuickState {
  mode: 'files' | 'commands' | 'snippets';
  initial?: string;
}

interface TabMenuState {
  x: number;
  y: number;
  tabId: string;
}

interface ConfirmState {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
}

interface LangPickState {
  title: string;
  message: string;
  initial: string;
  onApply: (languageId: string) => void | Promise<void>;
}

interface EditorMenuState {
  x: number;
  y: number;
  tabId: string;
}

interface PastePromptState {
  tabId: string;
  from: number;
  to: number;
  languageId: string;
}

interface ChoiceState {
  title: string;
  message: string;
  options: Array<{ id: string; label: string }>;
}

function baseName(path: string): string {
  const parts = path.split(/[\\/]/);
  const name = parts[parts.length - 1] ?? '';
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name || 'documento';
}

function dirName(path: string): string {
  const index = Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/'));
  return index < 0 ? '' : path.slice(0, index);
}

interface FindState {
  mode: 'quick' | 'replace';
  query: string;
  replacement: string;
  caseSensitive: boolean;
  regex: boolean;
  wholeWord: boolean;
  selectionOnly: boolean;
  wrap: boolean;
  backwards: boolean;
  selection: { from: number; to: number } | null;
}

const FIND_DEFAULTS = {
  query: '',
  replacement: '',
  caseSensitive: false,
  regex: false,
  wholeWord: false,
  selectionOnly: false,
  wrap: true,
  backwards: false,
};

interface DiffState {
  leftTitle: string;
  rightTitle: string;
  leftText: string;
  rightText: string;
}

const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  themeId: 'system',
  editorFont: 'Cascadia Mono',
  editorFontSize: 14,
  wordWrap: false,
  showStatusBar: true,
  showWhitespace: false,
  indentGuides: true,
  tabSize: 4,
  restoreSession: true,
  maxRecent: 10,
  sidebarWidth: 280,
  showSidebar: true,
  sidePanelOpen: true,
  language: 'es',
  workspace: '',
  minimap: false,
  breadcrumb: true,
  autoClosePairs: true,
  formatOnSave: false,
  formatOnOpen: false,
  autoDetectLanguage: true,
  autoDetectMaxKb: 256,
  autosave: false,
  autosaveDelayMs: 30000,
  editorConfig: true,
  spellcheck: false,
  formatterPaths: {},
  snippets: [],
};

/** Los documentos enormes no se copian al respaldo automático para no frenar la escritura. */
const MAX_RECOVERY_CHARS = 2_000_000;

let idCounter = 0;
function newId(): string {
  idCounter += 1;
  return `${Date.now().toString(36)}-${idCounter}`;
}

function untitledTab(): Tab {
  return {
    id: newId(),
    path: '',
    languageId: 'text',
    encoding: 'utf-8',
    eol: '\n',
    bom: false,
    dirty: false,
    cursor: { line: 1, column: 1 },
    readonly: false,
    mixedEol: false,
    length: 0,
    lines: 1,
    selected: 0,
    overwrite: false,
    pinned: false,
    indent: null,
  };
}

function tabFromDocument(id: string, document: TextDocument, readonly: boolean): Tab {
  return {
    id,
    path: document.path,
    languageId: detectLanguageId(document.path, document.text),
    encoding: document.encoding,
    eol: document.eol,
    bom: document.bom,
    dirty: false,
    cursor: { line: 1, column: 1 },
    readonly,
    mixedEol: document.mixedEol,
    length: document.text.length,
    lines: 1,
    selected: 0,
    overwrite: false,
    pinned: false,
    indent: null,
  };
}

function tabFromRecovery(doc: RecoveryDoc): Tab {
  return {
    id: doc.id,
    path: doc.originalPath ?? '',
    languageId: detectLanguageId(doc.originalPath ?? null, doc.text),
    encoding: doc.encoding,
    eol: doc.eol,
    bom: doc.bom,
    dirty: true,
    cursor: doc.cursor && doc.cursor.line > 0 ? doc.cursor : { line: 1, column: 1 },
    readonly: false,
    mixedEol: false,
    length: doc.text.length,
    lines: 1,
    selected: 0,
    overwrite: false,
    pinned: false,
    indent: null,
  };
}

function errorText(error: unknown): string {
  if (typeof error === 'string') {
    return error;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return t("Ocurrió un error inesperado.");
}

function formatterDeps(settings: Settings): FormatterDeps {
  return {
    detect: (executable) => detectFormatter(executable),
    run: (input) => runFormatter(input),
    manualPath: (id) => settings.formatterPaths[id] ?? '',
  };
}

interface PreparedOpen {
  text: string;
  eol: Eol;
  dirty: boolean;
  indent: TabIndent | null;
  note: string | null;
  sections: DetectedSection[];
}

/** Aplica EditorConfig y el formateo al abrir según los ajustes. */
async function prepareOpenedText(
  path: string,
  text: string,
  eol: Eol,
  settings: Settings,
): Promise<PreparedOpen> {
  let nextText = text;
  let nextEol = eol;
  let dirty = false;
  let indent: TabIndent | null = null;
  let note: string | null = null;
  let sections: DetectedSection[] = [];
  if (settings.editorConfig) {
    let props: EditorConfigProps = {};
    if (path) {
      try {
        props = await editorConfigFor(path);
      } catch {
        props = {};
      }
    }
    const applied = applyEditorConfig(nextText, props);
    if (applied.changed) {
      nextText = applied.text;
      dirty = true;
    }
    const configEol = eolFromEditorConfig(props);
    if (configEol && configEol !== nextEol) {
      nextEol = configEol;
      dirty = true;
    }
    const resolved = resolveIndent(props, nextText, settings.tabSize);
    indent = { size: resolved.size, style: resolved.style, source: resolved.source };
  }
  const languageId = detectLanguageId(path || null, nextText);
  if (settings.formatOnOpen && formattersForLanguage(languageId).length > 0) {
    const outcome = await formatText(
      languageId,
      getLanguage(languageId).name,
      path || 'documento.txt',
      nextText,
      formatterDeps(settings),
    );
    if (outcome.ok) {
      if (!outcome.unchanged) {
        nextText = outcome.text;
        dirty = true;
        note = t("Formateado con {0}", [outcome.tool]);
      }
    } else {
      note = t("Sin formatear al abrir: {0}", [outcome.reason]);
    }
  }
  if (settings.autoDetectLanguage && languageId === 'text' && nextText.trim()) {
    if (!withinDetectionLimit(nextText, settings.autoDetectMaxKb)) {
      note = t("Archivo demasiado grande para reconocer lenguajes (límite: {0} KB).", [settings.autoDetectMaxKb]);
    } else {
      const detected = detectSections(nextText);
      if (detected.length > 0) {
        const names = distinctLanguages(detected).map((id) => getLanguage(id).name);
        note = t("Lenguajes reconocidos: {0}", [names.join(', ')]);
        if (settings.formatOnOpen) {
          let rebuilt = '';
          let cursor = 0;
          let formatted = false;
          for (const section of detected) {
            const slice = nextText.slice(section.from, section.to);
            rebuilt += nextText.slice(cursor, section.from);
            const language = getLanguage(section.languageId);
            const outcome = await formatText(
              section.languageId,
              language.name,
              path || `documento.${language.extensions[0] ?? 'txt'}`,
              slice,
              formatterDeps(settings),
            );
            if (outcome.ok && !outcome.unchanged) {
              rebuilt += outcome.text;
              formatted = true;
            } else {
              rebuilt += slice;
            }
            cursor = section.to;
          }
          rebuilt += nextText.slice(cursor);
          if (formatted) {
            nextText = rebuilt;
            dirty = true;
          }
        }
        sections = detectSections(nextText);
      }
    }
  }
  return { text: nextText, eol: nextEol, dirty, indent, note, sections };
}

function applyPreparedTab(tab: Tab, prepared: PreparedOpen): void {
  tab.eol = prepared.eol;
  tab.dirty = prepared.dirty;
  tab.indent = prepared.indent;
}

export default function App() {
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [activeId, setActiveId] = useState('');
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [recent, setRecent] = useState<string[]>([]);
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [split, setSplit] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showThemes, setShowThemes] = useState(false);
  const [customThemes, setCustomThemes] = useState<Theme[]>([]);
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia('(prefers-color-scheme: dark)').matches,
  );
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [isMaximized, setIsMaximized] = useState(false);
  const [gotoOpen, setGotoOpen] = useState(false);
  const [gotoValue, setGotoValue] = useState('1');
  const [tabMenu, setTabMenu] = useState<TabMenuState | null>(null);
  const [dragging, setDragging] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [langPick, setLangPick] = useState<LangPickState | null>(null);
  const [langPickValue, setLangPickValue] = useState('javascript');
  const [editorMenu, setEditorMenu] = useState<EditorMenuState | null>(null);
  const [pastePrompt, setPastePrompt] = useState<PastePromptState | null>(null);
  const [pasteChoose, setPasteChoose] = useState('text');
  const [choice, setChoice] = useState<ChoiceState | null>(null);
  const [showAbout, setShowAbout] = useState(false);
  const [settingsSection, setSettingsSection] = useState('apariencia');
  const [sidebarTab, setSidebarTab] = useState<SidePanelTab>('explorer');
  const sideOpen = settings.sidePanelOpen;
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateInstalling, setUpdateInstalling] = useState(false);
  const [updatePercent, setUpdatePercent] = useState<number | null>(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const [tree, setTree] = useState<FolderNode[]>([]);
  const [treeLoading, setTreeLoading] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [searchCase, setSearchCase] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchHits, setSearchHits] = useState<SearchHit[] | null>(null);
  const [outline, setOutline] = useState<OutlineItem[]>([]);
  const [diagnostics, setDiagnostics] = useState<Record<string, Problem[]>>({});
  const [quick, setQuick] = useState<QuickState | null>(null);
  const [find, setFind] = useState<FindState | null>(null);
  const [findIndex, setFindIndex] = useState(0);
  const [searchVersion, setSearchVersion] = useState(0);
  const [columnMode, setColumnMode] = useState(false);
  const [bookmarks, setBookmarks] = useState<Record<string, number[]>>({});
  const [diff, setDiff] = useState<DiffState | null>(null);
  const [tabPick, setTabPick] = useState(false);
  const [searchScope, setSearchScope] = useState<'folder' | 'tabs'>('folder');
  const [searchRegex, setSearchRegex] = useState(false);
  const [searchWholeWord, setSearchWholeWord] = useState(false);
  const [searchExtensions, setSearchExtensions] = useState('');
  const [macros, setMacros] = useState<Macro[]>([]);
  const [showMacros, setShowMacros] = useState(false);
  const [recordingMacro, setRecordingMacro] = useState(false);
  const [fileIndex, setFileIndex] = useState<{ root: string; files: string[] } | null>(null);
  const [gitInfo, setGitInfo] = useState<GitStatus | null>(null);
  const [docRevision, setDocRevision] = useState(0);
  const quickDirRef = useRef('');
  const outlineTimer = useRef(0);
  const refreshOutlineRef = useRef<() => void>(() => undefined);

  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const recentRef = useRef(recent);
  recentRef.current = recent;
  const splitRef = useRef(split);
  splitRef.current = split;
  const findRef = useRef<FindState | null>(null);
  findRef.current = find;
  const columnModeRef = useRef(false);
  const macrosRef = useRef<Macro[]>([]);
  macrosRef.current = macros;
  const saveOneRef = useRef<
    (tabId: string, saveAs: boolean, options?: { silent?: boolean }) => Promise<boolean>
  >(async () => false);

  const callbacksRef = useRef<EditorCallbacks>({
    onDocChanged: () => undefined,
    onCursor: () => undefined,
  });
  const managerRef = useRef<EditorManager | null>(null);
  if (!managerRef.current) {
    managerRef.current = new EditorManager(editorOptionsFromSettings(DEFAULT_SETTINGS), {
      onDocChanged: (tabId, stats, overwrite) => callbacksRef.current.onDocChanged(tabId, stats, overwrite),
      onCursor: (tabId, cursor, selected, overwrite) =>
        callbacksRef.current.onCursor(tabId, cursor, selected, overwrite),
      onDiagnostics: (tabId, problems) => callbacksRef.current.onDiagnostics?.(tabId, problems),
      onContextMenu: (tabId, x, y) => callbacksRef.current.onContextMenu?.(tabId, x, y),
      onPaste: (tabId, text, from, to) => callbacksRef.current.onPaste?.(tabId, text, from, to) ?? false,
    });
  }
  const manager = managerRef.current;

  callbacksRef.current.onDiagnostics = (tabId, problems) => {
    setDiagnostics((current) => {
      const previous = current[tabId];
      if (
        previous &&
        previous.length === problems.length &&
        (problems.length === 0 ||
          (previous[0].from === problems[0].from && previous[0].message === problems[0].message))
      ) {
        return current;
      }
      return { ...current, [tabId]: problems };
    });
  };

  callbacksRef.current.onContextMenu = (tabId, x, y) => {
    setEditorMenu({ x, y, tabId });
  };

  callbacksRef.current.onPaste = (tabId, text, from) => {
    const tab = tabsRef.current.find((item) => item.id === tabId);
    if (!tab || tab.readonly) {
      return false;
    }
    const settingsNow = settingsRef.current;
    manager.insertAtSelection(tabId, text);
    const inserted = text.replace(/\r\n?/g, '\n');
    if (
      settingsNow.autoDetectLanguage &&
      withinDetectionLimit(inserted, settingsNow.autoDetectMaxKb)
    ) {
      const languageId = detectLanguageOfText(inserted);
      if (languageId !== 'text') {
        setPasteChoose(languageId);
        setPastePrompt({ tabId, from, to: from + inserted.length, languageId });
      }
    }
    return true;
  };

  callbacksRef.current.onDocChanged = (tabId, stats, overwrite) => {
    if (tabId === activeIdRef.current) {
      window.clearTimeout(outlineTimer.current);
      outlineTimer.current = window.setTimeout(() => refreshOutlineRef.current(), 250);
    }
    setTabs((current) => {
      let changed = false;
      const next = current.map((tab) => {
        if (tab.id !== tabId) {
          return tab;
        }
        if (
          tab.dirty &&
          tab.length === stats.length &&
          tab.lines === stats.lines &&
          tab.overwrite === overwrite
        ) {
          return tab;
        }
        changed = true;
        return { ...tab, dirty: true, length: stats.length, lines: stats.lines, overwrite };
      });
      return changed ? next : current;
    });
    setMessage((current) => (current ? null : current));
    setDocRevision((value) => value + 1);
    if (findRef.current) {
      setSearchVersion((value) => value + 1);
    }
  };

  callbacksRef.current.onCursor = (tabId, cursor, selected, overwrite) => {
    setTabs((current) => {
      let changed = false;
      const next = current.map((tab) => {
        if (tab.id !== tabId) {
          return tab;
        }
        if (
          tab.cursor.line === cursor.line &&
          tab.cursor.column === cursor.column &&
          tab.selected === selected &&
          tab.overwrite === overwrite
        ) {
          return tab;
        }
        changed = true;
        return { ...tab, cursor, selected, overwrite };
      });
      return changed ? next : current;
    });
  };

  const activeTab = useMemo(
    () => tabs.find((tab) => tab.id === activeId) ?? tabs[0],
    [tabs, activeId],
  );
  const fileName = fileNameFromPath(activeTab?.path || null);
  const themes = useMemo(() => [...BUILTIN_THEMES, ...customThemes], [customThemes]);
  const activeTheme = useMemo(
    () => themes.find((item) => item.id === settings.themeId) ?? BUILTIN_THEMES[0],
    [themes, settings.themeId],
  );
  const resolvedTheme = useMemo(
    () => resolveTheme(activeTheme, systemDark),
    [activeTheme, systemDark],
  );
  const activeLanguage = useMemo(() => getLanguage(activeTab?.languageId), [activeTab?.languageId]);
  const surfaceStyle = useMemo(
    () => paletteStyle(activeLanguage, resolvedTheme),
    [activeLanguage, resolvedTheme],
  );

  useEffect(() => {
    manager.setPaletteResolver((languageId) => languagePalette(getLanguage(languageId), resolvedTheme));
  }, [manager, resolvedTheme]);

  const reportError = useCallback((error: unknown) => {
    setMessage(errorText(error));
  }, []);

  const updateTab = useCallback((id: string, updater: (tab: Tab) => Tab) => {
    setTabs((current) => current.map((tab) => (tab.id === id ? updater(tab) : tab)));
  }, []);

  const createUntitledTab = useCallback((): Tab => {
    const tab = untitledTab();
    manager.ensureState(tab.id, '', false, null, 'text');
    return tab;
  }, [manager]);

  // -------------------------------------------------------------------------
  // Persistencia: ajustes, sesión y recuperación
  // -------------------------------------------------------------------------

  const persist = useCallback(async () => {
    try {
      const currentSettings = settingsRef.current;
      await saveSettings(currentSettings);
      const currentTabs = tabsRef.current;
      const savedTabs = currentTabs.filter((tab) => tab.path);
      const activeIndex = savedTabs.findIndex((tab) => tab.id === activeIdRef.current);
      if (currentSettings.restoreSession) {
        const session: Session = {
          tabs: savedTabs.map((tab) => ({
            path: tab.path,
            cursor: tab.cursor,
            pinned: tab.pinned,
            bookmarks: manager.getBookmarks(tab.id),
          })),
          active: activeIndex < 0 ? 0 : activeIndex,
          split: splitRef.current ? { direction: 'vertical', secondaryTab: null } : null,
        };
        await saveSession(session);
      }
      const dirtyTabs = currentTabs.filter(
        (tab) => tab.dirty && manager.stats(tab.id).length <= MAX_RECOVERY_CHARS,
      );
      const previous = await listRecovery();
      const dirtyIds = new Set(dirtyTabs.map((tab) => tab.id));
      for (const tab of dirtyTabs) {
        await writeRecovery({
          id: tab.id,
          originalPath: tab.path || null,
          text: manager.getText(tab.id),
          encoding: tab.encoding,
          eol: tab.eol,
          bom: tab.bom,
          cursor: tab.cursor,
        });
      }
      for (const doc of previous) {
        if (!dirtyIds.has(doc.id)) {
          await clearRecovery(doc.id);
        }
      }
    } catch {
      // Un fallo al persistir no debe interrumpir la edición.
    }
  }, [manager]);

  useEffect(() => {
    if (!ready) {
      return;
    }
    const handle = window.setTimeout(() => {
      void persist();
    }, 400);
    return () => window.clearTimeout(handle);
  }, [ready, tabs, activeId, settings, split, persist]);

  // Aplicar opciones del editor a CodeMirror.
  useEffect(() => {
    manager.setOptions(editorOptionsFromSettings(settings));
  }, [
    manager,
    settings.editorFont,
    settings.editorFontSize,
    settings.wordWrap,
    settings.tabSize,
    settings.showWhitespace,
    settings.indentGuides,
    settings.minimap,
    settings.autoClosePairs,
    settings.spellcheck,
  ]);

  useEffect(() => {
    manager.setSnippets(sanitizeSnippets(settings.snippets));
  }, [manager, settings.snippets]);

  // Estado de Git y diferencias por línea del documento activo.
  useEffect(() => {
    const tab = activeTab;
    if (!ready || !tab?.path) {
      setGitInfo(null);
      return;
    }
    let cancelled = false;
    const handle = window.setTimeout(() => {
      void (async () => {
        const folder = tab.path.replace(/[\\/][^\\/]+$/, '') || tab.path;
        try {
          const status = await gitStatus(folder);
          if (cancelled) {
            return;
          }
          setGitInfo(status);
          const head = await gitHeadText(tab.path);
          if (cancelled) {
            return;
          }
          const text = manager.getText(tab.id);
          manager.setGitChanges(tab.id, computeLineChanges(head, text));
        } catch {
          if (!cancelled) {
            setGitInfo(null);
          }
        }
      })();
    }, 450);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [ready, activeTab?.id, activeTab?.path, activeTab?.dirty, docRevision, manager]);

  // -------------------------------------------------------------------------
  // Arranque: ajustes, archivos, sesión y recuperación
  // -------------------------------------------------------------------------

  const openPath = useCallback(
    async (path: string): Promise<Tab | null> => {
      const existing = tabsRef.current.find((tab) => tab.path && samePath(tab.path, path));
      if (existing) {
        setActiveId(existing.id);
        return existing;
      }
      const loaded = await readTextFile(path);
      const meta = await fileMetadata(path);
      const prepared = await prepareOpenedText(path, loaded.text, loaded.eol, settingsRef.current);
      const tab = tabFromDocument(
        newId(),
        { ...loaded, text: prepared.text, eol: prepared.eol },
        meta.readonly,
      );
      applyPreparedTab(tab, prepared);
      manager.ensureState(tab.id, prepared.text, tab.readonly, null, tab.languageId);
      if (prepared.sections.length > 0) {
        manager.setSections(tab.id, prepared.sections);
      }
      if (prepared.indent) {
        manager.setIndentOverride(tab.id, {
          tabSize: prepared.indent.size,
          useTabs: prepared.indent.style === 'tab',
        });
      }
      const stats = manager.stats(tab.id);
      tab.length = stats.length;
      tab.lines = stats.lines;
      if (prepared.note) {
        setMessage(prepared.note);
      }
      setTabs((current) => {
        const onlyEmpty =
          current.length === 1 &&
          !current[0].path &&
          !current[0].dirty &&
          current[0].length === 0;
        if (onlyEmpty) {
          manager.removeTab(current[0].id);
          return [tab];
        }
        return [...current, tab];
      });
      setActiveId(tab.id);
      void addRecent(path)
        .then(setRecent)
        .catch(() => undefined);
      return tab;
    },
    [manager],
  );

  const openPathsSafe = useCallback(
    async (paths: string[], after?: () => void) => {
      setBusy(true);
      setMessage(null);
      for (const path of paths) {
        try {
          await openPath(path);
        } catch (error) {
          reportError(error);
        }
      }
      after?.();
      setBusy(false);
    },
    [openPath, reportError],
  );

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    if (patch.language !== undefined) {
      setLanguage(patch.language);
    }
    setSettings((current) => ({ ...current, ...patch }));
  }, []);

  const choiceResolve = useRef<((id: string | null) => void) | null>(null);
  const askChoice = useCallback((config: ChoiceState) => {
    return new Promise<string | null>((resolve) => {
      choiceResolve.current = resolve;
      setChoice(config);
    });
  }, []);
  const answerChoice = useCallback((id: string | null) => {
    const resolve = choiceResolve.current;
    choiceResolve.current = null;
    setChoice(null);
    resolve?.(id);
  }, []);

  const openLangPick = useCallback((config: LangPickState) => {
    setLangPickValue(config.initial);
    setLangPick(config);
  }, []);

  const setSideOpen = useCallback(
    (open: boolean) => updateSettings({ sidePanelOpen: open }),
    [updateSettings],
  );

  const updateCheckedRef = useRef(false);

  const runUpdateCheck = useCallback(
    async (manual: boolean) => {
      setUpdateChecking(true);
      try {
        const result = await checkUpdate();
        if (result) {
          setUpdateInfo(result);
          setUpdateDismissed(false);
          if (manual) {
            setMessage(t("Nueva versión disponible: {0}", [result.version]));
          }
        } else if (manual) {
          setMessage(t("NextPad está actualizado."));
        }
      } catch (error) {
        if (manual) {
          reportError(error);
        }
      } finally {
        setUpdateChecking(false);
      }
    },
    [reportError],
  );

  const startUpdate = useCallback(async () => {
    if (updateInstalling) {
      return;
    }
    setUpdateInstalling(true);
    setUpdatePercent(0);
    try {
      await installUpdate();
    } catch (error) {
      setUpdateInstalling(false);
      setUpdatePercent(null);
      reportError(error);
    }
  }, [reportError, updateInstalling]);

  useEffect(() => {
    if (!ready || updateCheckedRef.current) {
      return;
    }
    updateCheckedRef.current = true;
    void runUpdateCheck(false);
  }, [ready, runUpdateCheck]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void listen<{ percent: number | null }>('update-progress', (event) => {
      setUpdatePercent(event.payload.percent ?? null);
    })
      .then((stop) => {
        unlisten = stop;
      })
      .catch(() => undefined);
    return () => {
      unlisten?.();
    };
  }, []);

  const changeLanguage = useCallback(
    (tabId: string, languageId: string) => {
      if (!hasLanguage(languageId)) {
        return;
      }
      updateTab(tabId, (tab) => ({ ...tab, languageId }));
      manager.setLanguage(tabId, languageId);
      manager.setSections(tabId, []);
      setMessage(t("Lenguaje: {0}", [getLanguage(languageId).name]));
    },
    [manager, updateTab],
  );

  const loadTree = useCallback(
    async (root: string) => {
      if (!root) {
        setTree([]);
        setFileIndex(null);
        return;
      }
      setTreeLoading(true);
      try {
        const nodes = await workspaceTree(root);
        setTree(nodes);
        setFileIndex(null);
      } catch (error) {
        setTree([]);
        reportError(error);
      } finally {
        setTreeLoading(false);
      }
    },
    [reportError],
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      let loadedSettings = DEFAULT_SETTINGS;
      try {
        const [loadedInfo, loaded] = await Promise.all([
          appInfo(),
          loadSettings(),
          loadRecent().then(setRecent),
        ]);
        if (cancelled) {
          return;
        }
        setInfo(loadedInfo);
        loadedSettings = loaded;
        setLanguage(loaded.language);
        setSettings(loaded);
        manager.setOptions(editorOptionsFromSettings(loaded));
        if (loaded.workspace) {
          void loadTree(loaded.workspace);
        }
        try {
          const stored = await loadThemes();
          if (!cancelled) {
            setCustomThemes(stored.map(validateTheme).filter((item): item is Theme => item !== null));
          }
        } catch {
          // Sin temas personalizados se usan los integrados.
        }
        try {
          const storedMacros = await loadMacros();
          if (!cancelled) {
            setMacros(parseMacros(storedMacros));
          }
        } catch {
          // Sin macros guardadas se empieza con la lista vacía.
        }
      } catch (error) {
        reportError(error);
      }

      let startupTabs: Tab[] = [];
      let startActiveId = '';
      const startupNotes: string[] = [];
      const usingRecovery = new Set<string>();

      try {
        const [files, session, recovered] = await Promise.all([
          initialFiles(),
          loadedSettings.restoreSession ? loadSession() : Promise.resolve(null),
          listRecovery(),
        ]);
        if (cancelled) {
          return;
        }

        for (const doc of recovered) {
          if (files.length > 0 && !doc.originalPath && !doc.text.trim()) {
            continue;
          }
          if (doc.originalPath) {
            usingRecovery.add(doc.originalPath.toLowerCase());
          }
          const tab = tabFromRecovery(doc);
          manager.ensureState(tab.id, doc.text, false, tab.cursor, tab.languageId);
          const stats = manager.stats(tab.id);
          tab.length = stats.length;
          tab.lines = stats.lines;
          startupTabs.push(tab);
        }

        if (files.length > 0) {
          let activeFileTabId = '';
          for (const path of files) {
            if (usingRecovery.has(path.toLowerCase())) {
              continue;
            }
            if (startupTabs.some((tab) => tab.path && samePath(tab.path, path))) {
              continue;
            }
            try {
              const loaded = await readTextFile(path);
              const meta = await fileMetadata(path);
              const prepared = await prepareOpenedText(
                path,
                loaded.text,
                loaded.eol,
                loadedSettings,
              );
              const tab = tabFromDocument(
                newId(),
                { ...loaded, text: prepared.text, eol: prepared.eol },
                meta.readonly,
              );
              applyPreparedTab(tab, prepared);
              manager.ensureState(tab.id, prepared.text, tab.readonly, null, tab.languageId);
              if (prepared.sections.length > 0) {
                manager.setSections(tab.id, prepared.sections);
              }
              if (prepared.indent) {
                manager.setIndentOverride(tab.id, {
                  tabSize: prepared.indent.size,
                  useTabs: prepared.indent.style === 'tab',
                });
              }
              const stats = manager.stats(tab.id);
              tab.length = stats.length;
              tab.lines = stats.lines;
              startupTabs.push(tab);
              activeFileTabId = tab.id;
              if (prepared.note) {
                startupNotes.push(prepared.note);
              }
            } catch (error) {
              reportError(error);
            }
          }
          if (activeFileTabId) {
            startActiveId = activeFileTabId;
          }
        } else if (session && session.tabs.length > 0) {
          const missing: string[] = [];
          let activePath: string | null = null;
          for (const saved of session.tabs) {
            if (usingRecovery.has(saved.path.toLowerCase())) {
              continue;
            }
            try {
              const loaded = await readTextFile(saved.path);
              const meta = await fileMetadata(saved.path);
              const prepared = await prepareOpenedText(
                saved.path,
                loaded.text,
                loaded.eol,
                loadedSettings,
              );
              const tab = tabFromDocument(
                newId(),
                { ...loaded, text: prepared.text, eol: prepared.eol },
                meta.readonly,
              );
              applyPreparedTab(tab, prepared);
              tab.cursor = saved.cursor && saved.cursor.line > 0 ? saved.cursor : { line: 1, column: 1 };
              tab.pinned = Boolean(saved.pinned);
              manager.ensureState(tab.id, prepared.text, tab.readonly, tab.cursor, tab.languageId);
              if (prepared.sections.length > 0) {
                manager.setSections(tab.id, prepared.sections);
              }
              if (prepared.indent) {
                manager.setIndentOverride(tab.id, {
                  tabSize: prepared.indent.size,
                  useTabs: prepared.indent.style === 'tab',
                });
              }
              if (saved.bookmarks && saved.bookmarks.length > 0) {
                manager.setBookmarks(tab.id, saved.bookmarks);
              }
              const stats = manager.stats(tab.id);
              tab.length = stats.length;
              tab.lines = stats.lines;
              startupTabs.push(tab);
              if (prepared.note) {
                startupNotes.push(prepared.note);
              }
            } catch {
              missing.push(saved.path);
            }
          }
          if (session.tabs[session.active]) {
            activePath = session.tabs[session.active].path;
          }
          if (activePath) {
            const match = startupTabs.find((tab) => tab.path && samePath(tab.path, activePath));
            if (match) {
              startActiveId = match.id;
            }
          }
          if (missing.length > 0) {
            setMessage(t("No se pudieron restaurar {0} archivo(s) de la sesión.", [missing.length]));
          }
          if (session.split) {
            setSplit(true);
          }
        }

        if (startupTabs.length === 0) {
          startupTabs = [createUntitledTab()];
        }
        if (!startActiveId) {
          startActiveId = startupTabs[0].id;
        }

        if (cancelled) {
          return;
        }
        setTabs(startupTabs);
        setActiveId(startActiveId);
        if (startupNotes.length > 0) {
          setMessage(startupNotes.join(' · '));
        }
        setReady(true);
      } catch (error) {
        reportError(error);
        if (!cancelled) {
          const fallback = createUntitledTab();
          setTabs([fallback]);
          setActiveId(fallback.id);
          setReady(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [createUntitledTab, loadTree, manager, reportError]);

  // -------------------------------------------------------------------------
  // Fase 5: panel lateral, apertura rápida, paleta y esquema
  // -------------------------------------------------------------------------

  const refreshOutline = useCallback(() => {
    const tab = tabsRef.current.find((item) => item.id === activeIdRef.current);
    if (!tab) {
      setOutline([]);
      return;
    }
    setOutline(outlineFor(manager.getLanguage(tab.id), manager.getText(tab.id)));
  }, [manager]);

  useEffect(() => {
    refreshOutlineRef.current = refreshOutline;
  }, [refreshOutline]);

  useEffect(() => {
    if (ready) {
      refreshOutline();
    }
  }, [ready, activeId, activeTab?.languageId, refreshOutline]);

  useEffect(() => {
    return () => window.clearTimeout(outlineTimer.current);
  }, []);

  const pickWorkspace = useCallback(async () => {
    try {
      const folder = await pickFolder();
      if (!folder) {
        return;
      }
      setExpanded(new Set());
      setSearchHits(null);
      updateSettings({ workspace: folder, showSidebar: true });
      setSidebarTab('explorer');
      setSideOpen(true);
      await loadTree(folder);
    } catch (error) {
      reportError(error);
    }
  }, [loadTree, reportError, updateSettings]);

  const toggleExpanded = useCallback((path: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  }, []);

  const searchOptionsNow = useCallback((): { options: SearchOptions; extensions: string[] } => {
    const extensions = parseExtensions(searchExtensions);
    return {
      options: { caseSensitive: searchCase, regex: searchRegex, wholeWord: searchWholeWord, extensions },
      extensions,
    };
  }, [searchCase, searchRegex, searchWholeWord, searchExtensions]);

  const runFolderSearch = useCallback(async () => {
    const root = settingsRef.current.workspace;
    const query = searchQuery.trim();
    if (searchScope === 'folder' && !root) {
      setMessage(t("Abre una carpeta en el Explorador para buscar en ella."));
      return;
    }
    if (!query) {
      return;
    }
    const { options, extensions } = searchOptionsNow();
    const compiled = compileSearch(query, options);
    if (compiled.error) {
      setMessage(t("Expresión regular inválida: {0}", [compiled.error]));
      setSearchHits([]);
      return;
    }
    setSearching(true);
    try {
      if (searchScope === 'tabs') {
        const tabsData = tabsRef.current.map((tab) => ({
          id: tab.id,
          path: tab.path,
          title: fileNameFromPath(tab.path || null),
          text: manager.getText(tab.id),
        }));
        setSearchHits(searchOpenTabs(tabsData, query, options, extensions));
      } else {
        const hits = await searchFolder(root, query, options);
        setSearchHits(hits);
      }
    } catch (error) {
      reportError(error);
      setSearchHits([]);
    } finally {
      setSearching(false);
    }
  }, [manager, reportError, searchOptionsNow, searchQuery, searchScope]);

  const openSearchHit = useCallback(
    (hit: SearchHit) => {
      const openTabId = hit.tabId ?? tabsRef.current.find((tab) => tab.path && samePath(tab.path, hit.path))?.id;
      if (openTabId) {
        setActiveId(openTabId);
        // Espera a que el editor muestre esa pestaña antes de mover el cursor.
        window.setTimeout(() => {
          manager.gotoLineColumn(openTabId, hit.line, hit.column, hit.length ?? 0);
        }, 0);
        return;
      }
      void (async () => {
        try {
          const tab = await openPath(hit.path);
          if (tab) {
            window.setTimeout(() => {
              manager.gotoLineColumn(tab.id, hit.line, hit.column, hit.length ?? 0);
            }, 0);
          }
        } catch (error) {
          reportError(error);
        }
      })();
    },
    [manager, openPath, reportError],
  );

  const openQuickFiles = useCallback((initial = '', dir = '') => {
    quickDirRef.current = dir;
    setQuick({ mode: 'files', initial });
  }, []);

  const openCommandPalette = useCallback(() => {
    setQuick({ mode: 'commands' });
  }, []);

  const loadQuickFiles = useCallback(async (): Promise<QuickItem[]> => {
    const root = settingsRef.current.workspace;
    let paths: string[] = [];
    if (root) {
      let files = fileIndex && samePath(fileIndex.root, root) ? fileIndex.files : null;
      if (!files) {
        try {
          files = await workspaceFiles(root);
          setFileIndex({ root, files });
        } catch {
          files = [];
        }
      }
      paths = files;
    }
    const seen = new Set<string>();
    const merged: string[] = [];
    for (const path of [...recentRef.current, ...paths]) {
      const key = path.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(path);
      }
    }
    const dir = quickDirRef.current;
    const normalize = (value: string) => value.toLowerCase().replace(/\//g, '\\');
    const dirPrefix = dir ? (normalize(dir).endsWith('\\') ? normalize(dir) : `${normalize(dir)}\\`) : '';
    const filtered = dirPrefix
      ? merged.filter((path) => normalize(path).startsWith(dirPrefix))
      : merged;
    return fileQuickItems(filtered, root);
  }, [fileIndex]);

  // Escuchar archivos reenviados por la instancia única.
  useEffect(() => {
    if (!ready) {
      return;
    }
    let unlisten: (() => void) | undefined;
    void (async () => {
      try {
        unlisten = await listen<string[]>('open-files', (event) => {
          const files = event.payload;
          if (files.length === 0) {
            return;
          }
          void openPathsSafe(files);
        });
      } catch {
        // Sin runtime de Tauri (por ejemplo, vistas previas en navegador).
      }
    })();
    return () => {
      unlisten?.();
    };
  }, [ready, openPathsSafe]);

  // Arrastrar y soltar archivos sobre la ventana.
  useEffect(() => {
    if (!ready) {
      return;
    }
    const appWindow = getCurrentWindow();
    let unlisten: (() => void) | undefined;
    void appWindow
      .onDragDropEvent((event) => {
        const payload = event.payload;
        if (payload.type === 'enter' || payload.type === 'over') {
          setDragging(true);
        } else if (payload.type === 'drop') {
          setDragging(false);
          if (payload.paths.length > 0) {
            void openPathsSafe(payload.paths);
          }
        } else {
          setDragging(false);
        }
      })
      .then((stop) => {
        unlisten = stop;
      })
      .catch(() => undefined);
    return () => {
      unlisten?.();
    };
  }, [ready, openPathsSafe]);

  // Enfocar el editor al cambiar de pestaña.
  useEffect(() => {
    if (!ready || !activeId) {
      return;
    }
    manager.focus(activeId);
  }, [ready, activeId, manager]);

  useEffect(() => {
    window.document.title = documentTitle(fileName, activeTab?.dirty ?? false);
  }, [fileName, activeTab?.dirty]);

  // Aplicar tema y escuchar cambios del sistema.
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => setSystemDark(media.matches);
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, []);

  useEffect(() => {
    applyThemeToDocument(activeTheme, systemDark);
  }, [activeTheme, systemDark]);

  // Aplicar material nativo de ventana (Mica, Mica Alt o Acrílico) según el tema.
  // Si el sistema no lo admite, la interfaz usa el fondo Sólido como respaldo.
  useEffect(() => {
    void applyWindowMaterial(
      activeTheme.material.type,
      resolvedTheme.base !== 'light',
      isMaximized,
    )
      .then(() => {
        window.document.documentElement.dataset.materialFallback = 'false';
      })
      .catch(() => {
        window.document.documentElement.dataset.materialFallback = 'true';
      });
  }, [activeTheme.material.type, resolvedTheme.base, isMaximized]);

  // Cerrar los menús contextuales con un clic fuera.
  useEffect(() => {
    if (!tabMenu)
      return;
    const close = () => setTabMenu(null);
    window.addEventListener('mousedown', close);
    window.addEventListener('blur', close);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('blur', close);
    };
  }, [tabMenu]);

  useEffect(() => {
    if (!editorMenu) {
      return;
    }
    const close = () => setEditorMenu(null);
    window.addEventListener('mousedown', close);
    window.addEventListener('blur', close);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('blur', close);
    };
  }, [editorMenu]);

  // -------------------------------------------------------------------------
  // Acciones
  // -------------------------------------------------------------------------

  const handleNew = useCallback(() => {
    const current = tabsRef.current;
    const empty = current.find((tab) => !tab.path && !tab.dirty && tab.length === 0);
    if (empty) {
      setActiveId(empty.id);
      return;
    }
    const tab = createUntitledTab();
    setTabs((list) => [...list, tab]);
    setActiveId(tab.id);
    setMessage(null);
  }, [createUntitledTab]);

  const handleOpen = useCallback(async () => {
    setBusy(true);
    setMessage(null);
    try {
      const path = await pickOpenFile();
      if (path) {
        await openPath(path);
      }
    } catch (error) {
      reportError(error);
    } finally {
      setBusy(false);
    }
  }, [openPath, reportError]);

  const saveOne = useCallback(
    async (tabId: string, saveAs: boolean, options?: { silent?: boolean }): Promise<boolean> => {
      const tab = tabsRef.current.find((item) => item.id === tabId);
      if (!tab) {
        return false;
      }
      if (tab.readonly && !saveAs) {
        if (!options?.silent) {
          setMessage(t("El archivo es de solo lectura. Usá «Guardar como» para guardar una copia."));
        }
        return false;
      }
      let text = manager.getText(tab.id);
      const settingsNow = settingsRef.current;
      let forcePick = saveAs || !tab.path;
      let pickLanguageId = tab.languageId;
      let pickSuggested = suggestedSaveName(tab.path || null, tab.languageId);
      if (
        !saveAs &&
        tab.path &&
        tab.languageId === 'text' &&
        settingsNow.autoDetectLanguage &&
        withinDetectionLimit(text, settingsNow.autoDetectMaxKb)
      ) {
        const detected = detectSections(text);
        const languages = distinctLanguages(detected);
        if (languages.length >= 2) {
          const names = languages.map((id) => getLanguage(id).name);
          const answer = await askChoice({
            title: t("Archivo con varios lenguajes"),
            message: t("Se detectaron {0} lenguajes en el documento: {1}. ¿Cómo quieres guardarlo?", [
              languages.length,
              names.join(', '),
            ]),
            options: [
              { id: 'split', label: t("Guardar un archivo por lenguaje ({0})", [languages.length]) },
              { id: 'single', label: t("Guardar todo en un archivo (elegir formato)") },
            ],
          });
          if (!answer) {
            return false;
          }
          if (answer === 'split') {
            const groups = groupSectionsByLanguage(text, detected);
            const base = baseName(tab.path);
            const dir = dirName(tab.path);
            const separator = dir && !dir.endsWith('\\') && !dir.endsWith('/') ? '/' : '';
            const written: string[] = [];
            for (const group of groups) {
              const language = getLanguage(group.languageId);
              const ext = language.extensions[0] ?? 'txt';
              const path = `${dir}${separator}${base}.${ext}`;
              await writeTextFile({
                path,
                text: group.text,
                encoding: tab.encoding,
                eol: tab.eol,
                bom: tab.bom,
              });
              written.push(`${base}.${ext}`);
            }
            updateTab(tab.id, (item) => ({ ...item, dirty: false }));
            await clearRecovery(tab.id);
            setMessage(t("Guardado en {0} archivos: {1}", [written.length, written.join(', ')]));
            return true;
          }
          forcePick = true;
          pickLanguageId = languages[0];
          pickSuggested = `${baseName(tab.path)}.${getLanguage(languages[0]).extensions[0] ?? 'txt'}`;
        }
      }
      let target = tab.path;
      if (forcePick || !target) {
        const language = getLanguage(pickLanguageId);
        const picked = await pickSaveFile(
          pickSuggested,
          language.id === 'text' ? t("Archivos de texto") : language.name,
          language.extensions.length > 0 ? language.extensions : ['txt'],
        );
        if (!picked) {
          return false;
        }
        target = picked;
      }
      let saveNote = '';
      const targetLanguage = forcePick || !tab.path ? detectLanguageId(target, text) : tab.languageId;
      if (settingsNow.formatOnSave && formattersForLanguage(targetLanguage).length > 0) {
        const outcome = await formatText(
          targetLanguage,
          getLanguage(targetLanguage).name,
          target,
          text,
          formatterDeps(settingsNow),
        );
        if (outcome.ok) {
          if (!outcome.unchanged) {
            manager.replaceRanges(tab.id, [{ from: 0, to: text.length, insert: outcome.text }]);
            text = outcome.text;
            saveNote = t(" (formateado con {0})", [outcome.tool]);
          }
        } else if (!options?.silent) {
          saveNote = t(" (sin formatear: {0})", [outcome.reason]);
        }
      }
      const saved = await writeTextFile({
        path: target,
        text,
        encoding: tab.encoding,
        eol: tab.eol,
        bom: tab.bom,
      });
      const nextLanguage = detectLanguageId(saved.path, text);
      updateTab(tab.id, (item) => ({
        ...item,
        path: saved.path,
        languageId: nextLanguage,
        encoding: saved.encoding,
        eol: saved.eol,
        bom: saved.bom,
        dirty: false,
        readonly: false,
        mixedEol: saved.mixedEol,
      }));
      manager.setLanguage(tab.id, nextLanguage);
      const meta = await fileMetadata(saved.path);
      updateTab(tab.id, (item) => ({ ...item, readonly: meta.readonly }));
      manager.setReadOnly(tab.id, meta.readonly);
      await clearRecovery(tab.id);
      setRecent(await addRecent(saved.path));
      if (!options?.silent) {
        setMessage(t("Guardado: {0}{1}", [fileNameFromPath(saved.path), saveNote]));
      } else if (saveNote) {
        setMessage(t("Autoguardado: {0}{1}", [fileNameFromPath(saved.path), saveNote]));
      }
      return true;
    },
    [manager, updateTab, askChoice],
  );

  saveOneRef.current = saveOne;

  const handleSave = useCallback(
    async (saveAs: boolean) => {
      setBusy(true);
      setMessage(null);
      try {
        await saveOne(activeIdRef.current, saveAs);
      } catch (error) {
        reportError(error);
      } finally {
        setBusy(false);
      }
    },
    [reportError, saveOne],
  );

  const handleSaveAll = useCallback(async () => {
    const dirtyTabs = tabsRef.current.filter((tab) => tab.dirty);
    if (dirtyTabs.length === 0) {
      setMessage(t("No hay cambios sin guardar."));
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      for (const tab of dirtyTabs) {
        try {
          const ok = await saveOne(tab.id, false);
          if (!ok) {
            break;
          }
        } catch (error) {
          reportError(error);
          break;
        }
      }
    } finally {
      setBusy(false);
    }
  }, [reportError, saveOne]);

  const forceCloseTab = useCallback(
    (id: string) => {
      const current = tabsRef.current;
      const tab = current.find((item) => item.id === id);
      if (!tab) {
        return;
      }
      void clearRecovery(tab.id).catch(() => undefined);
      manager.removeTab(tab.id);
      setDiagnostics((map) => {
        if (!(id in map)) {
          return map;
        }
        const next = { ...map };
        delete next[id];
        return next;
      });
      const remaining = current.filter((item) => item.id !== id);
      if (remaining.length === 0) {
        const fresh = createUntitledTab();
        setTabs([fresh]);
        setActiveId(fresh.id);
        return;
      }
      if (activeIdRef.current === id) {
        const index = current.findIndex((item) => item.id === id);
        const next = current[index + 1] ?? current[index - 1];
        if (next) {
          setActiveId(next.id);
        }
      }
      setTabs(remaining);
    },
    [createUntitledTab, manager],
  );

  const closeTab = useCallback(
    (id: string) => {
      const tab = tabsRef.current.find((item) => item.id === id);
      if (!tab) {
        return;
      }
      if (tab.dirty) {
        setConfirmState({
          title: t("Descartar cambios"),
          message: t("Hay cambios sin guardar en {0}. ¿Descartarlos?", [fileNameFromPath(tab.path || null)]),
          confirmLabel: t("Descartar"),
          onConfirm: () => forceCloseTab(id),
        });
        return;
      }
      forceCloseTab(id);
    },
    [forceCloseTab],
  );

  const dropTabs = useCallback(
    (ids: Set<string>) => {
      const current = tabsRef.current;
      const keep = current.filter((item) => !ids.has(item.id));
      for (const tab of current) {
        if (ids.has(tab.id)) {
          void clearRecovery(tab.id).catch(() => undefined);
          manager.removeTab(tab.id);
        }
      }
      setDiagnostics((map) => {
        const next = { ...map };
        for (const id of ids) {
          delete next[id];
        }
        return next;
      });
      if (keep.length === 0) {
        const fresh = createUntitledTab();
        setTabs([fresh]);
        setActiveId(fresh.id);
        return;
      }
      setTabs(keep);
      if (ids.has(activeIdRef.current) || !keep.some((tab) => tab.id === activeIdRef.current)) {
        setActiveId(keep[0].id);
      }
    },
    [createUntitledTab, manager],
  );

  const forceCloseOthers = useCallback(
    (keepId: string) => {
      const current = tabsRef.current;
      if (!current.some((item) => item.id === keepId)) {
        return;
      }
      dropTabs(new Set(closeTargetIds(current, keepId)));
      setActiveId(keepId);
    },
    [dropTabs],
  );

  const closeOtherTabs = useCallback(
    (keepId: string) => {
      const current = tabsRef.current;
      if (!current.some((item) => item.id === keepId)) {
        return;
      }
      const ids = new Set(closeTargetIds(current, keepId));
      if (ids.size === 0) {
        setMessage(t("Las pestañas fijadas no se cierran con «Cerrar las demás»."));
        return;
      }
      const dirty = dirtyTabCount(current.filter((item) => ids.has(item.id)));
      if (dirty > 0) {
        setConfirmState({
          title: t("Descartar cambios"),
          message: t("Hay cambios sin guardar en {0} archivo(s). ¿Descartarlos?", [dirty]),
          confirmLabel: t("Descartar"),
          onConfirm: () => forceCloseOthers(keepId),
        });
        return;
      }
      forceCloseOthers(keepId);
    },
    [forceCloseOthers],
  );

  const forceCloseAll = useCallback(() => {
    dropTabs(new Set(closeTargetIds(tabsRef.current, null)));
  }, [dropTabs]);

  const closeAllTabs = useCallback(() => {
    const current = tabsRef.current;
    const ids = new Set(closeTargetIds(current, null));
    if (ids.size === 0) {
      setMessage(t("Las pestañas fijadas no se cierran con «Cerrar todas»."));
      return;
    }
    const dirty = dirtyTabCount(current.filter((item) => ids.has(item.id)));
    if (dirty > 0) {
      setConfirmState({
        title: t("Descartar cambios"),
        message: t("Hay cambios sin guardar en {0} archivo(s). ¿Descartarlos?", [dirty]),
        confirmLabel: t("Descartar"),
        onConfirm: forceCloseAll,
      });
      return;
    }
    forceCloseAll();
  }, [forceCloseAll]);

  const togglePinTab = useCallback(
    (id: string) => {
      updateTab(id, (tab) => ({ ...tab, pinned: !tab.pinned }));
      setMessage(null);
    },
    [updateTab],
  );

  const handleCloseWindow = useCallback(async () => {
    try {
      await persist();
    } finally {
      await getCurrentWindow().destroy();
    }
  }, [persist]);

  useEffect(() => {
    const appWindow = getCurrentWindow();
    let unlisten: (() => void) | undefined;
    void appWindow
      .onCloseRequested(async (event) => {
        event.preventDefault();
        try {
          await persist();
        } finally {
          await appWindow.destroy();
        }
      })
      .then((stop) => {
        unlisten = stop;
      })
      .catch(() => undefined);
    return () => {
      unlisten?.();
    };
  }, [persist]);

  const handleOpenRecent = useCallback(
    (path: string) => {
      if (!path) {
        return;
      }
      void (async () => {
        try {
          await openPath(path);
        } catch {
          setRecent(await removeRecent(path));
          reportError(t("No se pudo abrir el archivo reciente. Se quitó de la lista."));
        }
      })();
    },
    [openPath, reportError],
  );



  // -------------------------------------------------------------------------
  // Temas: selección, edición en vivo, crear, duplicar, importar y exportar
  // -------------------------------------------------------------------------

  const themeSaveTimers = useRef(new Map<string, number>());

  const selectTheme = useCallback((id: string) => {
    setSettings((current) => ({ ...current, themeId: id }));
  }, []);

  const updateTheme = useCallback(
    (theme: Theme) => {
      setCustomThemes((current) => current.map((item) => (item.id === theme.id ? theme : item)));
      const pending = themeSaveTimers.current.get(theme.id);
      if (pending) {
        window.clearTimeout(pending);
      }
      const handle = window.setTimeout(() => {
        themeSaveTimers.current.delete(theme.id);
        void saveTheme(theme.id, theme).catch(reportError);
      }, 300);
      themeSaveTimers.current.set(theme.id, handle);
    },
    [reportError],
  );

  const createTheme = useCallback(
    (theme: Theme) => {
      setCustomThemes((current) => [...current.filter((item) => item.id !== theme.id), theme]);
      setSettings((current) => ({ ...current, themeId: theme.id }));
      void saveTheme(theme.id, theme).catch(reportError);
    },
    [reportError],
  );

  const removeTheme = useCallback(
    (id: string) => {
      setCustomThemes((current) => current.filter((item) => item.id !== id));
      setSettings((current) => (current.themeId === id ? { ...current, themeId: 'system' } : current));
      void deleteTheme(id).catch(reportError);
    },
    [reportError],
  );

  const importThemes = useCallback(async () => {
    try {
      const path = await pickOpenFile();
      if (!path) {
        return;
      }
      const file = await readTextFile(path);
      let parsed: unknown;
      try {
        parsed = JSON.parse(file.text);
      } catch {
        setMessage(t("El archivo no es un tema JSON válido."));
        return;
      }
      const candidates = Array.isArray(parsed) ? parsed : [parsed];
      const imported: Theme[] = [];
      for (const candidate of candidates) {
        const theme = validateTheme(candidate);
        if (!theme) {
          continue;
        }
        if (theme.builtin || BUILTIN_THEMES.some((item) => item.id === theme.id)) {
          theme.id = `importado-${Date.now().toString(36)}-${imported.length}`;
        }
        theme.builtin = false;
        imported.push(theme);
      }
      if (imported.length === 0) {
        setMessage(t("No se encontraron temas válidos en el archivo."));
        return;
      }
      setCustomThemes((current) => [
        ...current.filter((item) => !imported.some((next) => next.id === item.id)),
        ...imported,
      ]);
      for (const theme of imported) {
        await saveTheme(theme.id, theme);
      }
      setSettings((current) => ({ ...current, themeId: imported[0].id }));
      setMessage(t("Tema importado: {0}", [imported[0].name]));
    } catch (error) {
      reportError(error);
    }
  }, [reportError]);

  const exportTheme = useCallback(
    async (theme: Theme) => {
      try {
        const path = await pickSaveFile(`${theme.id}.json`);
        if (!path) {
          return;
        }
        await writeTextFile({
          path,
          text: `${JSON.stringify(theme, null, 2)}\n`,
          encoding: 'utf-8',
          eol: '\n',
          bom: false,
        });
        setMessage(t("Tema exportado: {0}", [fileNameFromPath(path)]));
      } catch (error) {
        reportError(error);
      }
    },
    [reportError],
  );

  const exportSettingsFile = useCallback(async () => {
    try {
      const path = await pickSaveFile('nextpad-ajustes.json');
      if (!path) {
        return;
      }
      const text = buildSettingsExport(settingsRef.current, customThemes);
      await writeTextFile({ path, text: `${text}\n`, encoding: 'utf-8', eol: '\n', bom: false });
      setMessage(t("Ajustes exportados: {0}", [fileNameFromPath(path)]));
    } catch (error) {
      reportError(error);
    }
  }, [customThemes, reportError]);

  const importSettingsFile = useCallback(async () => {
    try {
      const path = await pickOpenFile();
      if (!path) {
        return;
      }
      const file = await readTextFile(path);
      const parsed = parseSettingsExport(file.text, settingsRef.current);
      const imported: Theme[] = [];
      for (const candidate of parsed.themes) {
        const theme = validateTheme(candidate);
        if (!theme || theme.builtin || BUILTIN_THEMES.some((item) => item.id === theme.id)) {
          continue;
        }
        imported.push(theme);
      }
      for (const theme of imported) {
        await saveTheme(theme.id, theme);
      }
      if (imported.length > 0) {
        setCustomThemes((current) => [
          ...current.filter((item) => !imported.some((next) => next.id === item.id)),
          ...imported,
        ]);
      }
      setLanguage(parsed.settings.language);
      setSettings(parsed.settings);
      settingsRef.current = parsed.settings;
      setMessage(
        t("Ajustes importados{0}.", [imported.length > 0 ? t(" y {0} tema(s)", [imported.length]) : '']),
      );
    } catch (error) {
      reportError(error);
    }
  }, [reportError]);

  const importNotepadppFile = useCallback(async () => {
    try {
      const configPath = await pickOpenFile();
      if (!configPath) {
        return;
      }
      const configFile = await readTextFile(configPath);
      const stylersPath = await pickOpenFile();
      const stylersFile = stylersPath ? await readTextFile(stylersPath) : null;
      const result = importNotepadpp(configFile.text, stylersFile?.text ?? null);
      updateSettings(result.settings);
      if (result.theme) {
        const theme = validateTheme({
          id: 'notepadpp',
          name: result.theme.name,
          base: result.theme.base,
          roles: result.theme.roles,
          languages: result.theme.languages,
        });
        if (theme) {
          createTheme(theme);
        }
      }
      setMessage(
        t("Notepad++ importado: {0} ajuste(s){1}. {2}", [Object.keys(result.settings).length, result.theme ? t(' y tema de colores') : '', result.notes.join(' ')]).trim(),
      );
    } catch (error) {
      reportError(error);
    }
  }, [createTheme, reportError, updateSettings]);

  const pastePlain = useCallback(async () => {
    const tab = tabsRef.current.find((item) => item.id === activeIdRef.current);
    if (!tab || tab.readonly) {
      setMessage(t("No hay un documento editable donde pegar."));
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        manager.insertAtSelection(tab.id, text);
      }
    } catch {
      setMessage(t("No se pudo leer el portapapeles."));
    }
  }, [manager]);

  const pasteFormatted = useCallback(async () => {
    const tab = tabsRef.current.find((item) => item.id === activeIdRef.current);
    if (!tab || tab.readonly) {
      setMessage(t("No hay un documento editable donde pegar."));
      return;
    }
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        if (item.types.includes('text/html')) {
          const html = await (await item.getType('text/html')).text();
          const markdown = htmlToMarkdown(html);
          if (markdown) {
            manager.insertAtSelection(tab.id, markdown);
            return;
          }
        }
      }
      const plain = await navigator.clipboard.readText();
      if (plain) {
        manager.insertAtSelection(tab.id, plain);
      }
    } catch {
      setMessage(t("No se pudo leer el portapapeles con formato."));
    }
  }, [manager]);

  const insertSnippet = useCallback(
    (trigger: string) => {
      const tab = tabsRef.current.find((item) => item.id === activeIdRef.current);
      const snippet = sanitizeSnippets(settingsRef.current.snippets).find((item) => item.trigger === trigger);
      if (!tab || !snippet) {
        return;
      }
      const insert = snippetAtCursor(manager.getText(tab.id), manager.getCursorOffset(tab.id), snippet);
      manager.insertAtSelection(tab.id, insert.insert, insert.cursorOffset);
    },
    [manager],
  );

  const openGotoLine = useCallback(() => {
    const tab = tabsRef.current.find((item) => item.id === activeIdRef.current);
    setGotoValue(String(tab?.cursor.line ?? 1));
    setGotoOpen(true);
  }, []);

  const submitGotoLine = useCallback(
    (event: FormEvent) => {
      event.preventDefault();
      const tab = tabsRef.current.find((item) => item.id === activeIdRef.current);
      const line = parseLineNumber(gotoValue, tab?.lines ?? 1);
      if (line === null) {
        setMessage(t("Escribe un número de línea válido."));
        return;
      }
      manager.gotoLine(activeIdRef.current, line);
      setGotoOpen(false);
    },
    [gotoValue, manager],
  );

  const handleEolChange = useCallback(
    (eol: Eol) => {
      updateTab(activeIdRef.current, (tab) => (tab.eol === eol ? tab : { ...tab, ...eolPatch(eol) }));
    },
    [updateTab],
  );

  const handleTabContextMenu = useCallback((event: MouseEvent, tabId: string) => {
    event.preventDefault();
    setTabMenu({ x: event.clientX, y: event.clientY, tabId });
  }, []);

  const startSidebarResize = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = settingsRef.current.sidebarWidth;
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    const move = (moveEvent: PointerEvent) => {
      const next = Math.max(160, Math.min(640, Math.round(startWidth + moveEvent.clientX - startX)));
      setSettings((current) => (current.sidebarWidth === next ? current : { ...current, sidebarWidth: next }));
    };
    const end = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', end);
      target.removeEventListener('pointercancel', end);
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', end);
    target.addEventListener('pointercancel', end);
  }, []);

  // -------------------------------------------------------------------------
  // Fase 6: Buscar/Reemplazar, Quick Find, marcadores, columnas y diff
  // -------------------------------------------------------------------------

  const findOpen = find !== null;
  const findOptions = useMemo<SearchOptions>(
    () => ({
      caseSensitive: find?.caseSensitive ?? false,
      regex: find?.regex ?? false,
      wholeWord: find?.wholeWord ?? false,
      extensions: [],
    }),
    [find],
  );
  const compiledFind = useMemo(
    () => (find ? compileSearch(find.query, findOptions) : { regex: null, error: null }),
    [find, findOptions],
  );
  const findMatchesList = useMemo(() => {
    if (!find || !activeTab || !compiledFind.regex) {
      return [];
    }
    const range = find.selectionOnly ? find.selection : null;
    const text = manager.getText(activeTab.id);
    return findMatches(text, find.query, findOptions, 20000, range);
    // searchVersion fuerza el recálculo después de reemplazar sin cambiar la longitud.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [find, activeTab?.id, activeTab?.length, compiledFind.regex, findOptions, searchVersion, manager]);

  useEffect(() => {
    setFindIndex(0);
  }, [find?.mode, find?.query, find?.caseSensitive, find?.regex, find?.wholeWord, find?.selectionOnly]);

  useEffect(() => {
    if (!find || !activeTab) {
      return;
    }
    const count = findMatchesList.length;
    if (count === 0) {
      manager.setSearchHighlights(activeTab.id, [], -1);
      return;
    }
    const nextIndex = findIndex < 0 || findIndex >= count ? 0 : findIndex;
    if (nextIndex !== findIndex) {
      setFindIndex(nextIndex);
      return;
    }
    manager.setSearchHighlights(
      activeTab.id,
      findMatchesList.map((match) => ({ from: match.from, to: match.to })),
      nextIndex,
    );
  }, [find, activeTab, findMatchesList, findIndex, manager]);

  useEffect(() => {
    if (!findOpen || !activeTab) {
      return;
    }
    const tabId = activeTab.id;
    return () => {
      manager.setSearchHighlights(tabId, [], -1);
    };
  }, [findOpen, activeTab, manager]);

  // Mantener el contador de marcadores de la pestaña activa.
  useEffect(() => {
    if (!ready || !activeId) {
      return;
    }
    setBookmarks((map) => {
      const current = manager.getBookmarks(activeId);
      const previous = map[activeId];
      if (
        previous &&
        previous.length === current.length &&
        previous.every((value, index) => value === current[index])
      ) {
        return map;
      }
      return { ...map, [activeId]: current };
    });
  }, [ready, activeId, manager, tabs]);

  const openFind = useCallback(
    (mode: 'quick' | 'replace') => {
      const tabId = activeIdRef.current;
      const selection = manager.getSelectionRange(tabId);
      setFind((current) => {
        if (current) {
          return { ...current, mode };
        }
        let query = '';
        if (selection) {
          const selected = manager.getText(tabId).slice(selection.from, selection.to);
          if (selected && !/[\r\n]/.test(selected) && selected.length <= 400) {
            query = selected;
          }
        }
        return { ...FIND_DEFAULTS, mode, query, selection };
      });
      setFindIndex(0);
    },
    [manager],
  );

  const changeFind = useCallback((patch: FindPatch) => {
    setFind((current) => {
      if (!current) {
        return current;
      }
      return { ...current, ...patch };
    });
  }, []);

  const closeFind = useCallback(() => setFind(null), []);

  const navigateFind = useCallback(
    (backwards: boolean) => {
      if (!find || !activeTab) {
        return;
      }
      const count = findMatchesList.length;
      if (count === 0) {
        return;
      }
      const next = stepMatch(count, findIndex, backwards, find.wrap);
      if (next < 0) {
        return;
      }
      setFindIndex(next);
      const match = findMatchesList[next];
      if (match) {
        manager.selectRange(activeTab.id, match.from, match.to);
      }
    },
    [activeTab, find, findIndex, findMatchesList, manager],
  );

  const replaceCurrent = useCallback(() => {
    if (!find || !activeTab) {
      return;
    }
    const match = findMatchesList[findIndex];
    if (!match) {
      return;
    }
    const text = manager.getText(activeTab.id);
    const edit = computeReplaceEdit(text, find.query, find.replacement, findOptions, match);
    if (!edit) {
      return;
    }
    manager.replaceRanges(activeTab.id, [edit]);
    setSearchVersion((value) => value + 1);
    setMessage(t("1 reemplazo."));
  }, [activeTab, find, findIndex, findMatchesList, findOptions, manager]);

  const replaceAll = useCallback(() => {
    if (!find || !activeTab) {
      return;
    }
    const text = manager.getText(activeTab.id);
    const range = find.selectionOnly ? find.selection : null;
    const { edits, error } = computeReplaceEdits(
      text,
      find.query,
      find.replacement,
      findOptions,
      range,
    );
    if (error) {
      setMessage(t("Expresión regular inválida: {0}", [error]));
      return;
    }
    if (edits.length === 0) {
      setMessage(t("Sin coincidencias para reemplazar."));
      return;
    }
    manager.replaceRanges(activeTab.id, edits);
    setSearchVersion((value) => value + 1);
    setMessage(t("{0} reemplazo(s).", [edits.length]));
  }, [activeTab, find, findOptions, manager]);

  const replaceInTabs = useCallback(() => {
    if (!find || !find.query) {
      return;
    }
    let total = 0;
    let changed = 0;
    for (const tab of tabsRef.current) {
      const text = manager.getText(tab.id);
      const { edits } = computeReplaceEdits(text, find.query, find.replacement, findOptions, null);
      if (edits.length === 0) {
        continue;
      }
      manager.replaceRanges(tab.id, edits);
      total += edits.length;
      changed += 1;
    }
    if (total === 0) {
      setMessage(t("Sin coincidencias en las pestañas abiertas."));
      return;
    }
    setSearchVersion((value) => value + 1);
    setMessage(t("{0} reemplazo(s) en {1} pestaña(s).", [total, changed]));
  }, [find, findOptions, manager]);

  const replaceInFolder = useCallback(() => {
    const root = settingsRef.current.workspace;
    if (!find || !find.query) {
      return;
    }
    if (!root) {
      setMessage(t("Abre una carpeta en el Explorador para reemplazar en ella."));
      return;
    }
    const options: SearchOptions = {
      caseSensitive: find.caseSensitive,
      regex: find.regex,
      wholeWord: find.wholeWord,
      extensions: parseExtensions(searchExtensions),
    };
    const query = find.query;
    const replacement = find.replacement;
    setConfirmState({
      title: t("Reemplazar en la carpeta"),
      message: t("Se reemplazará «{0}» por «{1}» en los archivos de texto de {2}. Esta acción modifica los archivos en disco. ¿Continuar?", [query, replacement, root]),
      confirmLabel: t("Reemplazar"),
      onConfirm: () => {
        void (async () => {
          try {
            const summary = await replaceFolder(root, query, replacement, options);
            if (summary.filesChanged === 0) {
              setMessage(t("Sin coincidencias en la carpeta."));
              return;
            }
            const changedKeys = new Set(summary.files.map((path) => path.toLowerCase()));
            const toReload = tabsRef.current.filter(
              (tab) => tab.path && !tab.dirty && changedKeys.has(tab.path.toLowerCase()),
            );
            const paths = toReload.map((tab) => tab.path);
            for (const tab of toReload) {
              forceCloseTab(tab.id);
            }
            for (const path of paths) {
              await openPath(path);
            }
            setMessage(
              t("{0} reemplazo(s) en {1} archivo(s).", [summary.replacements, summary.filesChanged]),
            );
          } catch (error) {
            reportError(error);
          }
        })();
      },
    });
  }, [find, forceCloseTab, openPath, reportError, searchExtensions]);

  const toggleBookmark = useCallback(() => {
    const tabId = activeIdRef.current;
    const line = tabsRef.current.find((tab) => tab.id === tabId)?.cursor.line ?? 1;
    const lines = manager.toggleBookmark(tabId);
    setBookmarks((map) => ({ ...map, [tabId]: lines }));
    setMessage(
      lines.includes(line)
        ? t("Marcador puesto en la línea {0}.", [line])
        : t("Marcador quitado de la línea {0}.", [line]),
    );
  }, [manager]);

  const jumpBookmark = useCallback(
    (direction: 1 | -1) => {
      const line = manager.jumpBookmark(activeIdRef.current, direction);
      if (line === null) {
        setMessage(t("Sin marcadores en este documento. Pulsa Ctrl+F2 para crear uno."));
        return;
      }
      setMessage(t("Marcador en la línea {0}.", [line]));
    },
    [manager],
  );

  const toggleColumnMode = useCallback(() => {
    const next = !columnModeRef.current;
    columnModeRef.current = next;
    manager.setColumnMode(next);
    setColumnMode(next);
    setMessage(
      next
        ? t("Modo columna activado: arrastra para seleccionar un rectángulo y escribe para editar todas las líneas.")
        : t("Modo columna desactivado."),
    );
  }, [manager]);

  const compareTabs = useCallback(() => setTabPick(true), []);

  const openTabDiff = useCallback(
    (otherId: string) => {
      const active = tabsRef.current.find((tab) => tab.id === activeIdRef.current);
      const other = tabsRef.current.find((tab) => tab.id === otherId);
      if (!active || !other) {
        return;
      }
      setDiff({
        leftTitle: fileNameFromPath(active.path || null),
        rightTitle: fileNameFromPath(other.path || null),
        leftText: manager.getText(active.id),
        rightText: manager.getText(other.id),
      });
    },
    [manager],
  );

  const compareWithFile = useCallback(async () => {
    try {
      const path = await pickOpenFile();
      if (!path) {
        return;
      }
      const loaded = await readTextFile(path);
      const active = tabsRef.current.find((tab) => tab.id === activeIdRef.current);
      if (!active) {
        return;
      }
      setDiff({
        leftTitle: fileNameFromPath(active.path || null),
        rightTitle: path,
        leftText: manager.getText(active.id),
        rightText: loaded.text,
      });
    } catch (error) {
      reportError(error);
    }
  }, [manager, reportError]);

  const compareTwoFiles = useCallback(async () => {
    try {
      const first = await pickOpenFile();
      if (!first) {
        return;
      }
      const second = await pickOpenFile();
      if (!second) {
        return;
      }
      const [left, right] = await Promise.all([readTextFile(first), readTextFile(second)]);
      setDiff({ leftTitle: first, rightTitle: second, leftText: left.text, rightText: right.text });
    } catch (error) {
      reportError(error);
    }
  }, [reportError]);

  // -------------------------------------------------------------------------
  // Fase 7: formateo, EditorConfig, macros y autoguardado
  // -------------------------------------------------------------------------

  /** Aplica un lenguaje a un rango: colores de sintaxis y, si `format` es true, formateo. */
  const applyLanguageToRange = useCallback(
    async (
      tabId: string,
      languageId: string,
      from: number,
      to: number,
      format: boolean,
    ): Promise<void> => {
      const tab = tabsRef.current.find((item) => item.id === tabId);
      if (!tab || !hasLanguage(languageId) || languageId === 'text') {
        return;
      }
      const language = getLanguage(languageId);
      manager.addSection(tabId, from, to, languageId);
      if (!format) {
        setMessage(t("Lenguaje aplicado a la selección: {0}", [language.name]));
        return;
      }
      setBusy(true);
      try {
        const text = manager.getText(tabId);
        const slice = text.slice(from, to);
        const outcome = await formatText(
          languageId,
          language.name,
          tab.path || `documento.${language.extensions[0] ?? 'txt'}`,
          slice,
          formatterDeps(settingsRef.current),
          { selection: true },
        );
        if (!outcome.ok) {
          setMessage(t("Color aplicado ({0}), sin formatear: {1}", [language.name, outcome.reason]));
          return;
        }
        if (!outcome.unchanged) {
          manager.replaceRanges(tabId, [{ from, to, insert: outcome.text }]);
          setMessage(t("Selección formateada con {0}.", [outcome.tool]));
        } else {
          setMessage(t("La selección ya está formateada ({0}).", [outcome.tool]));
        }
      } catch (error) {
        reportError(error);
      } finally {
        setBusy(false);
      }
    },
    [manager, reportError],
  );

  /** Convierte el documento en un lenguaje: cambia el lenguaje y formatea todo. */
  const formatDocumentWithLanguage = useCallback(
    async (tabId: string, languageId: string): Promise<void> => {
      const tab = tabsRef.current.find((item) => item.id === tabId);
      if (!tab || !hasLanguage(languageId) || languageId === 'text') {
        return;
      }
      const language = getLanguage(languageId);
      updateTab(tabId, (item) => ({ ...item, languageId }));
      manager.setLanguage(tabId, languageId);
      manager.setSections(tabId, []);
      setBusy(true);
      try {
        const text = manager.getText(tabId);
        const outcome = await formatText(
          languageId,
          language.name,
          tab.path || `documento.${language.extensions[0] ?? 'txt'}`,
          text,
          formatterDeps(settingsRef.current),
        );
        if (!outcome.ok) {
          setMessage(t("Lenguaje {0} aplicado, sin formatear: {1}", [language.name, outcome.reason]));
          return;
        }
        if (!outcome.unchanged) {
          manager.replaceRanges(tabId, [{ from: 0, to: text.length, insert: outcome.text }]);
          setMessage(t("Documento formateado con {0}.", [outcome.tool]));
        } else {
          setMessage(t("El documento ya está formateado ({0}).", [outcome.tool]));
        }
      } catch (error) {
        reportError(error);
      } finally {
        setBusy(false);
      }
    },
    [manager, reportError, updateTab],
  );

  const recognizeSelection = useCallback(
    async (tabId: string, from: number, to: number): Promise<void> => {
      const slice = manager.getText(tabId).slice(from, to);
      const languageId = detectLanguageOfText(slice);
      if (languageId === 'text') {
        setMessage(t("No se reconoció un lenguaje en el texto seleccionado."));
        return;
      }
      await applyLanguageToRange(tabId, languageId, from, to, true);
    },
    [applyLanguageToRange, manager],
  );

  const recognizeDocumentSections = useCallback(async (): Promise<void> => {
    const tab = tabsRef.current.find((item) => item.id === activeIdRef.current);
    if (!tab) {
      return;
    }
    const text = manager.getText(tab.id);
    const settingsNow = settingsRef.current;
    if (!withinDetectionLimit(text, settingsNow.autoDetectMaxKb)) {
      setMessage(t("El documento supera el límite de {0} KB para reconocer lenguajes.", [settingsNow.autoDetectMaxKb]));
      return;
    }
    const detected = detectSections(text);
    if (detected.length === 0) {
      setMessage(t("No se reconocieron lenguajes en el documento."));
      return;
    }
    manager.setSections(tab.id, detected);
    const names = distinctLanguages(detected).map((id) => getLanguage(id).name);
    setMessage(t("Lenguajes reconocidos: {0}", [names.join(', ')]));
  }, [manager]);

  const openSelectionLanguagePicker = useCallback(() => {
    const tab = tabsRef.current.find((item) => item.id === activeIdRef.current);
    if (!tab) {
      return;
    }
    const range = manager.getSelectionRange(tab.id);
    if (!range || range.to <= range.from) {
      setMessage(t("Selecciona el texto que quieres formatear."));
      return;
    }
    const selected = manager.getText(tab.id).slice(range.from, range.to);
    const detected = detectLanguageOfText(selected);
    openLangPick({
      title: t("Elegir lenguaje para la selección"),
      message: t("Elige el lenguaje con el que quieres colorear el texto seleccionado."),
      initial: detected !== 'text' ? detected : tab.languageId !== 'text' ? tab.languageId : 'javascript',
      onApply: (languageId) => applyLanguageToRange(tab.id, languageId, range.from, range.to, false),
    });
  }, [applyLanguageToRange, manager, openLangPick]);

  const formatActive = useCallback(
    async (selection: boolean) => {
      const tab = tabsRef.current.find((item) => item.id === activeIdRef.current);
      if (!tab) {
        return;
      }
      if (selection) {
        const range = manager.getSelectionRange(tab.id);
        if (!range || range.to <= range.from) {
          setMessage(t("Selecciona el texto que quieres formatear."));
          return;
        }
        const selected = manager.getText(tab.id).slice(range.from, range.to);
        const detected = detectLanguageOfText(selected);
        openLangPick({
          title: t("Formatear selección"),
          message: t("Elige el lenguaje con el que quieres formatear y colorear la selección."),
          initial: detected !== 'text' ? detected : tab.languageId !== 'text' ? tab.languageId : 'javascript',
          onApply: (languageId) => applyLanguageToRange(tab.id, languageId, range.from, range.to, true),
        });
        return;
      }
      if (tab.languageId === 'text') {
        const detected = detectLanguageOfText(manager.getText(tab.id));
        openLangPick({
          title: t("Formatear documento"),
          message: t("El documento está en Texto plano. Elige el lenguaje para formatearlo y colorearlo."),
          initial: detected !== 'text' ? detected : 'javascript',
          onApply: (languageId) => formatDocumentWithLanguage(tab.id, languageId),
        });
        return;
      }
      setBusy(true);
      try {
        const settingsNow = settingsRef.current;
        const languageName = getLanguage(tab.languageId).name;
        const filePath = tab.path || 'documento.txt';
        const text = manager.getText(tab.id);
        const outcome = await formatText(
          tab.languageId,
          languageName,
          filePath,
          text,
          formatterDeps(settingsNow),
        );
        if (!outcome.ok) {
          setMessage(outcome.reason);
          return;
        }
        if (outcome.unchanged) {
          setMessage(t("El documento ya está formateado ({0}).", [outcome.tool]));
          return;
        }
        manager.replaceRanges(tab.id, [{ from: 0, to: text.length, insert: outcome.text }]);
        setMessage(t("Documento formateado con {0}.", [outcome.tool]));
      } catch (error) {
        reportError(error);
      } finally {
        setBusy(false);
      }
    },
    [applyLanguageToRange, formatDocumentWithLanguage, manager, openLangPick, reportError, openSelectionLanguagePicker],
  );

  const updateMacros = useCallback(
    (next: Macro[]) => {
      macrosRef.current = next;
      setMacros(next);
      void saveMacros(next).catch(reportError);
    },
    [reportError],
  );

  const startMacro = useCallback(() => {
    manager.startMacroRecording();
    setRecordingMacro(true);
    setShowMacros(false);
    setMessage(
      t("Grabando macro… Edita el documento y usa «Detener grabación» en la paleta de comandos o en Macros."),
    );
  }, [manager]);

  const stopMacro = useCallback(() => {
    const steps = manager.stopMacroRecording();
    setRecordingMacro(false);
    if (steps.length === 0) {
      setMessage(t("La macro no registró cambios."));
      return;
    }
    const created: Macro = {
      id: newId(),
      name: macroName(t("Macro {0}", [macrosRef.current.length + 1]), macrosRef.current),
      steps,
    };
    updateMacros([...macrosRef.current, created]);
    setShowMacros(true);
    setMessage(t("Macro grabada: {0} ({1} paso(s)).", [created.name, steps.length]));
  }, [manager, updateMacros]);

  const toggleMacroRecording = useCallback(() => {
    if (manager.isRecordingMacro()) {
      stopMacro();
    } else {
      startMacro();
    }
  }, [manager, startMacro, stopMacro]);

  const playMacro = useCallback(
    (macro: Macro) => {
      const applied = manager.playMacro(activeIdRef.current, macro.steps);
      setShowMacros(false);
      setMessage(
        applied > 0
          ? t("Macro «{0}»: {1} paso(s) aplicados.", [macro.name, applied])
          : t("La macro no tiene pasos para aplicar."),
      );
    },
    [manager],
  );

  const exportMacrosJson = useCallback(async () => {
    try {
      const path = await pickSaveFile('macros.json');
      if (!path) {
        return;
      }
      await writeTextFile({
        path,
        text: `${JSON.stringify(macrosRef.current, null, 2)}\n`,
        encoding: 'utf-8',
        eol: '\n',
        bom: false,
      });
      setMessage(t("Macros exportadas: {0}", [fileNameFromPath(path)]));
    } catch (error) {
      reportError(error);
    }
  }, [reportError]);

  const importMacrosJson = useCallback(async () => {
    try {
      const path = await pickOpenFile();
      if (!path) {
        return;
      }
      const file = await readTextFile(path);
      let parsed: unknown;
      try {
        parsed = JSON.parse(file.text);
      } catch {
        setMessage(t("El archivo no es una lista de macros JSON válida."));
        return;
      }
      const imported = parseMacros(parsed);
      if (imported.length === 0) {
        setMessage(t("No se encontraron macros válidas en el archivo."));
        return;
      }
      const existing = macrosRef.current;
      const seen = new Set(existing.map((macro) => macro.id));
      const merged = imported.map((macro, index) => {
        let id = macro.id;
        if (seen.has(id)) {
          id = `m-${Date.now().toString(36)}-${index}`;
        }
        seen.add(id);
        return { ...macro, id };
      });
      updateMacros([...existing, ...merged]);
      setMessage(t("Macro(s) importada(s): {0}", [imported.length]));
    } catch (error) {
      reportError(error);
    }
  }, [reportError, updateMacros]);

  // Autoguardado periódico de los documentos con ruta y cambios.
  useEffect(() => {
    if (!ready || !settings.autosave) {
      return;
    }
    const delay = Math.max(1_000, Math.min(3_600_000, Math.round(settings.autosaveDelayMs || 30_000)));
    let cancelled = false;
    const handle = window.setInterval(() => {
      const dirty = tabsRef.current.filter((tab) => tab.dirty && tab.path && !tab.readonly);
      if (dirty.length === 0) {
        return;
      }
      void (async () => {
        let saved = 0;
        for (const tab of dirty) {
          if (cancelled) {
            return;
          }
          try {
            if (await saveOneRef.current(tab.id, false, { silent: true })) {
              saved += 1;
            }
          } catch {
            // Un fallo de autoguardado no interrumpe la edición.
          }
        }
        if (saved > 0 && !cancelled) {
          setMessage(t("Autoguardado: {0} archivo(s).", [saved]));
        }
      })();
    }, delay);
    return () => {
      cancelled = true;
      window.clearInterval(handle);
    };
  }, [ready, settings.autosave, settings.autosaveDelayMs]);

  // Atajos de teclado.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setTabMenu(null);
        setGotoOpen(false);
        setQuick(null);
        setTabPick(false);
        setFind(null);
        return;
      }
      if (event.defaultPrevented) {
        return;
      }
      const action = resolveShortcut({
        key: event.key,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        shiftKey: event.shiftKey,
        altKey: event.altKey,
      });
      if (!action) {
        return;
      }
      switch (action) {
        case 'new':
          event.preventDefault();
          handleNew();
          break;
        case 'open':
          event.preventDefault();
          void handleOpen();
          break;
        case 'save':
          event.preventDefault();
          void handleSave(false);
          break;
        case 'saveAs':
          event.preventDefault();
          void handleSave(true);
          break;
        case 'saveAll':
          event.preventDefault();
          void handleSaveAll();
          break;
        case 'close':
          event.preventDefault();
          closeTab(activeIdRef.current);
          break;
        case 'find':
          event.preventDefault();
          openFind('quick');
          break;
        case 'replace':
          event.preventDefault();
          openFind('replace');
          break;
        case 'findNext':
          event.preventDefault();
          if (find && findMatchesList.length > 0) {
            navigateFind(false);
          } else {
            openFind('quick');
          }
          break;
        case 'findPrevious':
          event.preventDefault();
          if (find && findMatchesList.length > 0) {
            navigateFind(true);
          } else {
            openFind('quick');
          }
          break;
        case 'toggleBookmark':
          event.preventDefault();
          toggleBookmark();
          break;
        case 'nextBookmark':
          event.preventDefault();
          jumpBookmark(1);
          break;
        case 'prevBookmark':
          event.preventDefault();
          jumpBookmark(-1);
          break;
        case 'gotoLine':
          event.preventDefault();
          openGotoLine();
          break;
        case 'quickOpen':
          event.preventDefault();
          openQuickFiles();
          break;
        case 'commandPalette':
          event.preventDefault();
          openCommandPalette();
          break;
        case 'toggleSidebar':
          event.preventDefault();
          setSettings((current) => ({ ...current, showSidebar: !current.showSidebar }));
          break;
        case 'zoomIn':
          event.preventDefault();
          setSettings((current) => ({ ...current, editorFontSize: zoomFontSize(current.editorFontSize, 1) }));
          break;
        case 'zoomOut':
          event.preventDefault();
          setSettings((current) => ({ ...current, editorFontSize: zoomFontSize(current.editorFontSize, -1) }));
          break;
        case 'zoomReset':
          event.preventDefault();
          setSettings((current) => ({
            ...current,
            editorFontSize: clampFontSize(DEFAULT_SETTINGS.editorFontSize),
          }));
          break;
        case 'pastePlain':
          event.preventDefault();
          void pastePlain();
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    closeTab,
    find,
    findMatchesList,
    handleNew,
    handleOpen,
    handleSave,
    handleSaveAll,
    jumpBookmark,
    manager,
    navigateFind,
    openCommandPalette,
    openFind,
    openGotoLine,
    openQuickFiles,
    pastePlain,
    toggleBookmark,
  ]);

  useEffect(() => {
    const appWindow = getCurrentWindow();
    const update = () => {
      void appWindow
        .isMaximized()
        .then((value) => {
          setIsMaximized(value);
          window.document.documentElement.dataset.maximized = value ? 'true' : 'false';
        })
        .catch(() => undefined);
    };
    update();
    const unlistenPromise = appWindow.onResized(update);
    return () => {
      void unlistenPromise.then((unlisten) => unlisten()).catch(() => undefined);
    };
  }, []);

  const toggleSidePanelTab = useCallback(
    (tab: SidePanelTab) => {
      if (sidebarTab === tab && sideOpen) {
        setSideOpen(false);
        return;
      }
      setSidebarTab(tab);
      setSideOpen(true);
    },
    [sidebarTab, sideOpen, setSideOpen],
  );

  const openSidePanel = useCallback(
    (tab: SidePanelTab) => {
      updateSettings({ showSidebar: true });
      setSidebarTab(tab);
      setSideOpen(true);
    },
    [updateSettings],
  );

  const commands: (CommandItem & { run: () => void })[] = [
    { id: 'nuevo', label: t("Nuevo documento"), group: t("Archivo"), shortcut: 'Ctrl+N', run: () => handleNew() },
    { id: 'abrir', label: t("Abrir archivo…"), group: t("Archivo"), shortcut: 'Ctrl+O', run: () => void handleOpen() },
    { id: 'abrir-carpeta', label: t("Abrir carpeta…"), group: t("Archivo"), run: () => void pickWorkspace() },
    { id: 'guardar', label: t("Guardar"), group: t("Archivo"), shortcut: 'Ctrl+S', run: () => void handleSave(false) },
    { id: 'guardar-como', label: t("Guardar como…"), group: t("Archivo"), shortcut: 'Ctrl+Shift+S', run: () => void handleSave(true) },
    { id: 'guardar-todo', label: t("Guardar todo"), group: t("Archivo"), shortcut: 'Ctrl+Alt+S', run: () => void handleSaveAll() },
    { id: 'cerrar', label: t("Cerrar pestaña"), group: t("Archivo"), shortcut: 'Ctrl+W', run: () => closeTab(activeIdRef.current) },
    { id: 'cerrar-otras', label: t("Cerrar las demás pestañas"), group: t("Archivo"), run: () => closeOtherTabs(activeIdRef.current) },
    { id: 'cerrar-todas', label: t("Cerrar todas las pestañas"), group: t("Archivo"), run: () => closeAllTabs() },
    {
      id: 'fijar',
      label: activeTab?.pinned ? t("Desfijar pestaña") : t("Fijar pestaña"),
      group: t("Pestañas"),
      run: () => togglePinTab(activeIdRef.current),
    },
    { id: 'buscar', label: t("Buscar en el documento (Quick Find)"), group: t("Edición"), shortcut: 'Ctrl+F', run: () => openFind('quick') },
    { id: 'reemplazar', label: t("Buscar y reemplazar…"), group: t("Edición"), shortcut: 'Ctrl+H', run: () => openFind('replace') },
    { id: 'siguiente-coincidencia', label: t("Siguiente coincidencia"), group: t("Edición"), shortcut: 'F3', run: () => navigateFind(false) },
    { id: 'anterior-coincidencia', label: t("Coincidencia anterior"), group: t("Edición"), shortcut: 'Shift+F3', run: () => navigateFind(true) },
    { id: 'marcador', label: t("Alternar marcador en la línea"), group: t("Edición"), shortcut: 'Ctrl+F2', run: () => toggleBookmark() },
    { id: 'marcador-siguiente', label: t("Ir al marcador siguiente"), group: t("Navegación"), shortcut: 'F2', run: () => jumpBookmark(1) },
    { id: 'marcador-anterior', label: t("Ir al marcador anterior"), group: t("Navegación"), shortcut: 'Shift+F2', run: () => jumpBookmark(-1) },
    { id: 'columnas', label: columnMode ? t("Desactivar modo columna") : t("Activar modo columna (editar columnas)"), group: t("Edición"), run: () => toggleColumnMode() },
    { id: 'comparar-pestana', label: t("Comparar con otra pestaña…"), group: t("Archivo"), run: () => compareTabs() },
    { id: 'comparar-archivo', label: t("Comparar archivo activo con un archivo…"), group: t("Archivo"), run: () => void compareWithFile() },
    { id: 'comparar-dos', label: t("Comparar dos archivos…"), group: t("Archivo"), run: () => void compareTwoFiles() },
    { id: 'formatear', label: t("Formatear documento"), group: t("Edición"), run: () => void formatActive(false) },
    { id: 'formatear-seleccion', label: t("Formatear selección…"), group: t("Edición"), run: () => void formatActive(true) },
    { id: 'elegir-lenguaje', label: t("Elegir lenguaje para la selección…"), group: t("Edición"), run: () => openSelectionLanguagePicker() },
    { id: 'reconocer-formato', label: t("Reconocer lenguajes del documento"), group: t("Edición"), run: () => void recognizeDocumentSections() },
    {
      id: 'macro-grabar',
      label: recordingMacro ? t("Detener grabación de macro") : t("Grabar macro"),
      group: t("Edición"),
      run: () => toggleMacroRecording(),
    },
    { id: 'macros', label: 'Macros…', group: t("Edición"), run: () => setShowMacros(true) },
    { id: 'snippet', label: t("Insertar snippet…"), group: t("Edición"), run: () => setQuick({ mode: 'snippets' }) },
    { id: 'pegar-plano', label: t("Pegar como texto plano"), group: t("Edición"), shortcut: 'Ctrl+Shift+V', run: () => void pastePlain() },
    { id: 'pegar-formato', label: t("Pegar con formato (HTML a Markdown)"), group: t("Edición"), run: () => void pasteFormatted() },
    { id: 'tema-rapido', label: t("Cambiar entre tema claro y oscuro"), group: t("Ver"), run: () => selectTheme(quickToggleTheme(resolvedTheme, systemDark)) },
    { id: 'panel-preview', label: t("Panel: Vista previa Markdown"), group: t("Ver"), run: () => openSidePanel('preview') },
    { id: 'git', label: t("Actualizar estado de Git"), group: t("Archivo"), run: () => setDocRevision((value) => value + 1) },
    { id: 'exportar-ajustes', label: t("Exportar ajustes y temas…"), group: t("Archivo"), run: () => void exportSettingsFile() },
    { id: 'importar-ajustes', label: t("Importar ajustes y temas…"), group: t("Archivo"), run: () => void importSettingsFile() },
    { id: 'importar-notepadpp', label: t("Importar ajustes de Notepad++…"), group: t("Archivo"), run: () => void importNotepadppFile() },
    {
      id: 'autoguardado',
      label: settings.autosave ? t("Desactivar autoguardado") : t("Activar autoguardado"),
      group: t("Archivo"),
      run: () => updateSettings({ autosave: !settingsRef.current.autosave }),
    },
    { id: 'ir-linea', label: t("Ir a línea…"), group: t("Edición"), shortcut: 'Ctrl+G', run: () => openGotoLine() },
    { id: 'apertura-rapida', label: t("Apertura rápida de archivos…"), group: t("Navegación"), shortcut: 'Ctrl+P', run: () => openQuickFiles() },
    {
      id: 'panel',
      label: settings.showSidebar ? t("Ocultar panel lateral") : t("Mostrar panel lateral"),
      group: t("Ver"),
      shortcut: 'Ctrl+B',
      run: () => updateSettings({ showSidebar: !settingsRef.current.showSidebar }),
    },
    { id: 'explorador', label: t("Panel: Explorador"), group: t("Ver"), run: () => openSidePanel('explorer') },
    { id: 'panel-busqueda', label: t("Panel: Búsqueda en carpeta"), group: t("Ver"), run: () => openSidePanel('search') },
    { id: 'esquema', label: t("Panel: Esquema"), group: t("Ver"), run: () => openSidePanel('outline') },
    {
      id: 'minimapa',
      label: settings.minimap ? t("Ocultar minimapa") : t("Mostrar minimapa"),
      group: t("Ver"),
      run: () => updateSettings({ minimap: !settingsRef.current.minimap }),
    },
    {
      id: 'migas',
      label: settings.breadcrumb ? t("Ocultar barra de migas") : t("Mostrar barra de migas"),
      group: t("Ver"),
      run: () => updateSettings({ breadcrumb: !settingsRef.current.breadcrumb }),
    },
    {
      id: 'pares',
      label: settings.autoClosePairs ? t("Desactivar cierre automático de pares") : t("Activar cierre automático de pares"),
      group: t("Edición"),
      run: () => updateSettings({ autoClosePairs: !settingsRef.current.autoClosePairs }),
    },
    { id: 'dividir', label: split ? t("Quitar división del editor") : t("Dividir editor en dos paneles"), group: t("Ver"), run: () => setSplit((value) => !value) },
    { id: 'temas', label: t("Editor de temas…"), group: t("Ver"), run: () => setShowThemes((value) => !value) },
    { id: 'ajustes', label: t("Ajustes"), group: t("Ver"), run: () => setShowSettings((value) => !value) },
    { id: 'zoom-mas', label: t("Aumentar tamaño de fuente"), group: t("Ver"), shortcut: 'Ctrl+=', run: () => setSettings((current) => ({ ...current, editorFontSize: zoomFontSize(current.editorFontSize, 1) })) },
    { id: 'zoom-menos', label: t("Reducir tamaño de fuente"), group: t("Ver"), shortcut: 'Ctrl+-', run: () => setSettings((current) => ({ ...current, editorFontSize: zoomFontSize(current.editorFontSize, -1) })) },
    {
      id: 'buscar-actualizaciones',
      label: updateChecking ? t("Buscando actualizaciones…") : t("Buscar actualizaciones…"),
      group: t("Ayuda"),
      run: () => void runUpdateCheck(true),
    },
    { id: 'acerca', label: t("Acerca de NextPad…"), group: t("Ayuda"), run: () => setShowAbout(true) },
    { id: 'salir', label: t("Salir"), group: t("Archivo"), run: () => void handleCloseWindow() },
  ];

  const runCommand = (item: QuickItem) => {
    setQuick(null);
    commands.find((command) => command.id === item.id)?.run();
  };

  const activeDiagnostics = activeTab ? diagnostics[activeTab.id] ?? [] : [];
  const isCheckedLanguage = activeTab ? VALIDATED_LANGUAGES.has(activeTab.languageId) : false;
  const activeSegments = activeTab ? pathSegments(activeTab.path) : [];
  const previewHtml = useMemo(
    () =>
      activeTab && sidebarTab === 'preview' && settings.showSidebar && activeTab.languageId === 'markdown'
        ? renderMarkdown(manager.getText(activeTab.id))
        : '',
    [activeTab, sidebarTab, settings.showSidebar, docRevision, tabs, manager],
  );
  const orderedTabs = useMemo(() => pinnedFirst(tabs), [tabs]);

  const handleTitleBarAction = (action: 'minimize' | 'maximize' | 'close') => {
    const appWindow = getCurrentWindow();
    if (action === 'minimize') {
      void appWindow.minimize();
    } else if (action === 'maximize') {
      void appWindow.toggleMaximize();
    } else {
      void handleCloseWindow();
    }
  };

  const menuEntry = (id: string): MenuEntry => {
    const command = commands.find((item) => item.id === id);
    if (!command) {
      return { label: id, disabled: true };
    }
    return { label: command.label, shortcut: command.shortcut, run: command.run };
  };
  const menuSep: MenuEntry = { label: '', separator: true };
  const menus: MenuDef[] = [
    {
      id: 'archivo',
      label: t("Archivo"),
      items: [
        menuEntry('nuevo'),
        menuEntry('abrir'),
        menuEntry('abrir-carpeta'),
        menuSep,
        menuEntry('guardar'),
        menuEntry('guardar-como'),
        menuEntry('guardar-todo'),
        menuSep,
        menuEntry('comparar-pestana'),
        menuEntry('comparar-archivo'),
        menuEntry('comparar-dos'),
        menuSep,
        menuEntry('exportar-ajustes'),
        menuEntry('importar-ajustes'),
        menuEntry('importar-notepadpp'),
        menuSep,
        menuEntry('cerrar'),
        menuEntry('cerrar-otras'),
        menuEntry('cerrar-todas'),
        menuSep,
        menuEntry('salir'),
      ],
    },
    {
      id: 'edicion',
      label: t("Edición"),
      items: [
        menuEntry('buscar'),
        menuEntry('reemplazar'),
        menuEntry('siguiente-coincidencia'),
        menuEntry('anterior-coincidencia'),
        menuSep,
        menuEntry('pegar-plano'),
        menuEntry('pegar-formato'),
        menuEntry('snippet'),
        menuSep,
        menuEntry('columnas'),
        menuEntry('formatear'),
        menuEntry('formatear-seleccion'),
        menuEntry('elegir-lenguaje'),
        menuEntry('reconocer-formato'),
        menuSep,
        menuEntry('macro-grabar'),
        menuEntry('macros'),
        menuSep,
        menuEntry('marcador'),
        menuEntry('ir-linea'),
        menuEntry('marcador-siguiente'),
        menuEntry('marcador-anterior'),
      ],
    },
    {
      id: 'ver',
      label: t("Ver"),
      items: [
        menuEntry('panel'),
        menuEntry('explorador'),
        menuEntry('panel-busqueda'),
        menuEntry('esquema'),
        menuEntry('panel-preview'),
        menuSep,
        menuEntry('minimapa'),
        menuEntry('migas'),
        menuEntry('dividir'),
        menuSep,
        menuEntry('tema-rapido'),
        menuEntry('temas'),
        menuEntry('zoom-mas'),
        menuEntry('zoom-menos'),
        menuSep,
        menuEntry('apertura-rapida'),
        { label: t("Paleta de comandos…"), shortcut: 'Ctrl+Shift+P', run: openCommandPalette },
        menuEntry('ajustes'),
      ],
    },
    {
      id: 'recientes',
      label: t("Recientes"),
      items:
        recent.length > 0
          ? recent.map((path) => ({
              label: `${fileNameFromPath(path)} — ${path}`,
              run: () => handleOpenRecent(path),
            }))
          : [{ label: t("Sin archivos recientes"), disabled: true }],
    },
    {
      id: 'ayuda',
      label: t("Ayuda"),
      items: [menuEntry('buscar-actualizaciones'), menuEntry('acerca')],
    },
  ];

  return (
    <div className="app" aria-busy={busy}>
      <header
        className="titlebar"
        data-tauri-drag-region
        onDoubleClick={(event) => {
          if ((event.target as HTMLElement).closest('button')) {
            return;
          }
          handleTitleBarAction('maximize');
        }}
      >
        <div className="brand" data-tauri-drag-region>
          <span className="brand-mark" aria-hidden="true">
            N
          </span>
          <span className="brand-name" data-tauri-drag-region>
            NextPad
          </span>
        </div>
        <div className="doc-title" data-tauri-drag-region title={activeTab?.path || t(UNTITLED_TITLE)}>
          {activeTab?.dirty ? '• ' : ''}
          {fileName}
        </div>
        <div className="window-controls">
          <button
            type="button"
            className="window-button"
            aria-label={t("Minimizar")}
            title={t("Minimizar")}
            onClick={() => handleTitleBarAction('minimize')}
          >
            <svg viewBox="0 0 10 10" aria-hidden="true">
              <path d="M0 5h10" />
            </svg>
          </button>
          <button
            type="button"
            className="window-button"
            aria-label={isMaximized ? t("Restaurar") : t("Maximizar")}
            title={isMaximized ? t("Restaurar") : t("Maximizar")}
            onClick={() => handleTitleBarAction('maximize')}
          >
            {isMaximized ? (
              <svg viewBox="0 0 10 10" aria-hidden="true">
                <path d="M2.5 2.5h5v5h-5zM0.8 7.2V0.8h6.4" fill="none" />
              </svg>
            ) : (
              <svg viewBox="0 0 10 10" aria-hidden="true">
                <path d="M0.5 0.5h9v9h-9z" fill="none" />
              </svg>
            )}
          </button>
          <button
            type="button"
            className="window-button close"
            aria-label={t("Cerrar")}
            title={t("Cerrar")}
            onClick={() => handleTitleBarAction('close')}
          >
            <svg viewBox="0 0 10 10" aria-hidden="true">
              <path d="M0.5 0.5l9 9M9.5 0.5l-9 9" />
            </svg>
          </button>
        </div>
      </header>

      <MenuBar menus={menus} />

      <QuickToolbar
        canSave={Boolean(activeTab)}
        canSaveAll={tabs.length > 0}
        sidebarVisible={settings.showSidebar}
        onNew={() => handleNew()}
        onOpen={() => void handleOpen()}
        onSave={() => void handleSave(false)}
        onSaveAll={() => void handleSaveAll()}
        onFind={() => openFind('quick')}
        onToggleSidebar={() => updateSettings({ showSidebar: !settingsRef.current.showSidebar })}
        onSettings={() => setShowSettings((open) => !open)}
      />

      {updateInfo && !updateDismissed && (
        <div className="update-banner" role="status" aria-live="polite">
          <span className="update-text">
            {updateInstalling
              ? t("Instalando NextPad {0}…", [updateInfo.version])
              : t("Nueva versión disponible: {0} (tienes {1}).", [updateInfo.version, updateInfo.currentVersion])}
          </span>
          {updateInstalling ? (
            <div className="update-progress" aria-label={t("Progreso de la actualización")}>
              <div className="update-progress-track">
                <div
                  className="update-progress-bar"
                  style={{ width: `${updatePercent ?? 0}%` }}
                />
              </div>
              <span>{updatePercent === null ? t("Preparando…") : `${updatePercent} %`}</span>
            </div>
          ) : (
            <div className="update-actions">
              <button type="button" className="primary" onClick={() => void startUpdate()}>
                {t("Actualizar ahora")}
              </button>
              <button type="button" onClick={() => setUpdateDismissed(true)}>
                {t("Más tarde")}
              </button>
            </div>
          )}
        </div>
      )}

      {showSettings && (
        <section className="settings-panel" aria-label={t("Ajustes")}>
          <header className="settings-header">
            <strong className="settings-title">{t("Ajustes")}</strong>
            <div className="settings-tabs" role="tablist" aria-label={t("Secciones de ajustes")}>
              {(
                [
                  ['apariencia', t("Apariencia")],
                  ['editor', t("Editor")],
                  ['formato', t("Formateo")],
                  ['snippets', 'Snippets'],
                  ['datos', t("Datos y temas")],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={settingsSection === id}
                  className={`settings-tab ${settingsSection === id ? 'active' : ''}`}
                  onClick={() => setSettingsSection(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="settings-close"
              aria-label={t("Cerrar ajustes")}
              title={t("Cerrar ajustes")}
              onClick={() => setShowSettings(false)}
            >
              ×
            </button>
          </header>
          <div className="settings-body">
            {settingsSection === 'apariencia' && (
              <div className="settings-grid">
                <fieldset className="settings-group">
                  <legend>{t("Idioma")}</legend>
                  <label>
                    {t("Idioma de la interfaz")}
                    <select
                      value={settings.language}
                      onChange={(event) => updateSettings({ language: event.target.value })}
                    >
                      <option value="es">Español</option>
                      <option value="en">English</option>
                    </select>
                  </label>
                </fieldset>
                <fieldset className="settings-group">
                  <legend>{t("Tema y tipografía")}</legend>
                  <label>
                    {t("Tema")}
                    <select value={activeTheme.id} onChange={(event) => selectTheme(event.target.value)}>
                      {themes.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.builtin ? t(item.name) : item.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t("Fuente")}
                    <input
                      type="text"
                      value={settings.editorFont}
                      onChange={(event) => updateSettings({ editorFont: event.target.value })}
                    />
                  </label>
                  <label>
                    {t("Tamaño")}
                    <input
                      type="number"
                      min={8}
                      max={48}
                      value={settings.editorFontSize}
                      onChange={(event) =>
                        updateSettings({
                          editorFontSize: Number(event.target.value) || DEFAULT_SETTINGS.editorFontSize,
                        })
                      }
                    />
                  </label>
                </fieldset>
                <fieldset className="settings-group">
                  <legend>{t("Editor")}</legend>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={settings.wordWrap}
                      onChange={(event) => updateSettings({ wordWrap: event.target.checked })}
                    />
                    {t("Ajustar líneas")}
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={settings.showWhitespace}
                      onChange={(event) => updateSettings({ showWhitespace: event.target.checked })}
                    />
                    {t("Espacios visibles")}
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={settings.indentGuides}
                      onChange={(event) => updateSettings({ indentGuides: event.target.checked })}
                    />
                    {t("Guías de indentación")}
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={settings.showStatusBar}
                      onChange={(event) => updateSettings({ showStatusBar: event.target.checked })}
                    />
                    {t("Barra de estado")}
                  </label>
                </fieldset>
                <fieldset className="settings-group">
                  <legend>{t("Paneles")}</legend>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={settings.showSidebar}
                      onChange={(event) => updateSettings({ showSidebar: event.target.checked })}
                    />
                    {t("Panel lateral")}
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={settings.minimap}
                      onChange={(event) => updateSettings({ minimap: event.target.checked })}
                    />
                    {t("Minimapa")}
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={settings.breadcrumb}
                      onChange={(event) => updateSettings({ breadcrumb: event.target.checked })}
                    />
                    {t("Barra de migas")}
                  </label>
                </fieldset>
              </div>
            )}
            {settingsSection === 'editor' && (
              <div className="settings-grid">
                <fieldset className="settings-group">
                  <legend>{t("Edición")}</legend>
                  <label>
                    {t("Tabulación")}
                    <input
                      type="number"
                      min={1}
                      max={16}
                      value={settings.tabSize}
                      onChange={(event) =>
                        updateSettings({ tabSize: Number(event.target.value) || DEFAULT_SETTINGS.tabSize })
                      }
                    />
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={settings.autoClosePairs}
                      onChange={(event) => updateSettings({ autoClosePairs: event.target.checked })}
                    />
                    {t("Cierre automático de pares")}
                  </label>
                  <label className="check">
                    <input type="checkbox" checked={columnMode} onChange={toggleColumnMode} />
                    {t("Modo columna (editar columnas)")}
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={settings.editorConfig}
                      onChange={(event) => updateSettings({ editorConfig: event.target.checked })}
                    />
                    {t("EditorConfig y detectar indentación al abrir")}
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={settings.spellcheck}
                      onChange={(event) => updateSettings({ spellcheck: event.target.checked })}
                    />
                    {t("Corrector ortográfico (texto plano y Markdown)")}
                  </label>
                </fieldset>
                <fieldset className="settings-group">
                  <legend>{t("Sesión y guardado")}</legend>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={settings.restoreSession}
                      onChange={(event) => updateSettings({ restoreSession: event.target.checked })}
                    />
                    {t("Restaurar sesión al iniciar")}
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={settings.autosave}
                      onChange={(event) => updateSettings({ autosave: event.target.checked })}
                    />
                    {t("Autoguardado")}
                  </label>
                  <label>
                    {t("Autoguardado (segundos)")}
                    <input
                      type="number"
                      min={1}
                      max={3600}
                      value={Math.max(1, Math.round(settings.autosaveDelayMs / 1000))}
                      onChange={(event) => {
                        const seconds = Number(event.target.value) || 30;
                        updateSettings({
                          autosaveDelayMs: Math.max(1, Math.min(3600, Math.round(seconds))) * 1000,
                        });
                      }}
                    />
                  </label>
                </fieldset>
              </div>
            )}
            {settingsSection === 'formato' && (
              <div className="settings-grid single">
                <fieldset className="settings-group settings-group-wide">
                  <legend>{t("Formateo automático")}</legend>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={settings.formatOnSave}
                      onChange={(event) => updateSettings({ formatOnSave: event.target.checked })}
                    />
                    {t("Formatear al guardar")}
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={settings.formatOnOpen}
                      onChange={(event) => updateSettings({ formatOnOpen: event.target.checked })}
                    />
                    {t("Formatear al abrir (en memoria)")}
                  </label>
                  <p className="settings-help">
                    {t("El formateo usa la herramienta externa del lenguaje elegido para el documento. Elige el lenguaje en la barra de estado.")}
                  </p>
                </fieldset>
                <fieldset className="settings-group settings-group-wide">
                  <legend>{t("Reconocimiento automático de lenguajes")}</legend>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={settings.autoDetectLanguage}
                      onChange={(event) => updateSettings({ autoDetectLanguage: event.target.checked })}
                    />
                    {t("Reconocer lenguajes automáticamente al abrir y al pegar")}
                  </label>
                  <label>
                    {t("Límite de tamaño para reconocer lenguajes (KB)")}
                    <input
                      type="number"
                      min={16}
                      max={16384}
                      value={settings.autoDetectMaxKb}
                      onChange={(event) =>
                        updateSettings({
                          autoDetectMaxKb: Math.max(
                            16,
                            Math.min(16384, Number(event.target.value) || DEFAULT_SETTINGS.autoDetectMaxKb),
                          ),
                        })
                      }
                    />
                  </label>
                  <p className="settings-help">
                    {t("En archivos de texto la app reconoce cada sección y le aplica los colores de su lenguaje. Al pegar texto reconocido te ofrece aplicar formato y colores. Si el archivo tiene varios lenguajes, al guardarlo puedes separarlo en un archivo por lenguaje.")}
                  </p>
                </fieldset>
                <fieldset className="settings-group settings-group-wide">
                  <legend>{t("Rutas de formateadores (vacío = buscar en PATH)")}</legend>
                  <div className="settings-formatters">
                    {FORMATTERS.map((def) => (
                      <label key={def.id} className="formatter-path">
                        {def.name}
                        <input
                          type="text"
                          value={settings.formatterPaths[def.id] ?? ''}
                          placeholder={t("Ruta de {0}", [def.executables[0]])}
                          onChange={(event) => {
                            const value = event.target.value;
                            const next = { ...settingsRef.current.formatterPaths };
                            if (value.trim()) {
                              next[def.id] = value;
                            } else {
                              delete next[def.id];
                            }
                            updateSettings({ formatterPaths: next });
                          }}
                        />
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>
            )}
            {settingsSection === 'snippets' && (
              <div className="settings-grid single">
                <fieldset className="settings-group settings-group-wide">
                  <legend>Snippets</legend>
                  <p className="settings-help">
                    {t("Se expanden con Tab. Variables: ${cursor}, ${date}, ${time} y ${datetime}.")}
                  </p>
                  <div className="settings-snippets">
                    {settings.snippets.map((snippet, index) => (
                      <div key={index} className="snippet-row">
                        <input
                          type="text"
                          aria-label={t("Disparador del snippet {0}", [index + 1])}
                          placeholder={t("Disparador")}
                          value={snippet.trigger}
                          onChange={(event) => {
                            const next = settings.snippets.map((item, position) =>
                              position === index ? { ...item, trigger: event.target.value } : item,
                            );
                            updateSettings({ snippets: next });
                          }}
                        />
                        <input
                          type="text"
                          aria-label={t("Nombre del snippet {0}", [index + 1])}
                          placeholder={t("Nombre")}
                          value={snippet.name}
                          onChange={(event) => {
                            const next = settings.snippets.map((item, position) =>
                              position === index ? { ...item, name: event.target.value } : item,
                            );
                            updateSettings({ snippets: next });
                          }}
                        />
                        <textarea
                          aria-label={t("Texto del snippet {0}", [index + 1])}
                          placeholder={t("Texto que se inserta")}
                          rows={2}
                          value={snippet.body}
                          onChange={(event) => {
                            const next = settings.snippets.map((item, position) =>
                              position === index ? { ...item, body: event.target.value } : item,
                            );
                            updateSettings({ snippets: next });
                          }}
                        />
                        <button
                          type="button"
                          aria-label={t("Quitar snippet {0}", [index + 1])}
                          title={t("Quitar snippet")}
                          onClick={() =>
                            updateSettings({
                              snippets: settings.snippets.filter((_item, position) => position !== index),
                            })
                          }
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      disabled={settings.snippets.length >= 100}
                      onClick={() =>
                        updateSettings({
                          snippets: [...settings.snippets, { name: '', trigger: '', body: '' } satisfies Snippet],
                        })
                      }
                    >
                      {t("Añadir snippet")}
                    </button>
                  </div>
                </fieldset>
              </div>
            )}
            {settingsSection === 'datos' && (
              <div className="settings-grid">
                <fieldset className="settings-group">
                  <legend>{t("Exportar e importar")}</legend>
                  <p className="settings-help">
                    {t("Exporta ajustes y temas a un archivo, o impórtalos desde NextPad o Notepad++.")}
                  </p>
                  <div className="settings-portability">
                    <button type="button" onClick={() => void exportSettingsFile()}>
                      {t("Exportar ajustes…")}
                    </button>
                    <button type="button" onClick={() => void importSettingsFile()}>
                      {t("Importar ajustes…")}
                    </button>
                    <button type="button" onClick={() => void importNotepadppFile()}>
                      {t("Importar Notepad++…")}
                    </button>
                  </div>
                </fieldset>
                <fieldset className="settings-group">
                  <legend>{t("Datos locales")}</legend>
                  <button
                    type="button"
                    disabled={recent.length === 0}
                    onClick={() => {
                      void clearRecent()
                        .then(() => setRecent([]))
                        .catch(reportError);
                    }}
                  >
                    {t("Borrar recientes")}
                  </button>
                  {info && (
                    <span className="settings-info">
                      {t("Datos:")} {info.configDir}
                      {info.portable ? t(" (modo portátil)") : ''}
                    </span>
                  )}
                </fieldset>
              </div>
            )}
          </div>
        </section>
      )}

      {message && (
        <div className="message" role="status" aria-live="polite">
          <span>{message}</span>
          <button type="button" aria-label={t("Cerrar aviso")} onClick={() => setMessage(null)}>
            ×
          </button>
        </div>
      )}

      <div className="tabs-bar">
        <div className="tabs-scroll" role="tablist" aria-label={t("Documentos")}>
        {orderedTabs.map((tab) => (
          <div
            key={tab.id}
            role="tab"
            aria-selected={tab.id === activeTab?.id}
            className={`tab ${tab.id === activeTab?.id ? 'active' : ''} ${tab.pinned ? 'pinned' : ''}`}
            title={tab.path || t(UNTITLED_TITLE)}
            onClick={() => setActiveId(tab.id)}
            onContextMenu={(event) => handleTabContextMenu(event, tab.id)}
            onMouseDown={(event) => {
              if (event.button === 1 && !tab.pinned) {
                event.preventDefault();
                closeTab(tab.id);
              }
            }}
          >
            {tab.pinned && (
              <span className="tab-pin" title={t("Pestaña fijada")} aria-label={t("Fijada")}>
                ⚑
              </span>
            )}
            <span className="tab-title">
              {tab.dirty ? '• ' : ''}
              {fileNameFromPath(tab.path || null)}
            </span>
            {!tab.pinned && (
              <button
                type="button"
                className="tab-close"
                aria-label={t("Cerrar {0}", [fileNameFromPath(tab.path || null)])}
                title={t("Cerrar pestaña (Ctrl+W)")}
                onClick={(event) => {
                  event.stopPropagation();
                  closeTab(tab.id);
                }}
              >
                ×
              </button>
            )}
          </div>
        ))}
        </div>
        <button
          type="button"
          className="tab-add"
          title={t("Nueva pestaña (Ctrl+N)")}
          aria-label={t("Nueva pestaña")}
          onClick={() => handleNew()}
        >
          +
        </button>
      </div>

      <div className="workspace">
        {settings.showSidebar && (
          <SidePanel
            tab={sidebarTab}
            open={sideOpen}
            onToggleTab={toggleSidePanelTab}
            onClose={() => setSideOpen(false)}
            width={settings.sidebarWidth}
            onResizeStart={startSidebarResize}
            workspace={settings.workspace}
            tree={tree}
            treeLoading={treeLoading}
            expanded={expanded}
            onToggle={toggleExpanded}
            onPickFolder={() => void pickWorkspace()}
            onRefresh={() => void loadTree(settings.workspace)}
            onOpenFile={(path) => void openPathsSafe([path])}
            searchQuery={searchQuery}
            onSearchQuery={setSearchQuery}
            searchCase={searchCase}
            onSearchCase={setSearchCase}
            searchScope={searchScope}
            onSearchScope={setSearchScope}
            searchRegex={searchRegex}
            onSearchRegex={setSearchRegex}
            searchWholeWord={searchWholeWord}
            onSearchWholeWord={setSearchWholeWord}
            searchExtensions={searchExtensions}
            onSearchExtensions={setSearchExtensions}
            onSearch={() => void runFolderSearch()}
            searching={searching}
            searchHits={searchHits}
            onOpenHit={openSearchHit}
            outline={outline}
            onGoToLine={(line) => activeTab && manager.gotoLine(activeTab.id, line)}
            hasDocument={Boolean(activeTab)}
            previewHtml={previewHtml}
            previewAvailable={activeTab?.languageId === 'markdown'}
          />
        )}
        <div className="editor-column">
          {settings.breadcrumb && activeTab && (
            <nav className="breadcrumb" aria-label={t("Ruta del documento")}>
              {activeSegments.length === 0 && <span className="crumb current">{t("Sin título")}</span>}
              {activeSegments.map((segment, index) => (
                <Fragment key={`${segment.path}-${index}`}>
                  {index > 0 && (
                    <span className="crumb-sep" aria-hidden="true">
                      ›
                    </span>
                  )}
                  <button
                    type="button"
                    className={`crumb ${segment.kind} ${index === activeSegments.length - 1 ? 'current' : ''}`}
                    title={segment.kind === 'file' ? segment.path : t("Abrir archivos de {0} (Ctrl+P)", [segment.path])}
                    onClick={() =>
                      segment.kind === 'file' ? manager.focus(activeTab.id) : openQuickFiles('', segment.path)
                    }
                  >
                    {segment.label}
                  </button>
                </Fragment>
              ))}
              <span className="spacer" />
              {isCheckedLanguage && (
                <span className={`crumb-validation ${activeDiagnostics.length > 0 ? 'error' : 'ok'}`}>
                  {activeDiagnostics.length > 0
                    ? t("{0} problema(s)", [activeDiagnostics.length])
                    : t("Validación correcta")}
                </span>
              )}
              <span className="crumb-lang">
                {activeTab.languageId === 'text' ? t("Texto plano") : activeLanguage.name}
              </span>
            </nav>
          )}
          {find && (
            <FindReplaceBar
              mode={find.mode}
              query={find.query}
              replacement={find.replacement}
              caseSensitive={find.caseSensitive}
              regex={find.regex}
              wholeWord={find.wholeWord}
              selectionOnly={find.selectionOnly}
              wrap={find.wrap}
              backwards={find.backwards}
              count={findMatchesList.length}
              index={findIndex < 0 ? 0 : findIndex}
              error={compiledFind.error}
              hasWorkspace={Boolean(settings.workspace)}
              onChange={changeFind}
              onPrev={() => navigateFind(true)}
              onNext={() => navigateFind(false)}
              onReplace={replaceCurrent}
              onReplaceAll={replaceAll}
              onReplaceTabs={replaceInTabs}
              onReplaceFolder={replaceInFolder}
              onExpand={() => openFind('replace')}
              onClose={closeFind}
            />
          )}
          <main className={`editor-surface ${split ? 'split' : ''}`} style={surfaceStyle}>
            {activeTab && (
              <EditorPane manager={manager} tabId={activeTab.id} label={t("Texto del documento")} />
            )}
            {activeTab && split && (
              <EditorPane manager={manager} tabId={activeTab.id} label={t("Segundo panel del mismo documento")} />
            )}
            {dragging && <div className="drop-overlay">{t("Soltar archivos para abrir")}</div>}
          </main>
        </div>
      </div>

      {settings.showStatusBar && activeTab && (
        <footer className="statusbar">
          <span>{activeTab.dirty ? t("Modificado") : t("Listo")}</span>
          {recordingMacro && (
            <span className="macro-recording" title={t("Grabando macro")}>
              {t("● Grabando macro")}
            </span>
          )}
          {activeTab.readonly && <span className="readonly-badge">{t("Solo lectura")}</span>}
          {(bookmarks[activeTab.id] ?? []).length > 0 && (
            <span className="bookmark-count" title={t("Marcadores en este documento")}>
              ⚑ {(bookmarks[activeTab.id] ?? []).length}
            </span>
          )}
          <span className="spacer" />
          <select
            className="status-select status-language"
            aria-label={t("Lenguaje del documento")}
            title={t("Lenguaje del documento")}
            value={activeTab.languageId}
            onChange={(event) => changeLanguage(activeTab.id, event.target.value)}
          >
            {allLanguagesList().map((language) => (
              <option key={language.id} value={language.id}>
                {language.id === 'text' ? t("Texto plano") : language.name}
              </option>
            ))}
          </select>
          {isCheckedLanguage && (
            <span
              className={`status-diagnostics ${activeDiagnostics.length > 0 ? 'error' : 'ok'}`}
              title={activeDiagnostics[0]?.message ?? t("Sin errores de sintaxis")}
            >
              {activeDiagnostics.length > 0 ? t("⚠ {0} error(es)", [activeDiagnostics.length]) : t("✓ Válido")}
            </span>
          )}
          <button
            type="button"
            className="status-button theme-toggle"
            aria-label={t("Cambiar entre tema claro y oscuro")}
            title={t("Cambiar entre tema claro y oscuro")}
            onClick={() => selectTheme(quickToggleTheme(resolvedTheme, systemDark))}
          >
            {resolvedTheme.base === 'dark' ? '☀' : '🌙'}
          </button>
          <span>
            {t("Longitud:")} {activeTab.length} {t("· Líneas:")} {activeTab.lines}
          </span>
          <span>
            {t("Selección:")} {activeTab.selected}
          </span>
          {gitInfo && (
            <span className="status-git" title={t("Estado del repositorio Git")}>
              {gitSummary(gitInfo)}
            </span>
          )}
          <span>
            Ln {activeTab.cursor.line}, Col {activeTab.cursor.column}
          </span>
          {activeTab.indent && (
            <span
              className="status-indent"
              title={
                activeTab.indent.source === 'editorconfig'
                  ? t("Indentación definida por EditorConfig")
                  : t("Indentación detectada en el archivo")
              }
            >
              {activeTab.indent.style === 'tab' ? 'Tabs' : t("Espacios")}: {activeTab.indent.size}
            </span>
          )}
          <select
            className="status-select"
            aria-label={t("Fin de línea")}
            title={t("Fin de línea")}
            value={activeTab.eol}
            onChange={(event) => handleEolChange(event.target.value as Eol)}
          >
            <option value={'\n'}>LF</option>
            <option value={'\r\n'}>CRLF</option>
            <option value={'\r'}>CR</option>
          </select>
          {activeTab.mixedEol && (
            <span title={t("El archivo original mezclaba fines de línea")}>{t("(mixto)")}</span>
          )}
          <span>{encodingLabel(activeTab.encoding, activeTab.bom)}</span>
          <button
            type="button"
            className="status-button"
            title={t("Insertar / Sobrescribir (Insert)")}
            onClick={() => manager.toggleOverwrite(activeTab.id)}
          >
            {activeTab.overwrite ? 'SOBR' : 'INS'}
          </button>
        </footer>
      )}

      {showThemes && (
        <ThemeEditor
          theme={activeTheme}
          themes={themes}
          systemDark={systemDark}
          onSelect={selectTheme}
          onUpdate={updateTheme}
          onCreate={createTheme}
          onDelete={removeTheme}
          onImport={() => void importThemes()}
          onExport={(theme) => void exportTheme(theme)}
          onClose={() => setShowThemes(false)}
        />
      )}

      {tabMenu && (
        <div
          className="context-menu"
          role="menu"
          style={{ left: tabMenu.x, top: tabMenu.y }}
          onMouseDown={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setTabMenu(null);
              togglePinTab(tabMenu.tabId);
            }}
          >
            {tabsRef.current.find((tab) => tab.id === tabMenu.tabId)?.pinned ? t("Desfijar pestaña") : t("Fijar pestaña")}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setTabMenu(null);
              closeTab(tabMenu.tabId);
            }}
          >
            {t("Cerrar")}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setTabMenu(null);
              closeOtherTabs(tabMenu.tabId);
            }}
          >
            {t("Cerrar las demás")}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setTabMenu(null);
              closeAllTabs();
            }}
          >
            {t("Cerrar todas")}
          </button>
        </div>
      )}

      {gotoOpen && (
        <Dialog title={t("Ir a línea")} width={320} onClose={() => setGotoOpen(false)}>
          <form className="dialog-form" onSubmit={submitGotoLine}>
            <label>
              {t("Ir a línea (1 –")} {activeTab?.lines ?? 1})
              <input
                autoFocus
                type="text"
                inputMode="numeric"
                value={gotoValue}
                onChange={(event) => setGotoValue(event.target.value)}
              />
            </label>
            <div className="dialog-actions">
              <button type="button" onClick={() => setGotoOpen(false)}>
                {t("Cancelar")}
              </button>
              <button type="submit" className="primary">
                {t("Ir")}
              </button>
            </div>
          </form>
        </Dialog>
      )}

      {editorMenu && (() => {
        const menuTabId = editorMenu.tabId;
        const range = manager.getSelectionRange(menuTabId);
        const close = () => setEditorMenu(null);
        const copySelection = async (cut: boolean) => {
          if (!range || range.to <= range.from) {
            return;
          }
          try {
            await navigator.clipboard.writeText(manager.getSelectedText(menuTabId));
            if (cut) {
              manager.insertAtSelection(menuTabId, '');
            }
          } catch {
            setMessage(t("No se pudo acceder al portapapeles."));
          }
        };
        const pasteFromClipboard = async () => {
          try {
            const clip = await navigator.clipboard.readText();
            if (clip) {
              manager.insertAtSelection(menuTabId, clip);
            }
          } catch {
            setMessage(t("No se pudo leer el portapapeles."));
          }
        };
        return (
          <div
            className="context-menu"
            role="menu"
            style={{ left: editorMenu.x, top: editorMenu.y }}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button type="button" role="menuitem" disabled={!range} onClick={() => { close(); void copySelection(false); }}>
              {t("Copiar")}
            </button>
            <button type="button" role="menuitem" disabled={!range} onClick={() => { close(); void copySelection(true); }}>
              {t("Cortar")}
            </button>
            <button type="button" role="menuitem" onClick={() => { close(); void pasteFromClipboard(); }}>
              {t("Pegar")}
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={!range}
              onClick={() => {
                close();
                void formatActive(true);
              }}
            >
              {t("Formatear selección…")}
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={!range}
              onClick={() => {
                close();
                if (range) {
                  void recognizeSelection(menuTabId, range.from, range.to);
                }
              }}
            >
              {t("Reconocer formato de la selección")}
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={!range}
              onClick={() => {
                close();
                openSelectionLanguagePicker();
              }}
            >
              {t("Elegir lenguaje para la selección…")}
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={!range}
              onClick={() => {
                close();
                if (range) {
                  manager.clearSectionsRange(menuTabId, range.from, range.to);
                  setMessage(t("Formato de color quitado de la selección."));
                }
              }}
            >
              {t("Quitar formato de la selección")}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                close();
                void recognizeDocumentSections();
              }}
            >
              {t("Reconocer lenguajes del documento")}
            </button>
          </div>
        );
      })()}

      {langPick && (
        <Dialog
          title={langPick.title}
          width={420}
          onClose={() => setLangPick(null)}
          footer={
            <>
              <button type="button" onClick={() => setLangPick(null)}>
                {t("Cancelar")}
              </button>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  const action = langPick.onApply;
                  const value = langPickValue;
                  setLangPick(null);
                  void action(value);
                }}
              >
                {t("Aplicar")}
              </button>
            </>
          }
        >
          <div className="dialog-form">
            <p className="dialog-message">{langPick.message}</p>
            <label>
              {t("Lenguaje")}
              <select value={langPickValue} onChange={(event) => setLangPickValue(event.target.value)}>
                {allLanguagesList()
                  .filter((language) => language.id !== 'text')
                  .map((language) => (
                    <option key={language.id} value={language.id}>
                      {language.name}
                    </option>
                  ))}
              </select>
            </label>
          </div>
        </Dialog>
      )}

      {pastePrompt && (
        <Dialog
          title={t("Lenguaje reconocido")}
          width={420}
          onClose={() => setPastePrompt(null)}
          footer={
            <>
              <button type="button" onClick={() => setPastePrompt(null)}>
                {t("Dejar como texto")}
              </button>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  const prompt = pastePrompt;
                  const languageId = pasteChoose;
                  setPastePrompt(null);
                  void applyLanguageToRange(prompt.tabId, languageId, prompt.from, prompt.to, true);
                }}
              >
                {t("Aplicar formato y colores")}
              </button>
            </>
          }
        >
          <div className="dialog-form">
            <p className="dialog-message">
              {t("Se reconoció {0} en el texto pegado. ¿Aplicar formato y colores?", [
                getLanguage(pastePrompt.languageId).name,
              ])}
            </p>
            <label>
              {t("Lenguaje")}
              <select value={pasteChoose} onChange={(event) => setPasteChoose(event.target.value)}>
                {allLanguagesList()
                  .filter((language) => language.id !== 'text')
                  .map((language) => (
                    <option key={language.id} value={language.id}>
                      {language.name}
                    </option>
                  ))}
              </select>
            </label>
          </div>
        </Dialog>
      )}

      {choice && (
        <Dialog
          title={choice.title}
          width={440}
          onClose={() => answerChoice(null)}
          footer={
            <>
              <button type="button" onClick={() => answerChoice(null)}>
                {t("Cancelar")}
              </button>
              {choice.options.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className="primary"
                  onClick={() => answerChoice(option.id)}
                >
                  {option.label}
                </button>
              ))}
            </>
          }
        >
          <p className="dialog-message">{choice.message}</p>
        </Dialog>
      )}

      {confirmState && (
        <Dialog
          title={confirmState.title}
          width={360}
          onClose={() => setConfirmState(null)}
          footer={
            <>
              <button type="button" onClick={() => setConfirmState(null)}>
                {t("Cancelar")}
              </button>
              <button
                type="button"
                className="danger"
                onClick={() => {
                  const action = confirmState.onConfirm;
                  setConfirmState(null);
                  action();
                }}
              >
                {confirmState.confirmLabel}
              </button>
            </>
          }
        >
          <p className="dialog-message">{confirmState.message}</p>
        </Dialog>
      )}

      {showAbout && (
        <Dialog
          title={t("Acerca de NextPad")}
          width={400}
          onClose={() => setShowAbout(false)}
          footer={
            <button type="button" className="primary" onClick={() => setShowAbout(false)}>
              {t("Cerrar")}
            </button>
          }
        >
          <div className="about">
            <div className="about-brand">
              <span className="brand-mark" aria-hidden="true">
                N
              </span>
              <div>
                <strong>NextPad {info?.version ?? '0.8.0'}</strong>
                <span>{t("Actualización automática y barra de accesos rápidos")}</span>
              </div>
            </div>
            <p>
              {t("Bloc de notas y editor de código para Windows, hecho con Tauri 2, React, Rust y CodeMirror 6. Licencia GPL-3.0-or-later. Incluye datos de lenguajes derivados de NotepadNext.")}
            </p>
            {info && (
              <p className="about-info">
                {t("Datos:")} {info.configDir}
                {info.portable ? t(" (modo portátil)") : ''}
              </p>
            )}
          </div>
        </Dialog>
      )}

      {quick?.mode === 'files' && (
        <QuickOpen
          key={`files-${quick.initial ?? ''}`}
          title={t("Apertura rápida")}
          placeholder={t("Escribe el nombre de un archivo (Ctrl+P)…")}
          initialQuery={quick.initial ?? ''}
          load={loadQuickFiles}
          emptyText={
            settings.workspace
              ? t("Sin archivos que coincidan.")
              : t("Sin carpeta abierta: solo se muestran los archivos recientes. Abre una carpeta para indexar todos sus archivos.")
          }
          onPick={(item) => {
            setQuick(null);
            void openPathsSafe([item.id]);
          }}
          onClose={() => setQuick(null)}
        />
      )}

      {tabPick && (
        <QuickOpen
          key="compare-tabs"
          title={t("Comparar con otra pestaña")}
          placeholder={t("Elige la pestaña con la que comparar…")}
          items={tabsRef.current
            .filter((tab) => tab.id !== activeIdRef.current)
            .map((tab) => ({
              id: tab.id,
              label: fileNameFromPath(tab.path || null),
              detail: tab.path || t("Sin título"),
            }))}
          emptyText={t("No hay otras pestañas abiertas.")}
          onPick={(item) => {
            setTabPick(false);
            openTabDiff(item.id);
          }}
          onClose={() => setTabPick(false)}
        />
      )}

      {diff && (
        <DiffView
          leftTitle={diff.leftTitle}
          rightTitle={diff.rightTitle}
          leftText={diff.leftText}
          rightText={diff.rightText}
          onClose={() => setDiff(null)}
        />
      )}

      {showMacros && (
        <MacrosDialog
          macros={macros}
          recording={recordingMacro}
          onRecord={startMacro}
          onStopRecord={stopMacro}
          onPlay={playMacro}
          onChange={updateMacros}
          onExport={() => void exportMacrosJson()}
          onImport={() => void importMacrosJson()}
          onClose={() => setShowMacros(false)}
        />
      )}

      {quick?.mode === 'snippets' && (
        <QuickOpen
          key="snippets"
          title={t("Insertar snippet")}
          placeholder={t("Escribe el disparador o nombre del snippet…")}
          items={sanitizeSnippets(settings.snippets).map((snippet) => ({
            id: snippet.trigger,
            label: snippet.trigger,
            detail: snippet.name,
          }))}
          emptyText={t("No hay snippets válidos. Añádelos en Ajustes.")}
          onPick={(item) => {
            setQuick(null);
            insertSnippet(item.id);
          }}
          onClose={() => setQuick(null)}
        />
      )}

      {quick?.mode === 'commands' && (
        <QuickOpen
          key="commands"
          title={t("Paleta de comandos")}
          placeholder={t("Escribe un comando (Ctrl+Shift+P)…")}
          items={filterCommands(commands, '').map((command) => ({
            id: command.id,
            label: command.label,
            group: command.group,
            shortcut: command.shortcut,
          }))}
          emptyText={t("Sin comandos que coincidan.")}
          onPick={runCommand}
          onClose={() => setQuick(null)}
        />
      )}
    </div>
  );
}
