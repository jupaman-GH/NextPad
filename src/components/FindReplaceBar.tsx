import { t } from '../lib/i18n';
import type { KeyboardEvent } from 'react';

export interface FindPatch {
  query?: string;
  replacement?: string;
  caseSensitive?: boolean;
  regex?: boolean;
  wholeWord?: boolean;
  selectionOnly?: boolean;
  wrap?: boolean;
  backwards?: boolean;
}

interface Props {
  mode: 'quick' | 'replace';
  query: string;
  replacement: string;
  caseSensitive: boolean;
  regex: boolean;
  wholeWord: boolean;
  selectionOnly: boolean;
  wrap: boolean;
  backwards: boolean;
  count: number;
  index: number;
  error: string | null;
  hasWorkspace: boolean;
  onChange: (patch: FindPatch) => void;
  onPrev: () => void;
  onNext: () => void;
  onReplace: () => void;
  onReplaceAll: () => void;
  onReplaceTabs: () => void;
  onReplaceFolder: () => void;
  onExpand: () => void;
  onClose: () => void;
}

/** Barra de Quick Find (Ctrl+F) y panel Buscar/Reemplazar (Ctrl+H). */
export function FindReplaceBar(props: Props) {
  const onFindKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      const backwards = event.shiftKey ? !props.backwards : props.backwards;
      if (backwards) {
        props.onPrev();
      } else {
        props.onNext();
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      props.onClose();
    }
  };

  const onReplaceKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      props.onReplace();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      props.onClose();
    }
  };

  const counter = props.error
    ? props.error
    : props.count === 0
      ? t("Sin resultados")
      : t("{0} de {1}", [props.index + 1, props.count]);

  return (
    <section
      className={`find-bar ${props.mode}`}
      aria-label={props.mode === 'quick' ? t("Búsqueda rápida") : t("Buscar y reemplazar")}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          props.onClose();
        }
      }}
    >
      <div className="find-row">
        <input
          autoFocus
          className="find-input"
          type="text"
          value={props.query}
          placeholder={t("Buscar…")}
          aria-label={t("Texto a buscar")}
          onChange={(event) => props.onChange({ query: event.target.value })}
          onKeyDown={onFindKeyDown}
        />
        <div className="find-toggles" role="group" aria-label={t("Opciones de búsqueda")}>
          <button
            type="button"
            className={`find-toggle ${props.caseSensitive ? 'active' : ''}`}
            aria-pressed={props.caseSensitive}
            title={t("Distinguir mayúsculas y minúsculas")}
            onClick={() => props.onChange({ caseSensitive: !props.caseSensitive })}
          >
            Aa
          </button>
          <button
            type="button"
            className={`find-toggle ${props.regex ? 'active' : ''}`}
            aria-pressed={props.regex}
            title={t("Expresión regular")}
            onClick={() => props.onChange({ regex: !props.regex })}
          >
            .*
          </button>
          <button
            type="button"
            className={`find-toggle ${props.wholeWord ? 'active' : ''}`}
            aria-pressed={props.wholeWord}
            title={t("Palabra completa")}
            onClick={() => props.onChange({ wholeWord: !props.wholeWord })}
          >
            W
          </button>
          <button
            type="button"
            className={`find-toggle ${props.selectionOnly ? 'active' : ''}`}
            aria-pressed={props.selectionOnly}
            title={t("Buscar solo en la selección")}
            onClick={() => props.onChange({ selectionOnly: !props.selectionOnly })}
          >
            Sel
          </button>
          <button
            type="button"
            className={`find-toggle ${props.wrap ? 'active' : ''}`}
            aria-pressed={props.wrap}
            title={t("Envolver al llegar al final")}
            onClick={() => props.onChange({ wrap: !props.wrap })}
          >
            ↻
          </button>
          <button
            type="button"
            className={`find-toggle ${props.backwards ? 'active' : ''}`}
            aria-pressed={props.backwards}
            title={t("Buscar hacia atrás")}
            onClick={() => props.onChange({ backwards: !props.backwards })}
          >
            ↑
          </button>
        </div>
        <span
          className={`find-count ${props.error ? 'error' : ''}`}
          role="status"
          title={props.error ?? undefined}
        >
          {counter}
        </span>
        <button type="button" className="find-button" title={t("Anterior (Shift+Enter)")} onClick={props.onPrev}>
          ↑
        </button>
        <button type="button" className="find-button" title={t("Siguiente (Enter)")} onClick={props.onNext}>
          ↓
        </button>
        {props.mode === 'quick' && (
          <button type="button" className="find-button text" title={t("Abrir Buscar y reemplazar (Ctrl+H)")} onClick={props.onExpand}>
            {t("Reemplazar…")}
          </button>
        )}
        <button type="button" className="find-close" aria-label={t("Cerrar búsqueda")} title={t("Cerrar (Esc)")} onClick={props.onClose}>
          ×
        </button>
      </div>

      {props.mode === 'replace' && (
        <div className="find-row">
          <input
            className="find-input"
            type="text"
            value={props.replacement}
            placeholder={t("Reemplazar con…")}
            aria-label={t("Texto de reemplazo")}
            onChange={(event) => props.onChange({ replacement: event.target.value })}
            onKeyDown={onReplaceKeyDown}
          />
          <button type="button" className="find-button text" onClick={props.onReplace} disabled={props.count === 0}>
            {t("Reemplazar")}
          </button>
          <button type="button" className="find-button text" onClick={props.onReplaceAll} disabled={props.count === 0}>
            {t("Reemplazar todo")}
          </button>
          <button
            type="button"
            className="find-button text"
            title={t("Reemplazar todo en las pestañas abiertas (se puede deshacer en cada una)")}
            onClick={props.onReplaceTabs}
            disabled={!props.query}
          >
            {t("En pestañas")}
          </button>
          <button
            type="button"
            className="find-button text"
            title={props.hasWorkspace ? t("Reemplazar todo en los archivos de la carpeta") : t("Abre una carpeta para reemplazar en ella")}
            onClick={props.onReplaceFolder}
            disabled={!props.hasWorkspace || !props.query}
          >
            {t("En carpeta…")}
          </button>
        </div>
      )}
    </section>
  );
}
