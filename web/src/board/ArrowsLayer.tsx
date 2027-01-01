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
  onTruncateArrow?: (arrowId: string) => void;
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
  ({
    orientation,
    arrows,
    pendingLockArrowId,
    draftArrow,
    onToggleArrowLock,
    onTruncateArrow,
  }) => {
    const renderArrow = (
      key: string,
      from: string,
      to: string,
      color: AnnotationColor,
      order?: number,
      locked?: boolean,
      isPending?: boolean,
      arrowId?: string,
      isDraft?: boolean,
      customLabel?: string,
      dashed?: boolean
    ) => {
      if (from === to) return null;
      const geom = computeArrowGeometry(from, to, orientation);
      const polyPoints = geom.points.map(([x, y]) => `${x},${y}`).join(' ');
      const headPoints = buildArrowHeadPolygon(geom.tip, geom.angleRad);
      const strokeColor = ARROW_VAR[color];
      const badgeText = customLabel ?? (order !== undefined ? String(order) : undefined);
      const isAnalysisArrow = Boolean(
        arrowId?.startsWith('sf-') || arrowId?.startsWith('rev-')
      );

      return (
        <g key={key} opacity={isDraft ? 0.58 : 0.92}>
          <polyline
            points={polyPoints}
            fill="none"
            stroke={strokeColor}
            strokeWidth={locked ? 19 : 16}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={isPending || dashed ? '16 9' : undefined}
          />
          <polygon points={headPoints} fill={strokeColor} />

          {badgeText !== undefined && (
            <g
              transform={`translate(${geom.badgePos[0]}, ${geom.badgePos[1]})`}
              style={{
                pointerEvents: arrowId && !isAnalysisArrow ? 'auto' : 'none',
                cursor: arrowId && !isAnalysisArrow ? 'pointer' : 'default',
              }}
              onPointerDown={(e) => {
                if (!arrowId || isAnalysisArrow) return;
                if (e.button === 0) {
                  e.stopPropagation();
                  onToggleArrowLock(arrowId);
                } else if (e.button === 2 && onTruncateArrow) {
                  e.stopPropagation();
                  onTruncateArrow(arrowId);
                }
              }}
            >
              <circle
                r={locked ? 18.5 : 16}
                fill="#0f172a"
                stroke={strokeColor}
                strokeWidth={locked ? 4.2 : 3}
              />
              <text
                x="0"
                y="1"
                textAnchor="middle"
                dominantBaseline="central"
                fill="#ffffff"
                fontSize={badgeText.length > 1 ? '14' : '17'}
                fontWeight="800"
                fontFamily="system-ui, sans-serif"
              >
                {badgeText}
              </text>
              {locked && !isAnalysisArrow && (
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
            false,
            arrow.label,
            arrow.dashed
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
