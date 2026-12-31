import React from 'react';
import { squareToGridPos, type BoardOrientation, type PremoveItem } from '@eleitochess/shared';

interface PremoveLayerProps {
  orientation: BoardOrientation;
  premoveQueue: PremoveItem[];
}

export const PremoveLayer: React.FC<PremoveLayerProps> = React.memo(
  ({ orientation, premoveQueue }) => {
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
                style={{ transform: `translate3d(${fromPos.col * 100}%, ${fromPos.row * 100}%, 0)` }}
              />
              <div
                className="board-cell-overlay premove-to-cell"
                style={{ transform: `translate3d(${toPos.col * 100}%, ${toPos.row * 100}%, 0)` }}
              >
                <span className="premove-order-badge">{idx + 1}</span>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    );
  }
);

PremoveLayer.displayName = 'PremoveLayer';
