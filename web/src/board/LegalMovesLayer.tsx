import React from 'react';
import { squareToGridPos, type BoardOrientation, type LegalTarget } from '@eleitochess/shared';

interface LegalMovesLayerProps {
  orientation: BoardOrientation;
  legalTargets: LegalTarget[];
  premoveTargets: string[];
}

export const LegalMovesLayer: React.FC<LegalMovesLayerProps> = React.memo(
  ({ orientation, legalTargets, premoveTargets }) => {
    if (legalTargets.length === 0 && premoveTargets.length === 0) return null;

    return (
      <div className="board-layer pointer-events-none" aria-hidden="true">
        {legalTargets.map((target) => {
          const pos = squareToGridPos(target.to, orientation);
          return (
            <div
              key={`legal-${target.to}`}
              className="board-cell-overlay"
              style={{
                transform: `translate3d(${pos.col * 100}%, ${pos.row * 100}%, 0)`,
              }}
            >
              <div className={target.isCapture ? 'legal-capture-ring' : 'legal-move-dot'} />
            </div>
          );
        })}

        {premoveTargets.map((sq) => {
          const pos = squareToGridPos(sq, orientation);
          return (
            <div
              key={`pm-target-${sq}`}
              className="board-cell-overlay"
              style={{
                transform: `translate3d(${pos.col * 100}%, ${pos.row * 100}%, 0)`,
              }}
            >
              <div className="premove-target-dot" />
            </div>
          );
        })}
      </div>
    );
  }
);

LegalMovesLayer.displayName = 'LegalMovesLayer';
