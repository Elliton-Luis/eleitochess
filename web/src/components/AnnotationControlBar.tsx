import React from 'react';
import type { AnnotationColor, AnnotationsState } from '@eleitochess/shared';
import { BiIcon } from './BiIcon.tsx';

const COLOR_OPTIONS: Array<{ id: AnnotationColor; label: string; varName: string }> = [
  { id: 'red', label: 'Vermelho', varName: 'var(--arrow-red, #ef4444)' },
  { id: 'blue', label: 'Azul (Alt)', varName: 'var(--arrow-blue, #3b82f6)' },
  { id: 'green', label: 'Verde (Shift)', varName: 'var(--arrow-green, #22c55e)' },
];

const DOT_BG: Record<AnnotationColor, string> = {
  red: 'var(--arrow-red, #ef4444)',
  blue: 'var(--arrow-blue, #3b82f6)',
  green: 'var(--arrow-green, #22c55e)',
};

interface AnnotationControlBarProps {
  annotations: AnnotationsState;
  drawMode: boolean;
  drawLockAll: boolean;
  annotationColor: AnnotationColor;
  onSelectColor: (c: AnnotationColor) => void;
  onToggleDrawLockAll: () => void;
  onExitDrawMode: () => void;
  onUndoAnnotation: () => void;
  onTruncateArrowAt: (index: number) => void;
  onClearAll: () => void;
}

export const AnnotationControlBar: React.FC<AnnotationControlBarProps> = ({
  annotations,
  drawMode,
  drawLockAll,
  annotationColor,
  onSelectColor,
  onToggleDrawLockAll,
  onExitDrawMode,
  onUndoAnnotation,
  onTruncateArrowAt,
  onClearAll,
}) => {
  const arrowCount = annotations.arrows.length;
  const markerCount = annotations.markers.length;
  const hasAnything = arrowCount > 0 || markerCount > 0;

  if (!hasAnything && !drawMode) return null;

  return (
    <div className="annotation-control-bar" role="region" aria-label="Controles de setas e marcações">
      <div className="annotation-bar-main">
        {drawMode && (
          <div className="annotation-draw-tools">
            <div className="color-dots">
              {COLOR_OPTIONS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`color-dot-btn ${annotationColor === c.id ? 'active' : ''}`}
                  style={{ background: c.varName }}
                  title={c.label}
                  onClick={() => onSelectColor(c.id)}
                />
              ))}
            </div>
            <button
              type="button"
              className={`btn btn-xs ${drawLockAll ? 'btn-primary' : 'btn-secondary'}`}
              onClick={onToggleDrawLockAll}
              title="Travar setas automaticamente ao desenhar"
            >
              <BiIcon name={drawLockAll ? 'lock' : 'unlock'} fill={drawLockAll} />{' '}
              {drawLockAll ? 'Travar ON' : 'Temp'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-xs"
              onClick={onExitDrawMode}
            >
              <BiIcon name="check-circle" fill /> Sair desenho
            </button>
          </div>
        )}

        {hasAnything && (
          <div className="annotation-actions-row">
            <button
              type="button"
              className="btn btn-secondary btn-sm annotation-undo-btn"
              onClick={onUndoAnnotation}
              title="Voltar 1 seta (ou última marcação)"
            >
              <BiIcon name="arrow-counterclockwise" /> Voltar seta
            </button>

            <button
              type="button"
              className="btn-clear-annotations-big"
              onClick={() => {
                onClearAll();
                if (drawMode) onExitDrawMode();
              }}
              title="Remover todas as setas e marcações do tabuleiro"
            >
              <span className="big-x-glyph" aria-hidden="true">
                <BiIcon name="x-lg" />
              </span>
              <span>Limpar {arrowCount > 0 && markerCount > 0 ? 'setas e casas' : arrowCount > 0 ? 'setas' : 'marcações'}</span>
            </button>
          </div>
        )}

        {!hasAnything && drawMode && (
          <button
            type="button"
            className="btn-clear-annotations-big"
            onClick={onExitDrawMode}
            title="Desativar modo de setas e marcações"
          >
            <span className="big-x-glyph" aria-hidden="true">
              <BiIcon name="x-lg" />
            </span>
            <span>Desativar setas</span>
          </button>
        )}
      </div>

      {/* Sequence chips: clicking #k cuts #k and everything after it upwards! */}
      {(arrowCount > 0 || markerCount > 0) && (
        <div className="annotation-chips-row">
          {annotations.arrows.map((arrow, idx) => (
            <button
              key={arrow.id}
              type="button"
              className="annotation-seq-chip"
              onClick={() => onTruncateArrowAt(idx)}
              title={`Remover seta ${arrow.order}' e todas acima (${arrow.order}' em diante)`}
            >
              <span
                className="annotation-chip-dot"
                style={{ background: DOT_BG[arrow.color] }}
              />
              <strong>{arrow.order}&apos;</strong>
              <span>
                {arrow.from}→{arrow.to}
              </span>
              {arrow.locked && <span className="annotation-chip-lock">🔒</span>}
              <span className="annotation-chip-x">✕</span>
            </button>
          ))}
          {markerCount > 0 && (
            <span className="annotation-marker-pill">
              🎯 {markerCount} {markerCount === 1 ? 'casa marcada' : 'casas marcadas'}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
