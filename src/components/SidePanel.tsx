import { t } from '../lib/i18n';
import { useMemo, type PointerEvent as ReactPointerEvent } from 'react';
import { baseNameOf, parentFolder } from '../lib/breadcrumb';
import type { FolderNode, SearchHit } from '../lib/ipc';
import type { OutlineItem } from '../lib/outline';
import { hitGroupKey } from '../lib/search';

export type SidePanelTab = 'explorer' | 'search' | 'outline' | 'preview';

interface Props {
  tab: SidePanelTab;
  /** Si el panel está desplegado; si no, solo se ve la barra de iconos. */
  open: boolean;
  onToggleTab: (tab: SidePanelTab) => void;
  onClose: () => void;
  width: number;
  onResizeStart: (event: ReactPointerEvent<HTMLDivElement>) => void;

  workspace: string;
  tree: FolderNode[];
  treeLoading: boolean;
  expanded: Set<string>;
  onToggle: (path: string) => void;
  onPickFolder: () => void;
  onRefresh: () => void;
  onOpenFile: (path: string) => void;

  searchQuery: string;
  onSearchQuery: (value: string) => void;
  searchCase: boolean;
  onSearchCase: (value: boolean) => void;
  searchScope: 'folder' | 'tabs';
  onSearchScope: (value: 'folder' | 'tabs') => void;
  searchRegex: boolean;
  onSearchRegex: (value: boolean) => void;
  searchWholeWord: boolean;
  onSearchWholeWord: (value: boolean) => void;
  searchExtensions: string;
  onSearchExtensions: (value: string) => void;
  onSearch: () => void;
  searching: boolean;
  searchHits: SearchHit[] | null;
  onOpenHit: (hit: SearchHit) => void;

  outline: OutlineItem[];
  onGoToLine: (line: number) => void;
  hasDocument: boolean;

  /** HTML ya escapado de la vista previa Markdown. */
  previewHtml: string;
  previewAvailable: boolean;
}

function TreeNodes({
  nodes,
  depth,
  expanded,
  onToggle,
  onOpenFile,
}: {
  nodes: FolderNode[];
  depth: number;
  expanded: Set<string>;
  onToggle: (path: string) => void;
  onOpenFile: (path: string) => void;
}) {
  return (
    <>
      {nodes.map((node) => {
        const isOpen = expanded.has(node.path);
        const children = node.children ?? [];
        return (
          <div key={node.path} className="tree-branch">
            <button
              type="button"
              className={`tree-row ${node.isDir ? 'folder' : 'file'}`}
              style={{ paddingLeft: 8 + depth * 14 }}
              title={node.path}
              onClick={() => (node.isDir ? onToggle(node.path) : onOpenFile(node.path))}
            >
              <span className="tree-icon" aria-hidden="true">
                {node.isDir ? (isOpen ? '▾' : '▸') : '·'}
              </span>
              <span className="tree-name">{node.name}</span>
              {node.truncated && <span className="tree-note">…</span>}
            </button>
            {node.isDir && isOpen && children.length > 0 && (
              <TreeNodes
                nodes={children}
                depth={depth + 1}
                expanded={expanded}
                onToggle={onToggle}
                onOpenFile={onOpenFile}
              />
            )}
            {node.isDir && isOpen && children.length === 0 && (
              <div className="tree-empty" style={{ paddingLeft: 22 + depth * 14 }}>
                {t("Carpeta vacía")}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

const SIDE_TABS: [SidePanelTab, string][] = [
  ['explorer', t("Explorador")],
  ['search', t("Búsqueda")],
  ['outline', t("Esquema")],
  ['preview', t("Vista previa")],
];

function SideIcon({ tab }: { tab: SidePanelTab }) {
  switch (tab) {
    case 'explorer':
      return (
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M1.75 4.25a1 1 0 0 1 1-1h3.1l1.5 1.5h5.9a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1h-10.5a1 1 0 0 1-1-1z" />
        </svg>
      );
    case 'search':
      return (
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="7" cy="7" r="4.25" />
          <path d="M10.25 10.25 14 14" />
        </svg>
      );
    case 'outline':
      return (
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M5 4h8.25M5 8h8.25M5 12h8.25M2.25 4h.5M2.25 8h.5M2.25 12h.5" />
        </svg>
      );
    case 'preview':
      return (
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M1.25 8S3.75 3.5 8 3.5 14.75 8 14.75 8 12.25 12.5 8 12.5 1.25 8 1.25 8z" />
          <circle cx="8" cy="8" r="2" />
        </svg>
      );
  }
}

/** Barra lateral de iconos y panel desplegable: Explorador, Búsqueda, Esquema y Vista previa. */
export function SidePanel(props: Props) {
  const hitsByFile = useMemo(() => {
    const groups = new Map<string, { key: string; path: string; hits: SearchHit[] }>();
    for (const hit of props.searchHits ?? []) {
      const key = hitGroupKey(hit);
      const group = groups.get(key) ?? { key, path: hit.path, hits: [] };
      group.hits.push(hit);
      groups.set(key, group);
    }
    return [...groups.values()];
  }, [props.searchHits]);

  const activeLabel = SIDE_TABS.find(([id]) => id === props.tab)?.[1] ?? '';

  return (
    <>
      <nav
        className={`side-rail ${props.open ? '' : 'closed'}`}
        aria-label={t("Vistas laterales")}
      >
        {SIDE_TABS.map(([id, label]) => {
          const active = props.open && props.tab === id;
          return (
            <button
              key={id}
              type="button"
              className={`side-rail-button ${active ? 'active' : ''}`}
              aria-label={label}
              aria-pressed={active}
              title={active ? t("Ocultar {0}", [label.toLowerCase()]) : label}
              onClick={() => props.onToggleTab(id)}
            >
              <SideIcon tab={id} />
            </button>
          );
        })}
      </nav>

      {props.open && (
      <>
      <aside className="side-panel" style={{ width: props.width }} aria-label={t("Panel lateral")}>
        <div className="side-header">
          <span>{activeLabel}</span>
          <button
            type="button"
            className="side-close"
            aria-label={t("Ocultar panel lateral")}
            title={t("Ocultar panel lateral")}
            onClick={props.onClose}
          >
            ×
          </button>
        </div>

        {props.tab === 'explorer' && (
          <div className="side-body" role="tabpanel" aria-label={t("Explorador de carpeta")}>
            <div className="side-actions">
              <button type="button" onClick={props.onPickFolder}>
                {t("Abrir carpeta…")}
              </button>
              <button type="button" onClick={props.onRefresh} disabled={!props.workspace || props.treeLoading}>
                {t("Actualizar")}
              </button>
            </div>
            {!props.workspace && (
              <p className="side-hint">{t("Abre una carpeta para ver sus archivos y abrirlos con un clic.")}</p>
            )}
            {props.workspace && <div className="side-path">{props.workspace}</div>}
            {props.treeLoading && <p className="side-hint">{t("Leyendo carpeta…")}</p>}
            {props.workspace && !props.treeLoading && props.tree.length === 0 && (
              <p className="side-hint">{t("La carpeta está vacía o no tiene archivos visibles.")}</p>
            )}
            <div className="tree" role="tree">
              <TreeNodes
                nodes={props.tree}
                depth={0}
                expanded={props.expanded}
                onToggle={props.onToggle}
                onOpenFile={props.onOpenFile}
              />
            </div>
          </div>
        )}

        {props.tab === 'search' && (
          <div className="side-body" role="tabpanel" aria-label={t("Búsqueda en la carpeta")}>
            <form
              className="side-search"
              onSubmit={(event) => {
                event.preventDefault();
                props.onSearch();
              }}
            >
              <select
                className="side-scope"
                aria-label={t("Dónde buscar")}
                value={props.searchScope}
                onChange={(event) => props.onSearchScope(event.target.value as 'folder' | 'tabs')}
              >
                <option value="folder">{t("Carpeta")}</option>
                <option value="tabs">{t("Pestañas abiertas")}</option>
              </select>
              <input
                type="text"
                value={props.searchQuery}
                placeholder={props.searchScope === 'tabs' ? t("Buscar en las pestañas…") : t("Buscar en la carpeta…")}
                aria-label={t("Texto a buscar")}
                onChange={(event) => props.onSearchQuery(event.target.value)}
              />
              <div className="side-options">
                <label className="side-check">
                  <input
                    type="checkbox"
                    checked={props.searchCase}
                    onChange={(event) => props.onSearchCase(event.target.checked)}
                  />
                  {t("Mayúsculas")}
                </label>
                <label className="side-check">
                  <input
                    type="checkbox"
                    checked={props.searchRegex}
                    onChange={(event) => props.onSearchRegex(event.target.checked)}
                  />
                  Regex
                </label>
                <label className="side-check">
                  <input
                    type="checkbox"
                    checked={props.searchWholeWord}
                    onChange={(event) => props.onSearchWholeWord(event.target.checked)}
                  />
                  {t("Palabra completa")}
                </label>
              </div>
              <input
                type="text"
                value={props.searchExtensions}
                placeholder={t("Extensiones: rs, ts, md (vacío = todas)")}
                aria-label={t("Filtro de extensiones")}
                title={t("Extensiones separadas por comas; vacío busca en todos los archivos")}
                onChange={(event) => props.onSearchExtensions(event.target.value)}
              />
              <button
                type="submit"
                disabled={
                  (props.searchScope === 'folder' && !props.workspace) ||
                  !props.searchQuery.trim() ||
                  props.searching
                }
              >
                {props.searching ? t("Buscando…") : t("Buscar")}
              </button>
            </form>
            {props.searchScope === 'folder' && !props.workspace && (
              <p className="side-hint">{t("Abre una carpeta en el Explorador para buscar en ella.")}</p>
            )}
            {props.searchHits === null && (
              <p className="side-hint">
                {props.searchScope === 'tabs'
                  ? t("Escribe un texto y pulsa Buscar para revisar las pestañas abiertas.")
                  : t("Escribe un texto y pulsa Buscar.")}
              </p>
            )}
            {props.searchHits !== null && props.searchHits.length === 0 && (
              <p className="side-hint">{t("Sin resultados.")}</p>
            )}
            {props.searchHits !== null && props.searchHits.length > 0 && (
              <div className="search-results">
                <div className="search-count">
                  {props.searchHits.length} {t("resultado(s) en")} {hitsByFile.length}{' '}
                  {props.searchScope === 'tabs' ? t("pestaña(s)") : 'archivo(s)'}
                </div>
                {hitsByFile.map((group) => (
                  <div key={group.key} className="search-file">
                    <div className="search-file-name" title={group.path || group.key}>
                      {group.path ? baseNameOf(group.path) : t("Sin título")}
                      <span className="search-file-dir">
                        {group.path ? parentFolder(group.path) : t("pestaña abierta")}
                      </span>
                    </div>
                    {group.hits.map((hit) => (
                      <button
                        key={`${hit.path}:${hit.tabId ?? ''}:${hit.line}:${hit.column}`}
                        type="button"
                        className="search-hit"
                        title={`${hit.path || t("Sin título")}:${hit.line}:${hit.column}`}
                        onClick={() => props.onOpenHit(hit)}
                      >
                        <span className="search-line">{hit.line}</span>
                        <span className="search-preview">{hit.preview || t("(línea vacía)")}</span>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {props.tab === 'preview' && (
          <div className="side-body" role="tabpanel" aria-label={t("Vista previa de Markdown")}>
            {!props.hasDocument && <p className="side-hint">{t("No hay documento activo.")}</p>}
            {props.hasDocument && !props.previewAvailable && (
              <p className="side-hint">{t("La vista previa está disponible para documentos Markdown.")}</p>
            )}
            {props.hasDocument && props.previewAvailable && (
              <article
                className="markdown-preview"
                aria-label={t("Vista previa del documento")}
                dangerouslySetInnerHTML={{ __html: props.previewHtml }}
              />
            )}
          </div>
        )}

        {props.tab === 'outline' && (
          <div className="side-body" role="tabpanel" aria-label={t("Esquema del documento")}>
            {!props.hasDocument && <p className="side-hint">{t("No hay documento activo.")}</p>}
            {props.hasDocument && props.outline.length === 0 && (
              <p className="side-hint">{t("Este lenguaje no tiene un esquema de símbolos.")}</p>
            )}
            <div className="outline-list">
              {props.outline.map((item, position) => (
                <button
                  key={`${item.line}:${position}`}
                  type="button"
                  className="outline-row"
                  style={{ paddingLeft: 8 + (item.level - 1) * 14 }}
                  title={t("Línea {0}", [item.line])}
                  onClick={() => props.onGoToLine(item.line)}
                >
                  <span className={`outline-kind ${item.kind}`}>{item.kind[0].toUpperCase()}</span>
                  <span className="outline-label">{item.label}</span>
                  <span className="outline-line">{item.line}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>
      <div
        className="side-resizer"
        role="separator"
        aria-orientation="vertical"
        aria-label={t("Redimensionar panel lateral")}
        title={t("Arrastrar para cambiar el ancho")}
        onPointerDown={props.onResizeStart}
      />
      </>
      )}
    </>
  );
}
