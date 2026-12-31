import { t } from '../lib/i18n';
import { useEffect, useState } from 'react';
import { Dialog } from './Dialog';
import { describeStep, type Macro, type MacroStep } from '../lib/macro';

interface Props {
  macros: Macro[];
  recording: boolean;
  onRecord: () => void;
  onStopRecord: () => void;
  onPlay: (macro: Macro) => void;
  onChange: (macros: Macro[]) => void;
  onExport: () => void;
  onImport: () => void;
  onClose: () => void;
}

/** Editor de macros: grabar, reproducir, editar pasos, importar y exportar JSON. */
export function MacrosDialog({
  macros,
  recording,
  onRecord,
  onStopRecord,
  onPlay,
  onChange,
  onExport,
  onImport,
  onClose,
}: Props) {
  const [selectedId, setSelectedId] = useState<string>(macros[0]?.id ?? '');

  useEffect(() => {
    if (macros.length === 0) {
      if (selectedId) {
        setSelectedId('');
      }
      return;
    }
    if (!macros.some((macro) => macro.id === selectedId)) {
      setSelectedId(macros[0].id);
    }
  }, [macros, selectedId]);

  const selected = macros.find((macro) => macro.id === selectedId) ?? null;

  const updateMacro = (id: string, updater: (macro: Macro) => Macro) => {
    onChange(macros.map((macro) => (macro.id === id ? updater(macro) : macro)));
  };

  const updateStep = (macroId: string, index: number, patch: Partial<MacroStep>) => {
    updateMacro(macroId, (macro) => ({
      ...macro,
      steps: macro.steps.map((step, position) =>
        position === index ? { ...step, ...patch } : step,
      ),
    }));
  };

  const moveStep = (macroId: string, index: number, direction: -1 | 1) => {
    updateMacro(macroId, (macro) => {
      const target = index + direction;
      if (target < 0 || target >= macro.steps.length) {
        return macro;
      }
      const steps = [...macro.steps];
      [steps[index], steps[target]] = [steps[target], steps[index]];
      return { ...macro, steps };
    });
  };

  const removeStep = (macroId: string, index: number) => {
    updateMacro(macroId, (macro) => ({
      ...macro,
      steps: macro.steps.filter((_, position) => position !== index),
    }));
  };

  const addStep = (macroId: string) => {
    updateMacro(macroId, (macro) => ({
      ...macro,
      steps: [...macro.steps, { from: 0, to: 0, insert: '' }],
    }));
  };

  const deleteMacro = (id: string) => {
    onChange(macros.filter((macro) => macro.id !== id));
  };

  const footer = (
    <>
      <button type="button" onClick={onImport}>
        {t("Importar JSON…")}
      </button>
      <button type="button" onClick={onExport} disabled={macros.length === 0}>
        {t("Exportar JSON…")}
      </button>
      <span className="spacer" />
      <button type="button" className="primary" onClick={onClose}>
        {t("Cerrar")}
      </button>
    </>
  );

  return (
    <Dialog title={t("Macros")} width={760} onClose={onClose} footer={footer}>
      <div className="macros-view">
        <div className="macros-toolbar">
          {recording ? (
            <button type="button" className="danger" onClick={onStopRecord}>
              {t("Detener grabación")}
            </button>
          ) : (
            <button type="button" className="primary" onClick={onRecord}>
              {t("● Grabar nueva macro")}
            </button>
          )}
          <span className="macros-hint">
            {recording
              ? t("Grabando: edita el documento y pulsa «Detener grabación».")
              : t("Una macro guarda los cambios de texto que hagas mientras grabas.")}
          </span>
        </div>
        {macros.length === 0 && (
          <p className="side-hint">{t("No hay macros guardadas. Graba una o importa un archivo JSON.")}</p>
        )}
        {macros.length > 0 && (
          <div className="macros-layout">
            <div className="macros-list" role="listbox" aria-label={t("Macros guardadas")}>
              {macros.map((macro) => (
                <button
                  key={macro.id}
                  type="button"
                  role="option"
                  aria-selected={macro.id === selectedId}
                  className={`macro-item ${macro.id === selectedId ? 'active' : ''}`}
                  onClick={() => setSelectedId(macro.id)}
                >
                  <span className="macro-name">{macro.name}</span>
                  <span className="macro-count">{macro.steps.length} {t("paso(s)")}</span>
                </button>
              ))}
            </div>
            {selected && (
              <div className="macro-editor">
                <div className="macro-header">
                  <label>
                    {t("Nombre")}
                    <input
                      type="text"
                      value={selected.name}
                      maxLength={80}
                      onChange={(event) =>
                        updateMacro(selected.id, (macro) => ({
                          ...macro,
                          name: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className="primary"
                    disabled={selected.steps.length === 0}
                    onClick={() => onPlay(selected)}
                  >
                    {t("▶ Reproducir")}
                  </button>
                  <button type="button" className="danger" onClick={() => deleteMacro(selected.id)}>
                    {t("Eliminar")}
                  </button>
                </div>
                <div className="macro-steps" role="table" aria-label={t("Pasos de la macro")}>
                  {selected.steps.length === 0 && (
                    <p className="side-hint">{t("Esta macro no tiene pasos. Añade uno o graba otra.")}</p>
                  )}
                  {selected.steps.map((step, index) => (
                    <div key={index} className="macro-step" role="row">
                      <span className="macro-step-index">{index + 1}</span>
                      <span className="macro-step-kind">{describeStep(step)}</span>
                      <label className="macro-step-field">
                        {t("Desde")}
                        <input
                          type="number"
                          min={0}
                          value={step.from}
                          onChange={(event) =>
                            updateStep(selected.id, index, {
                              from: Math.max(0, Number(event.target.value) || 0),
                            })
                          }
                        />
                      </label>
                      <label className="macro-step-field">
                        {t("Hasta")}
                        <input
                          type="number"
                          min={0}
                          value={step.to}
                          onChange={(event) =>
                            updateStep(selected.id, index, {
                              to: Math.max(0, Number(event.target.value) || 0),
                            })
                          }
                        />
                      </label>
                      <label className="macro-step-field grow">
                        {t("Texto")}
                        <input
                          type="text"
                          value={step.insert}
                          onChange={(event) =>
                            updateStep(selected.id, index, { insert: event.target.value })
                          }
                        />
                      </label>
                      <div className="macro-step-actions">
                        <button
                          type="button"
                          title={t("Subir paso")}
                          aria-label={t("Subir paso")}
                          disabled={index === 0}
                          onClick={() => moveStep(selected.id, index, -1)}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          title={t("Bajar paso")}
                          aria-label={t("Bajar paso")}
                          disabled={index === selected.steps.length - 1}
                          onClick={() => moveStep(selected.id, index, 1)}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          title={t("Quitar paso")}
                          aria-label={t("Quitar paso")}
                          onClick={() => removeStep(selected.id, index)}
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <button type="button" onClick={() => addStep(selected.id)}>
                  {t("+ Añadir paso")}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}
