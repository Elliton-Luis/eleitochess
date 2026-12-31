import React from 'react';
import {
  squareToGridPos,
  type AnnotationColor,
  type BoardOrientation,
  type SquareMarker,
} from '@eleitochess/shared';

const MARKER_BG: Record<AnnotationColor, string> = {
  red: 'rgba(239, 68, 68, 0.56)',
  blue: 'rgba(59, 130, 246, 0.56)',
  green: 'rgba(34, 197, 94, 0.56)',
};

const MARKER_BORDER: Record<AnnotationColor, string> = {
  red: '#fca5a5',
  blue: '#93c5fd',
  green: '#86efac',
};

interface MarkersLayerProps {
  orientation: BoardOrientation;
  markers: SquareMarker[];
}

export const MarkersLayer: React.FC<MarkersLayerProps> = ({ orientation, markers }) => {
  if (markers.length === 0) return null;

  return (
    <div className="board-layer pointer-events-none" aria-hidden="true">
      {markers.map((m) => {
        const pos = squareToGridPos(m.square, orientation);
        return (
          <div
            key={m.square}
            className="board-cell-overlay"
            style={{
              left: `${pos.col * 12.5}%`,
              top: `${pos.row * 12.5}%`,
              backgroundColor: MARKER_BG[m.color],
              boxShadow: m.locked ? `inset 0 0 0 3px ${MARKER_BORDER[m.color]}` : undefined,
            }}
          >
            {m.locked && (
              <span className="marker-lock-pill" title="Marcação travada">
                🔒
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
};
