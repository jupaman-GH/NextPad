import { t } from '../lib/i18n';
import { useMemo, useState } from 'react';
import { EDITOR_OPACITY_MIN, WINDOW_OPACITY_MIN } from '../lib/material';
import { allLanguagesList, getLanguage } from '../languages/registry';
import { ROLES, type Role } from '../languages/types';
import {
  EDITOR_COLOR_LABELS,
  ROLE_LABELS,
  UI_TOKEN_LABELS,
  cloneTheme,
  contrastWarning,
  effectiveRoleColor,
  resolveTheme,
  type EditorColors,
  type MaterialType,
  type Theme,
  type UiColors,
} from '../themes/theme';

type Section = 'ui' | 'material' | 'editor' | 'languages' | 'effects';

interface Props {
  theme: Theme;
  themes: Theme[];
  systemDark: boolean;
  onSelect: (id: string) => void;
  onUpdate: (theme: Theme) => void;
  onCreate: (theme: Theme) => void;
  onDelete: (id: string) => void;
  onImport: () => void;
  onExport: (theme: Theme) => void;
  onClose: () => void;
}

function safeHex(color: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#000000';
}

export function ThemeEditor({
  theme,
  themes,
  systemDark,
  onSelect,
  onUpdate,
  onCreate,
  onDelete,
  onImport,
  onExport,
  onClose,
}: Props) {
  const [section, setSection] = useState<Section>('ui');
  const [languageId, setLanguageId] = useState('cpp');
  const readOnly = theme.builtin;
  const languages = useMemo(() => allLanguagesList(), []);
  const language = getLanguage(languageId);
  const resolved = resolveTheme(theme, systemDark);

  const setUi = (key: keyof UiColors, value: string) => {
    onUpdate({ ...theme, ui: { ...theme.ui, [key]: value.toUpperCase() } });
  };
  const setEditor = (key: keyof EditorColors, value: string) => {
    onUpdate({ ...theme, editor: { ...theme.editor, [key]: value.toUpperCase() } });
  };
  const setRole = (role: Role, value: string) => {
    onUpdate({
      ...theme,
      languages: {
        ...theme.languages,
        [languageId]: { ...(theme.languages[languageId] ?? {}), [role]: value.toUpperCase() },
      },
    });
  };
  const resetLanguage = () => {
    const next = { ...theme.languages };
    delete next[languageId];
    onUpdate({ ...theme, languages: next });
  };
  const duplicate = () => {
    const copy = cloneTheme(resolved);
    copy.id = `tema-${Date.now().toString(36)}`;
    copy.name = t("{0} (copia)", [theme.name]);
    copy.builtin = false;
    copy.base = resolved.base === 'high-contrast' ? 'high-contrast' : resolved.base;
    onCreate(copy);
  };
  const createNew = () => {
    const fresh = cloneTheme(resolved);
    fresh.id = `tema-${Date.now().toString(36)}`;
    fresh.name = t("Tema personalizado");
    fresh.builtin = false;
    fresh.base = resolved.base === 'high-contrast' ? 'high-contrast' : resolved.base;
    fresh.languages = {};
    onCreate(fresh);
  };

  const languageRoles = useMemo(() => {
    const used = new Set<string>();
    for (const style of Object.values(language.styles)) {
      used.add(style.role);
    }
    used.add('keyword');
    used.add('string');
    used.add('comment');
    return ROLES.filter((role) => used.has(role));
  }, [language]);

  return (
    <aside className="theme-editor" aria-label={t("Editor de temas")}>
      <header className="theme-header">
        <strong>{t("Editor de temas")}</strong>
        <button type="button" onClick={onClose} title={t("Cerrar editor de temas")} aria-label={t("Cerrar editor de temas")}>
          ×
        </button>
      </header>

      <div className="theme-list" role="listbox" aria-label={t("Temas")}>
        {themes.map((item) => (
          <button
            key={item.id}
            type="button"
            role="option"
            aria-selected={item.id === theme.id}
            className={`theme-item ${item.id === theme.id ? 'active' : ''}`}
            onClick={() => onSelect(item.id)}
          >
            <span className="theme-swatch" style={{ background: resolveTheme(item, systemDark).editor.bg }} />
            {item.builtin ? t(item.name) : item.name}
            {item.builtin ? <em>{t("integrado")}</em> : null}
          </button>
        ))}
      </div>

      <div className="theme-actions">
        <button type="button" onClick={createNew}>{t("Nuevo")}</button>
        <button type="button" onClick={duplicate} title={t("Crea una copia editable del tema seleccionado")}>
          {t("Duplicar")}
        </button>
        <button type="button" onClick={onImport}>{t("Importar")}</button>
        <button type="button" onClick={() => onExport(theme)}>{t("Exportar")}</button>
        <button
          type="button"
          disabled={theme.builtin}
          onClick={() => onDelete(theme.id)}
          title={theme.builtin ? t("Los temas integrados no se pueden eliminar") : t("Eliminar tema")}
        >
          {t("Eliminar")}
        </button>
      </div>

      {readOnly && (
        <p className="theme-hint">
          {t("Tema integrado de solo lectura. Pulsa «Duplicar» para crear una copia editable.")}
        </p>
      )}

      <nav className="theme-tabs" role="tablist">
        {(
          [
            ['ui', t("Interfaz")],
            ['material', t("Material")],
            ['editor', t("Editor")],
            ['languages', t("Lenguajes")],
            ['effects', t("Efectos")],
          ] as [Section, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={section === id}
            className={section === id ? 'active' : ''}
            onClick={() => setSection(id)}
          >
            {label}
          </button>
        ))}
      </nav>

      <div className="theme-body">
        {section === 'ui' && (
          <div className="color-grid">
            {(Object.keys(UI_TOKEN_LABELS) as (keyof UiColors)[]).map((key) => (
              <label key={key} className="color-row">
                <span>{t(UI_TOKEN_LABELS[key])}</span>
                <input
                  type="color"
                  disabled={readOnly}
                  value={safeHex(theme.ui[key])}
                  onChange={(event) => setUi(key, event.target.value)}
                />
                <input
                  type="text"
                  className="color-hex"
                  disabled={readOnly}
                  value={theme.ui[key]}
                  onChange={(event) => {
                    const value = event.target.value.trim();
                    if (/^#[0-9a-fA-F]{6}$/.test(value)) setUi(key, value);
                  }}
                />
              </label>
            ))}
          </div>
        )}

        {section === 'material' && (
          <div className="theme-form">
            <label>
              {t("Material")}
              <select
                disabled={readOnly}
                value={theme.material.type}
                onChange={(event) =>
                  onUpdate({
                    ...theme,
                    material: { ...theme.material, type: event.target.value as MaterialType },
                  })
                }
              >
                <option value="solid">{t("Sólido")}</option>
                <option value="mica">Mica</option>
                <option value="micaAlt">Mica Alt</option>
                <option value="acrylic">{t("Acrílico")}</option>
                <option value="diffuse">{t("Difuso")}</option>
              </select>
            </label>
            <label>
              {t("Tinte")}
              <input
                type="color"
                disabled={readOnly}
                value={safeHex(theme.material.tint)}
                onChange={(event) =>
                  onUpdate({ ...theme, material: { ...theme.material, tint: event.target.value.toUpperCase() } })
                }
              />
            </label>
            <label>
              {t("Tinte del área central")}
              <input
                type="color"
                disabled={readOnly}
                value={safeHex(theme.material.editorTint || theme.editor.bg)}
                onChange={(event) =>
                  onUpdate({
                    ...theme,
                    material: { ...theme.material, editorTint: event.target.value.toUpperCase() },
                  })
                }
              />
            </label>
            <label>
              {t("Opacidad de la ventana (")}{Math.round(theme.material.opacity * 100)} %)
              <input
                type="range"
                min={WINDOW_OPACITY_MIN}
                max={1}
                step={0.05}
                disabled={readOnly}
                value={theme.material.opacity}
                onChange={(event) =>
                  onUpdate({ ...theme, material: { ...theme.material, opacity: Number(event.target.value) } })
                }
              />
            </label>
            <label>
              {t("Opacidad del editor (")}{Math.round(theme.material.editorOpacity * 100)} %)
              <input
                type="range"
                min={EDITOR_OPACITY_MIN}
                max={1}
                step={0.05}
                disabled={readOnly}
                value={theme.material.editorOpacity}
                onChange={(event) =>
                  onUpdate({
                    ...theme,
                    material: { ...theme.material, editorOpacity: Number(event.target.value) },
                  })
                }
              />
            </label>
            <p className="theme-hint">
              {t("Mica, Mica Alt y Acrílico usan el material nativo de Windows 11. Sólido y Difuso se dibujan en la interfaz. El tinte y la opacidad de la ventana controlan barras y bordes (0 % = solo material). El tinte del área central y la opacidad del editor controlan el área de texto y los paneles: la opacidad va de")} {Math.round(EDITOR_OPACITY_MIN * 100)} {t("% a 100 % para que el texto se pueda leer.")}
            </p>
          </div>
        )}

        {section === 'editor' && (
          <div className="color-grid">
            {(Object.keys(EDITOR_COLOR_LABELS) as (keyof EditorColors)[]).map((key) => (
              <label key={key} className="color-row">
                <span>{t(EDITOR_COLOR_LABELS[key])}</span>
                <input
                  type="color"
                  disabled={readOnly}
                  value={safeHex(theme.editor[key])}
                  onChange={(event) => setEditor(key, event.target.value)}
                />
                <input
                  type="text"
                  className="color-hex"
                  disabled={readOnly}
                  value={theme.editor[key]}
                  onChange={(event) => {
                    const value = event.target.value.trim();
                    if (/^#[0-9a-fA-F]{6}$/.test(value)) setEditor(key, value);
                  }}
                />
              </label>
            ))}
          </div>
        )}

        {section === 'languages' && (
          <div className="theme-form">
            <label>
              {t("Lenguaje")}
              <select value={languageId} onChange={(event) => setLanguageId(event.target.value)}>
                {languages.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="language-roles">
              {languageRoles.map((role) => {
                const color = effectiveRoleColor(language, role, theme, systemDark);
                const warning = contrastWarning(color, resolved.editor.bg);
                const overridden = Boolean(theme.languages[languageId]?.[role]);
                return (
                  <label key={role} className="color-row" title={t(ROLE_LABELS[role])}>
                    <span>
                      {t(ROLE_LABELS[role])}
                      {overridden ? ' *' : ''}
                    </span>
                    <input
                      type="color"
                      disabled={readOnly}
                      value={safeHex(color)}
                      onChange={(event) => setRole(role, event.target.value)}
                    />
                    <input
                      type="text"
                      className="color-hex"
                      disabled={readOnly}
                      value={color}
                      onChange={(event) => {
                        const value = event.target.value.trim();
                        if (/^#[0-9a-fA-F]{6}$/.test(value)) setRole(role, value);
                      }}
                    />
                    {warning && <em className="contrast-warning" title={warning}>!</em>}
                  </label>
                );
              })}
            </div>
            <button type="button" disabled={readOnly} onClick={resetLanguage}>
              {t("Restablecer este lenguaje")}
            </button>
            <p className="theme-hint">
              {t("* = color propio en este tema. En temas claros se parte de la paleta original del lenguaje; si no, del tema. Pasa el cursor por «!» para ver el aviso de contraste.")}
            </p>
          </div>
        )}

        {section === 'effects' && (
          <div className="theme-form">
            <label className="check">
              <input
                type="checkbox"
                disabled={readOnly}
                checked={theme.effects.animations}
                onChange={(event) =>
                  onUpdate({ ...theme, effects: { ...theme.effects, animations: event.target.checked } })
                }
              />
              {t("Animaciones")}
            </label>
            <label className="check">
              <input
                type="checkbox"
                disabled={readOnly}
                checked={theme.effects.effects3d}
                onChange={(event) =>
                  onUpdate({ ...theme, effects: { ...theme.effects, effects3d: event.target.checked } })
                }
              />
              {t("Efectos 3D")}
            </label>
            <label>
              {t("Velocidad (")}{theme.effects.speed.toFixed(2)}×)
              <input
                type="range"
                min={0.5}
                max={2}
                step={0.1}
                disabled={readOnly}
                value={theme.effects.speed}
                onChange={(event) =>
                  onUpdate({ ...theme, effects: { ...theme.effects, speed: Number(event.target.value) } })
                }
              />
            </label>
          </div>
        )}
      </div>
    </aside>
  );
}
