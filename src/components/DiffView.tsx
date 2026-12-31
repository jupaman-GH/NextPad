import { t } from '../lib/i18n';
import { useMemo } from 'react';
import { diffLines } from '../lib/diff';
import { Dialog } from './Dialog';

interface Props {
  leftTitle: string;
  rightTitle: string;
  leftText: string;
  rightText: string;
  onClose: () => void;
}

/** Compara dos archivos línea por línea y muestra el resultado. */
export function DiffView({ leftTitle, rightTitle, leftText, rightText, onClose }: Props) {
  const result = useMemo(() => diffLines(leftText, rightText), [leftText, rightText]);

  return (
    <Dialog
      title={t("Comparar archivos")}
      width={900}
      onClose={onClose}
      footer={
        <button type="button" className="primary" onClick={onClose}>
          {t("Cerrar")}
        </button>
      }
    >
      <div className="diff-view" aria-label={t("Diferencias entre archivos")}>
        <div className="diff-head">
          <div className="diff-title" title={leftTitle}>
            <span className="diff-tag left">A</span>
            {leftTitle}
          </div>
          <div className="diff-title" title={rightTitle}>
            <span className="diff-tag right">B</span>
            {rightTitle}
          </div>
        </div>
        <div className="diff-summary">
          {result.changed ? (
            <>
              <span className="diff-stat add">+{result.added} {t("añadidas")}</span>
              <span className="diff-stat del">−{result.removed} {t("eliminadas")}</span>
            </>
          ) : (
            <span className="diff-stat same">{t("Los archivos son idénticos.")}</span>
          )}
        </div>
        <div className="diff-body" role="table" aria-label={t("Líneas comparadas")}>
          {result.lines.map((line, position) => (
            <div key={position} className={`diff-row ${line.type}`} role="row">
              <span className="diff-sign" aria-hidden="true">
                {line.type === 'add' ? '+' : line.type === 'del' ? '−' : ' '}
              </span>
              <span className="diff-num">{line.left ?? ''}</span>
              <span className="diff-num">{line.right ?? ''}</span>
              <span className="diff-text">{line.text || ' '}</span>
            </div>
          ))}
        </div>
      </div>
    </Dialog>
  );
}
