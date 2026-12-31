import React from 'react';
import {
  squareToGridPos,
  type AnnotationColor,
  type BoardOrientation,
  type SquareMarker,
} from '@eleitochess/shared';

const MARKER_BG: Record<AnnotationColor, string> = {
  red: 'color-mix(in srgb, var(--arrow-red, #ef4444) 55%, transparent)',
  blue: 'color-mix(in srgb, var(--arrow-blue, #3b82f6) 55%, transparent)',
  green: 'color-mix(in srgb, var(--arrow-green, #22c55e) 55%, transparent)',
};

const MARKER_BORDER: Record<AnnotationColor, string> = {
  red: 'var(--arrow-red, #ef4444)',
  blue: 'var(--arrow-blue, #3b82f6)',
  green: 'var(--arrow-green, #22c55e)',
};

interface MarkersLayerProps {
  orientation: BoardOrientation;
  markers: SquareMarker[];
}

export const MarkersLayer: React.FC<MarkersLayerProps> = React.memo(({ orientation, markers }) => {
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
              transform: `translate3d(${pos.col * 100}%, ${pos.row * 100}%, 0)`,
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
});

MarkersLayer.displayName = 'MarkersLayer';
