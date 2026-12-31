import React from 'react';
import {
  computeArrowGeometry,
  type AnnotationColor,
  type BoardArrow,
  type BoardOrientation,
} from '@eleitochess/shared';

const ARROW_VAR: Record<AnnotationColor, string> = {
  red: 'var(--arrow-red, #ef4444)',
  blue: 'var(--arrow-blue, #3b82f6)',
  green: 'var(--arrow-green, #22c55e)',
};

interface ArrowsLayerProps {
  orientation: BoardOrientation;
  arrows: BoardArrow[];
  pendingLockArrowId: string | null;
  draftArrow: { from: string; to: string; color: AnnotationColor } | null;
  onToggleArrowLock: (arrowId: string) => void;
}

function buildArrowHeadPolygon(tip: [number, number], angleRad: number): string {
  const headLen = 34;
  const halfWidth = 22;
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);

  const bx = tip[0] - cos * headLen;
  const by = tip[1] - sin * headLen;
  const lx = bx - sin * halfWidth;
  const ly = by + cos * halfWidth;
  const rx = bx + sin * halfWidth;
  const ry = by - cos * halfWidth;

  return `${tip[0]},${tip[1]} ${lx},${ly} ${rx},${ry}`;
}

export const ArrowsLayer: React.FC<ArrowsLayerProps> = React.memo(
  ({ orientation, arrows, pendingLockArrowId, draftArrow, onToggleArrowLock }) => {
    const renderArrow = (
      key: string,
      from: string,
      to: string,
      color: AnnotationColor,
      order?: number,
      locked?: boolean,
      isPending?: boolean,
      arrowId?: string,
      isDraft?: boolean
    ) => {
      if (from === to) return null;
      const geom = computeArrowGeometry(from, to, orientation);
      const polyPoints = geom.points.map(([x, y]) => `${x},${y}`).join(' ');
      const headPoints = buildArrowHeadPolygon(geom.tip, geom.angleRad);
      const strokeColor = ARROW_VAR[color];

      return (
        <g key={key} opacity={isDraft ? 0.58 : 0.9}>
          <polyline
            points={polyPoints}
            fill="none"
            stroke={strokeColor}
            strokeWidth={locked ? 19 : 16}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={isPending ? '16 8' : undefined}
          />
          <polygon points={headPoints} fill={strokeColor} />

          {order !== undefined && (
            <g
              transform={`translate(${geom.badgePos[0]}, ${geom.badgePos[1]})`}
              style={{
                pointerEvents: arrowId ? 'auto' : 'none',
                cursor: arrowId ? 'pointer' : 'default',
              }}
              onPointerDown={(e) => {
                if (e.button === 0 && arrowId) {
                  e.stopPropagation();
                  onToggleArrowLock(arrowId);
                }
              }}
            >
              <circle
                r={locked ? 18 : 15.5}
                fill={strokeColor}
                stroke={locked ? '#fef08a' : '#ffffff'}
                strokeWidth={locked ? 3.5 : 2.2}
              />
              <text
                x="0"
                y="1"
                textAnchor="middle"
                dominantBaseline="central"
                fill="#ffffff"
                fontSize="17"
                fontWeight="800"
                fontFamily="system-ui, sans-serif"
              >
                {order}
              </text>
              {locked && (
                <circle cx="13" cy="-13" r="6" fill="#facc15" stroke="#18181b" strokeWidth="1.5" />
              )}
            </g>
          )}
        </g>
      );
    };

    return (
      <svg className="board-layer arrows-svg-layer" viewBox="0 0 800 800" aria-hidden="true">
        {arrows.map((arrow) =>
          renderArrow(
            arrow.id,
            arrow.from,
            arrow.to,
            arrow.color,
            arrow.order,
            arrow.locked,
            arrow.id === pendingLockArrowId,
            arrow.id,
            false
          )
        )}
        {draftArrow &&
          draftArrow.from !== draftArrow.to &&
          renderArrow(
            'draft-arrow',
            draftArrow.from,
            draftArrow.to,
            draftArrow.color,
            undefined,
            false,
            false,
            undefined,
            true
          )}
      </svg>
    );
  }
);

ArrowsLayer.displayName = 'ArrowsLayer';
