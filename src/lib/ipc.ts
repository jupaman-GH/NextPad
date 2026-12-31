import { invoke } from '@tauri-apps/api/core';
import type { EditorConfigProps } from './editorconfig';
import type { Macro } from './macro';
import type { Snippet } from './snippets';
import type { GitStatus } from './git';

export type { Snippet };

export type Encoding = 'utf-8' | 'utf-16le' | 'utf-16be' | 'windows-1252';
export type Eol = '\n' | '\r\n' | '\r';
export type ThemeSetting = 'system' | 'light' | 'dark';

export interface TextDocument {
  path: string;
  text: string;
  encoding: Encoding;
  eol: Eol;
  bom: boolean;
  mixedEol: boolean;
}

export interface FileMetadata {
  path: string;
  size: number;
  modifiedMs: number | null;
  readonly: boolean;
  exists: boolean;
}

export interface Settings {
  theme: ThemeSetting;
  themeId: string;
  editorFont: string;
  editorFontSize: number;
  wordWrap: boolean;
  showStatusBar: boolean;
  showWhitespace: boolean;
  indentGuides: boolean;
  tabSize: number;
  restoreSession: boolean;
  maxRecent: number;
  sidebarWidth: number;
  showSidebar: boolean;
  sidePanelOpen: boolean;
  language: string;
  workspace: string;
  minimap: boolean;
  breadcrumb: boolean;
  autoClosePairs: boolean;
  formatOnSave: boolean;
  formatOnOpen: boolean;
  /** Reconocer lenguajes al abrir, al pegar y al guardar texto plano. */
  autoDetectLanguage: boolean;
  /** Tamaño máximo (KB) del texto para el reconocimiento automático de lenguajes. */
  autoDetectMaxKb: number;
  autosave: boolean;
  autosaveDelayMs: number;
  editorConfig: boolean;
  spellcheck: boolean;
  formatterPaths: Record<string, string>;
  snippets: Snippet[];
}

export interface Cursor {
  line: number;
  column: number;
}

export interface SessionTab {
  path: string;
  cursor: Cursor;
  pinned?: boolean;
  bookmarks?: number[];
}

export interface SplitState {
  direction: 'vertical' | 'horizontal';
  secondaryTab: number | null;
}

export interface Session {
  tabs: SessionTab[];
  active: number;
  split: SplitState | null;
}

export interface RecoveryDoc {
  id: string;
  originalPath: string | null;
  text: string;
  encoding: Encoding;
  eol: Eol;
  bom: boolean;
  cursor: Cursor;
  savedAtMs?: number;
}

export interface FolderNode {
  name: string;
  path: string;
  isDir: boolean;
  children?: FolderNode[];
  truncated?: boolean;
}

export interface SearchHit {
  path: string;
  line: number;
  column: number;
  /** Largo de la coincidencia en caracteres. */
  length?: number;
  preview: string;
  /** Pestaña abierta cuando la búsqueda se hizo en pestañas. */
  tabId?: string;
}

export interface SearchOptions {
  caseSensitive: boolean;
  regex: boolean;
  wholeWord: boolean;
  /** Extensiones permitidas, por ejemplo `['rs', 'ts']`; vacío = todas. */
  extensions: string[];
}

export interface ReplaceSummary {
  filesChanged: number;
  replacements: number;
  files: string[];
}

export interface FormatterRunRequest {
  program: string;
  args: string[];
  input: string;
  tempName: string | null;
  timeoutMs: number;
}

export interface FormatterRunResult {
  output: string;
  stderr: string;
  code: number;
}

export interface AppInfo {
  configDir: string;
  portable: boolean;
  version: string;
}

export interface UpdateInfo {
  version: string;
  currentVersion: string;
  notes: string | null;
}

export function initialFiles(): Promise<string[]> {
  return invoke<string[]>('initial_files');
}

export function appInfo(): Promise<AppInfo> {
  return invoke<AppInfo>('app_info');
}

export function checkUpdate(): Promise<UpdateInfo | null> {
  return invoke<UpdateInfo | null>('check_update');
}

export function installUpdate(): Promise<void> {
  return invoke<void>('install_update');
}

export function loadSettings(): Promise<Settings> {
  return invoke<Settings>('load_settings');
}

export function saveSettings(settings: Settings): Promise<void> {
  return invoke<void>('save_settings', { settings });
}

export function applyWindowMaterial(
  material: string,
  dark: boolean,
  maximized: boolean,
): Promise<void> {
  return invoke<void>('apply_window_material', { material, dark, maximized });
}

export function loadThemes(): Promise<unknown[]> {
  return invoke<unknown[]>('load_themes');
}

export function saveTheme(id: string, theme: unknown): Promise<void> {
  return invoke<void>('save_theme', { id, theme });
}

export function deleteTheme(id: string): Promise<void> {
  return invoke<void>('delete_theme', { id });
}

export function loadRecent(): Promise<string[]> {
  return invoke<string[]>('load_recent');
}

export function addRecent(path: string): Promise<string[]> {
  return invoke<string[]>('add_recent', { path });
}

export function removeRecent(path: string): Promise<string[]> {
  return invoke<string[]>('remove_recent', { path });
}

export function clearRecent(): Promise<void> {
  return invoke<void>('clear_recent');
}

export function loadSession(): Promise<Session | null> {
  return invoke<Session | null>('load_session');
}

export function saveSession(session: Session): Promise<void> {
  return invoke<void>('save_session', { session });
}

export function clearSession(): Promise<void> {
  return invoke<void>('clear_session');
}

export function writeRecovery(doc: RecoveryDoc): Promise<void> {
  return invoke<void>('write_recovery', { doc });
}

export function listRecovery(): Promise<RecoveryDoc[]> {
  return invoke<RecoveryDoc[]>('list_recovery');
}

export function clearRecovery(id: string): Promise<void> {
  return invoke<void>('clear_recovery', { id });
}

export function clearAllRecovery(): Promise<void> {
  return invoke<void>('clear_all_recovery');
}

export function loadMacros(): Promise<unknown[]> {
  return invoke<unknown[]>('load_macros');
}

export function saveMacros(macros: Macro[]): Promise<void> {
  return invoke<void>('save_macros', { macros });
}

export function editorConfigFor(path: string): Promise<EditorConfigProps> {
  return invoke<EditorConfigProps>('editorconfig_for', { path });
}

export function detectFormatter(name: string): Promise<string | null> {
  return invoke<string | null>('detect_formatter', { name });
}

export function runFormatter(request: FormatterRunRequest): Promise<FormatterRunResult> {
  return invoke<FormatterRunResult>('run_formatter', { request });
}

export function gitStatus(folder: string): Promise<GitStatus> {
  return invoke<GitStatus>('git_status', { folder });
}

export function gitHeadText(path: string): Promise<string | null> {
  return invoke<string | null>('git_head_text', { path });
}

export function fileMetadata(path: string): Promise<FileMetadata> {
  return invoke<FileMetadata>('file_metadata', { path });
}

export function pickOpenFile(): Promise<string | null> {
  return invoke<string | null>('pick_open_file');
}

export function pickFolder(): Promise<string | null> {
  return invoke<string | null>('pick_folder');
}

export function workspaceTree(path: string): Promise<FolderNode[]> {
  return invoke<FolderNode[]>('workspace_tree', { path });
}

export function workspaceFiles(path: string): Promise<string[]> {
  return invoke<string[]>('workspace_files', { path });
}

export function searchFolder(path: string, query: string, options: SearchOptions): Promise<SearchHit[]> {
  return invoke<SearchHit[]>('search_folder', { path, query, options });
}

export function replaceFolder(
  path: string,
  query: string,
  replacement: string,
  options: SearchOptions,
): Promise<ReplaceSummary> {
  return invoke<ReplaceSummary>('replace_folder', { path, query, replacement, options });
}

export function pickSaveFile(
  suggestedName: string | null,
  filterName?: string,
  extensions?: string[],
): Promise<string | null> {
  return invoke<string | null>('pick_save_file', {
    suggestedName,
    filterName: filterName ?? null,
    extensions: extensions ?? null,
  });
}

export function readTextFile(path: string): Promise<TextDocument> {
  return invoke<TextDocument>('read_text_file', { path });
}

export function writeTextFile(document: {
  path: string;
  text: string;
  encoding: Encoding;
  eol: Eol;
  bom: boolean;
}): Promise<TextDocument> {
  return invoke<TextDocument>('write_text_file', {
    path: document.path,
    text: document.text,
    encoding: document.encoding,
    eol: document.eol,
    bom: document.bom,
  });
}
