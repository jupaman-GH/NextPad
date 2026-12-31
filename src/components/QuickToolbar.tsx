import { t } from '../lib/i18n';
interface Props {
  canSave: boolean;
  canSaveAll: boolean;
  sidebarVisible: boolean;
  onNew: () => void;
  onOpen: () => void;
  onSave: () => void;
  onSaveAll: () => void;
  onFind: () => void;
  onToggleSidebar: () => void;
  onSettings: () => void;
}

/** Barra de accesos rápidos con iconos: nuevo, abrir, guardar, buscar y panel. */
export function QuickToolbar({
  canSave,
  canSaveAll,
  sidebarVisible,
  onNew,
  onOpen,
  onSave,
  onSaveAll,
  onFind,
  onToggleSidebar,
  onSettings,
}: Props) {
  return (
    <div className="toolbar" role="toolbar" aria-label={t("Accesos rápidos")}>
      <button
        type="button"
        className="toolbar-button"
        title={t("Nuevo documento (Ctrl+N)")}
        aria-label={t("Nuevo documento")}
        onClick={onNew}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4 1.5h5l3 3v10H4z" />
          <path d="M9 1.5v3h3" />
          <path d="M8 8v4M6 10h4" />
        </svg>
      </button>
      <button
        type="button"
        className="toolbar-button"
        title={t("Abrir archivo (Ctrl+O)")}
        aria-label={t("Abrir archivo")}
        onClick={onOpen}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M1.5 4.5h4l1.5 1.5h7.5v7h-13z" />
          <path d="M1.5 4.5v-2h4.5l1.5 2" />
        </svg>
      </button>
      <button
        type="button"
        className="toolbar-button"
        title={t("Guardar (Ctrl+S)")}
        aria-label={t("Guardar")}
        disabled={!canSave}
        onClick={onSave}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M2 2h9l3 3v9H2z" />
          <path d="M5 2v4h5V2M4.5 14v-5h7v5" />
        </svg>
      </button>
      <button
        type="button"
        className="toolbar-button"
        title={t("Guardar todo (Ctrl+Alt+S)")}
        aria-label={t("Guardar todo")}
        disabled={!canSaveAll}
        onClick={onSaveAll}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M5 4h8l2 2v8H5z" />
          <path d="M7.5 4v3h4V4M7 14v-4h5v4" />
          <path d="M5 4H2v10h3" />
        </svg>
      </button>
      <span className="toolbar-sep" aria-hidden="true" />
      <button
        type="button"
        className="toolbar-button"
        title={t("Buscar (Ctrl+F)")}
        aria-label={t("Buscar")}
        disabled={!canSave}
        onClick={onFind}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="7" cy="7" r="4.5" />
          <path d="M10.5 10.5L14 14" />
        </svg>
      </button>
      <button
        type="button"
        className={`toolbar-button ${sidebarVisible ? 'active' : ''}`}
        title={sidebarVisible ? t("Ocultar panel lateral") : t("Mostrar panel lateral")}
        aria-label={t("Panel lateral")}
        aria-pressed={sidebarVisible}
        onClick={onToggleSidebar}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M1.5 2.5h13v11h-13z" />
          <path d="M5.5 2.5v11" />
        </svg>
      </button>
      <button
        type="button"
        className="toolbar-button"
        title={t("Ajustes")}
        aria-label={t("Ajustes")}
        onClick={onSettings}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="2.2" />
          <path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M12.6 3.4l-1.4 1.4M4.8 11.2l-1.4 1.4" />
        </svg>
      </button>
    </div>
  );
}
