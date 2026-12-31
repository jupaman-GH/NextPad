import { t } from '../lib/i18n';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { rankItems } from '../lib/fuzzy';
import { baseNameOf } from '../lib/breadcrumb';

export interface QuickItem {
  id: string;
  label: string;
  detail?: string;
  shortcut?: string;
  group?: string;
}

interface Props {
  title: string;
  placeholder: string;
  /** Texto inicial (por ejemplo, un segmento de la barra de migas). */
  initialQuery?: string;
  /** Elementos estáticos (comandos). */
  items?: QuickItem[];
  /** Elementos que se cargan al abrir (archivos); recibe la consulta. */
  load?: (query: string) => Promise<QuickItem[]>;
  emptyText: string;
  onPick: (item: QuickItem) => void;
  onClose: () => void;
}

/** Diálogo de apertura rápida (Ctrl+P) y paleta de comandos (Ctrl+Shift+P). */
export function QuickOpen({ title, placeholder, initialQuery = '', items, load, emptyText, onPick, onClose }: Props) {
  const [query, setQuery] = useState(initialQuery);
  const [index, setIndex] = useState(0);
  const [asyncItems, setAsyncItems] = useState<QuickItem[] | null>(load ? null : []);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!load) {
      return;
    }
    let cancelled = false;
    setError(null);
    void load(query)
      .then((result) => {
        if (!cancelled) {
          setAsyncItems(result);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAsyncItems([]);
          setError(t("No se pudieron cargar los archivos."));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [load, query]);

  const source = items ?? asyncItems ?? [];
  const ranked = useMemo(() => {
    if (!query.trim()) {
      return source.slice(0, 80);
    }
    return rankItems(source, query, (item) => `${item.label} ${item.detail ?? ''}`, 80).map((entry) => entry.item);
  }, [source, query]);

  useEffect(() => {
    setIndex(0);
  }, [query, source]);

  useEffect(() => {
    const row = listRef.current?.querySelector<HTMLElement>(`[data-index="${index}"]`);
    row?.scrollIntoView({ block: 'nearest' });
  }, [index]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setIndex((value) => (ranked.length === 0 ? 0 : (value + 1) % ranked.length));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setIndex((value) => (ranked.length === 0 ? 0 : (value - 1 + ranked.length) % ranked.length));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const picked = ranked[index];
      if (picked) {
        onPick(picked);
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    }
  };

  return (
    <div className="quick-overlay" role="presentation" onMouseDown={onClose}>
      <div
        className="quick-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="quick-header">
          <span>{title}</span>
          <button type="button" className="quick-close" aria-label={t("Cerrar")} onClick={onClose}>
            ×
          </button>
        </div>
        <input
          autoFocus
          className="quick-input"
          type="text"
          value={query}
          placeholder={placeholder}
          aria-label={placeholder}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <div className="quick-list" role="listbox" ref={listRef}>
          {ranked.length === 0 && <div className="quick-empty">{error ?? emptyText}</div>}
          {ranked.map((item, position) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={position === index}
              data-index={position}
              className={`quick-row ${position === index ? 'active' : ''}`}
              onMouseEnter={() => setIndex(position)}
              onClick={() => onPick(item)}
            >
              <span className="quick-label">
                {item.group && <span className="quick-group">{item.group}</span>}
                {item.label}
              </span>
              {item.detail && <span className="quick-detail">{item.detail}</span>}
              {item.shortcut && <span className="quick-shortcut">{item.shortcut}</span>}
            </button>
          ))}
        </div>
        <div className="quick-footer">
          <span>{t("↑↓ moverse")}</span>
          <span>{t("Enter abrir")}</span>
          <span>{t("Esc cerrar")}</span>
        </div>
      </div>
    </div>
  );
}

/** Convierte rutas en elementos de la apertura rápida. */
export function fileQuickItems(paths: string[], workspace: string): QuickItem[] {
  const prefix = workspace ? workspace.replace(/[\\/]+$/, '') : '';
  return paths.map((path) => {
    let detail = path;
    if (prefix && path.toLowerCase().startsWith(prefix.toLowerCase())) {
      detail = path.slice(prefix.length).replace(/^[\\/]+/, '');
    }
    return {
      id: path,
      label: baseNameOf(path),
      detail,
    };
  });
}
