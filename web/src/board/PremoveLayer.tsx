import React from 'react';
import { squareToGridPos, type BoardOrientation, type PremoveItem } from '@eleitochess/shared';

interface PremoveLayerProps {
  orientation: BoardOrientation;
  premoveQueue: PremoveItem[];
}

export const PremoveLayer: React.FC<PremoveLayerProps> = ({ orientation, premoveQueue }) => {
  if (premoveQueue.length === 0) return null;

  return (
    <div className="board-layer pointer-events-none" aria-hidden="true">
      {premoveQueue.map((pm, idx) => {
        const fromPos = squareToGridPos(pm.from, orientation);
        const toPos = squareToGridPos(pm.to, orientation);
        return (
          <React.Fragment key={`${pm.from}-${pm.to}-${idx}`}>
            <div
              className="board-cell-overlay premove-from-cell"
              style={{ left: `${fromPos.col * 12.5}%`, top: `${fromPos.row * 12.5}%` }}
            />
            <div
              className="board-cell-overlay premove-to-cell"
              style={{ left: `${toPos.col * 12.5}%`, top: `${toPos.row * 12.5}%` }}
            >
              <span className="premove-order-badge">{idx + 1}</span>
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
};
