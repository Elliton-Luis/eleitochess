import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildGhostBoardPieces,
  computeFogVisibleSquares,
  getBoardPieces,
  getKingSquareInCheck,
  getLegalTargetsFromSquare,
  getOrderedSquares,
  getPremoveTargetsFromSquare,
  isLightSquare,
  isPremovePromotion,
  isPromotionMove,
  normalizedPointToSquare,
  squareToGridPos,
  type AnnotationColor,
  type AnnotationsState,
  type BoardOrientation,
  type Color,
  type PieceOnSquare,
  type PieceSymbol,
  type PremoveItem,
} from '@eleitochess/shared';
import type { PieceStyle } from '../lib/themes.ts';
import { triggerHaptic } from '../lib/deviceUX.ts';
import { ArrowsLayer } from './ArrowsLayer.tsx';
import { LegalMovesLayer } from './LegalMovesLayer.tsx';
import { MarkersLayer } from './MarkersLayer.tsx';
import { ChessPieceSvg } from './pieces.tsx';
import { PremoveLayer } from './PremoveLayer.tsx';

type PromotionPiece = Exclude<PieceSymbol, 'p' | 'k'>;

interface ChessBoardProps {
  fen: string;
  turn: Color;
  orientation: BoardOrientation;
  mySeat: Color | null;
  isPlaying: boolean;
  viewOnly?: boolean;
  /** Ergonomic touch/click drawing mode (great on phones: tap=mark, drag=arrow, no accidental moves!) */
  drawMode?: boolean;
  drawLockAll?: boolean;
  /** Visual test/simulation sandbox mode (distinct border/glow) */
  sandboxMode?: boolean;
  /** Rotate top player's pieces 180deg for face-to-face play on one phone */
  flipTopPieces?: boolean;
  /** Anti-Missclick mode: requires confirming a move before submitting (OFF by default) */
  confirmMove?: boolean;
  /** Square of the defeated King when the match ends in checkmate (topples the King on its side!) */
  checkmatedKingSquare?: string | null;
  /** Fog of War mode: when set to a Color, hides all squares & enemy pieces outside that player's sight */
  fogOfWarViewer?: Color | null;
  lastMove?: { from: string; to: string } | null;
  pieceStyle: PieceStyle;
  showCoords?: boolean;
  showLegalGuides?: boolean;
  annotations: AnnotationsState;
  selectedAnnotationColor: AnnotationColor;
  premoveQueue: PremoveItem[];
  onPlayMove: (from: string, to: string, promotion?: PromotionPiece) => void;
  onEnqueuePremove: (item: PremoveItem) => void;
  onClearPremoves: () => void;
  onRightSquareClick: (square: string, color: AnnotationColor) => void;
  onDrawArrow: (
    from: string,
    to: string,
    color: AnnotationColor,
    lockImmediately: boolean
  ) => void;
  onLeftBoardClick: () => boolean;
  onToggleArrowLock: (arrowId: string) => void;
  onTruncateArrow?: (arrowId: string) => void;
}

const PROMO_OPTIONS: PromotionPiece[] = ['q', 'r', 'b', 'n'];

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  turn,
  orientation,
  mySeat,
  isPlaying,
  viewOnly = false,
  drawMode = false,
  drawLockAll = false,
  sandboxMode = false,
  flipTopPieces = false,
  confirmMove = false,
  checkmatedKingSquare = null,
  fogOfWarViewer = null,
  lastMove,
  pieceStyle,
  showCoords = true,
  showLegalGuides = true,
  annotations,
  selectedAnnotationColor,
  premoveQueue,
  onPlayMove,
  onEnqueuePremove,
  onClearPremoves,
  onRightSquareClick,
  onDrawArrow,
  onLeftBoardClick,
  onToggleArrowLock,
  onTruncateArrow,
}) => {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [pendingPromo, setPendingPromo] = useState<{
    from: string;
    to: string;
    isPremove: boolean;
  } | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{
    from: string;
    to: string;
    promotion?: PromotionPiece;
  } | null>(null);

  useEffect(() => {
    setSelectedSquare(null);
    setPendingPromo(null);
    setPendingConfirm(null);
  }, [fen]);

  const [dragging, setDragging] = useState<{
    from: string;
    piece: PieceOnSquare;
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);

  const [draftArrow, setDraftArrow] = useState<{
    from: string;
    to: string;
    color: AnnotationColor;
  } | null>(null);

  const rightDragRef = useRef<{
    from: string;
    color: AnnotationColor;
    lockImmediately: boolean;
  } | null>(null);

  const isMyTurn = Boolean(!viewOnly && isPlaying && mySeat && turn === mySeat);
  const canPremove = Boolean(!viewOnly && isPlaying && mySeat && turn !== mySeat);

  const orderedSquares = useMemo(() => getOrderedSquares(orientation), [orientation]);

  const pieces = useMemo(() => {
    if (canPremove && mySeat && premoveQueue.length > 0) {
      return buildGhostBoardPieces(fen, mySeat, premoveQueue);
    }
    return getBoardPieces(fen);
  }, [fen, canPremove, mySeat, premoveQueue]);

  const pieceMap = useMemo(() => {
    const map = new Map<string, PieceOnSquare>();
    for (const p of pieces) map.set(p.square, p);
    return map;
  }, [pieces]);

  const kingInCheckSq = useMemo(() => getKingSquareInCheck(fen), [fen]);

  const fogVisibleSquares = useMemo(
    () => (fogOfWarViewer ? computeFogVisibleSquares(fen, fogOfWarViewer) : null),
    [fen, fogOfWarViewer]
  );

  const legalTargets = useMemo(() => {
    if (!showLegalGuides || !selectedSquare || !isMyTurn) return [];
    const p = pieceMap.get(selectedSquare);
    if (!p || p.color !== mySeat) return [];
    return getLegalTargetsFromSquare(fen, selectedSquare);
  }, [showLegalGuides, selectedSquare, isMyTurn, pieceMap, mySeat, fen]);

  const premoveTargets = useMemo(() => {
    if (!showLegalGuides || !selectedSquare || !canPremove || !mySeat) return [];
    const p = pieceMap.get(selectedSquare);
    if (!p || p.color !== mySeat) return [];
    return getPremoveTargetsFromSquare(fen, mySeat, premoveQueue, selectedSquare);
  }, [showLegalGuides, selectedSquare, canPremove, mySeat, pieceMap, fen, premoveQueue]);

  const pointToSquare = useCallback(
    (clientX: number, clientY: number): string | null => {
      const el = boardRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      const normX = (clientX - rect.left) / rect.width;
      const normY = (clientY - rect.top) / rect.height;
      return normalizedPointToSquare(normX, normY, orientation);
    },
    [orientation]
  );

  const resolveRightColor = useCallback(
    (e: React.PointerEvent): AnnotationColor => {
      if (e.altKey) return 'blue';
      if (e.shiftKey) return 'green';
      return selectedAnnotationColor;
    },
    [selectedAnnotationColor]
  );

  const attemptMoveOrPremove = useCallback(
    (from: string, to: string): boolean => {
      if (from === to) return false;
      if (isMyTurn) {
        const targets = getLegalTargetsFromSquare(fen, from);
        if (!targets.some((t) => t.to === to)) return false;
        if (isPromotionMove(fen, from, to)) {
          setPendingPromo({ from, to, isPremove: false });
          return true;
        }
        if (confirmMove && !sandboxMode) {
          triggerHaptic('confirm');
          setPendingConfirm({ from, to });
          setSelectedSquare(null);
          return true;
        }
        onPlayMove(from, to);
        setSelectedSquare(null);
        return true;
      }

      if (canPremove && mySeat) {
        const targets = getPremoveTargetsFromSquare(fen, mySeat, premoveQueue, from);
        if (!targets.includes(to)) return false;
        const moving = pieceMap.get(from);
        if (moving && isPremovePromotion(moving.type, mySeat, to)) {
          setPendingPromo({ from, to, isPremove: true });
          return true;
        }
        onEnqueuePremove({ from, to });
        setSelectedSquare(null);
        return true;
      }

      return false;
    },
    [isMyTurn, canPremove, mySeat, fen, premoveQueue, pieceMap, confirmMove, sandboxMode, onPlayMove, onEnqueuePremove]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pendingPromo) return;
    const sq = pointToSquare(e.clientX, e.clientY);
    if (!sq) return;

    if (e.button === 2) {
      e.preventDefault();
      const color = resolveRightColor(e);
      rightDragRef.current = { from: sq, color, lockImmediately: false };
      setDraftArrow({ from: sq, to: sq, color });
      setSelectedSquare(null);
      return;
    }

    if (e.button === 0 && rightDragRef.current) {
      rightDragRef.current.lockImmediately = true;
      return;
    }

    // Ergonomic Mobile/Touch Draw Mode: left click or touch draws markers & arrows directly!
    if (drawMode && e.button === 0) {
      e.preventDefault();
      rightDragRef.current = {
        from: sq,
        color: selectedAnnotationColor,
        lockImmediately: drawLockAll,
      };
      setDraftArrow({ from: sq, to: sq, color: selectedAnnotationColor });
      setSelectedSquare(null);
      (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
      return;
    }

    if (e.button !== 0) return;

    const lockedPending = onLeftBoardClick();
    if (lockedPending) {
      setSelectedSquare(null);
      return;
    }

    if (viewOnly) return;

    // Anti-missclick: tapping the destination square again confirms immediately; tapping elsewhere cancels
    if (pendingConfirm) {
      if (sq === pendingConfirm.to) {
        onPlayMove(pendingConfirm.from, pendingConfirm.to, pendingConfirm.promotion);
        setPendingConfirm(null);
        return;
      }
      setPendingConfirm(null);
    }

    if (selectedSquare && selectedSquare !== sq) {
      if (attemptMoveOrPremove(selectedSquare, sq)) {
        return;
      }
    }

    const piece = pieceMap.get(sq);
    if (piece && mySeat && piece.color === mySeat && (isMyTurn || canPremove)) {
      setSelectedSquare(sq);
      const rect = boardRef.current!.getBoundingClientRect();
      setDragging({
        from: sq,
        piece,
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        moved: false,
      });
      (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    } else {
      setSelectedSquare(null);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (rightDragRef.current) {
      const sq = pointToSquare(e.clientX, e.clientY);
      if (sq) {
        setDraftArrow({
          from: rightDragRef.current.from,
          to: sq,
          color: rightDragRef.current.color,
        });
      }
      return;
    }

    if (dragging && boardRef.current) {
      const rect = boardRef.current.getBoundingClientRect();
      const nx = e.clientX - rect.left;
      const ny = e.clientY - rect.top;
      setDragging((prev) =>
        prev
          ? {
              ...prev,
              x: nx,
              y: ny,
              moved: prev.moved || Math.hypot(nx - prev.x, ny - prev.y) > 4,
            }
          : null
      );
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.button === 2 || (drawMode && e.button === 0)) && rightDragRef.current) {
      const sq = pointToSquare(e.clientX, e.clientY) ?? rightDragRef.current.from;
      const { from, color, lockImmediately } = rightDragRef.current;
      rightDragRef.current = null;
      setDraftArrow(null);

      if (from === sq) {
        if (!drawMode && premoveQueue.length > 0 && !viewOnly) {
          onClearPremoves();
          return;
        }
        onRightSquareClick(sq, color);
      } else {
        onDrawArrow(from, sq, color, lockImmediately);
      }
      return;
    }

    if (dragging) {
      const targetSq = pointToSquare(e.clientX, e.clientY);
      const fromSq = dragging.from;
      const didDrag = dragging.moved;
      setDragging(null);

      if (targetSq && targetSq !== fromSq && didDrag) {
        attemptMoveOrPremove(fromSq, targetSq);
      }
    }
  };

  const renderCoordLabels = (sq: string, row: number, col: number) => {
    if (!showCoords) return null;
    const fileChar = sq[0];
    const rankChar = sq[1];
    let topLeft: string | null = null;
    let bottomRight: string | null = null;

    if (orientation === 'side') {
      if (col === 0) topLeft = fileChar;
      if (row === 7) bottomRight = rankChar;
    } else {
      if (col === 0) topLeft = rankChar;
      if (row === 7) bottomRight = fileChar;
    }

    return (
      <>
        {topLeft && <span className="coord-label coord-tl">{topLeft}</span>}
        {bottomRight && <span className="coord-label coord-br">{bottomRight}</span>}
      </>
    );
  };

  const promoPos = pendingPromo ? squareToGridPos(pendingPromo.to, orientation) : null;

  return (
    <div
      ref={boardRef}
      className={`chess-board-root ${sandboxMode ? 'is-sandbox-board' : ''}`}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    >
      <div className="chess-grid">
        {orderedSquares.map((sq, idx) => {
          const row = Math.floor(idx / 8);
          const col = idx % 8;
          const light = isLightSquare(sq);
          const isFogged = Boolean(fogVisibleSquares && !fogVisibleSquares.has(sq));
          const isLast = !isFogged && lastMove && (lastMove.from === sq || lastMove.to === sq);
          const isSelected = selectedSquare === sq;
          const isCheck = !isFogged && kingInCheckSq === sq;
          const isCheckmatedSq = checkmatedKingSquare === sq;
          const isConfirmSq =
            pendingConfirm && (pendingConfirm.from === sq || pendingConfirm.to === sq);

          return (
            <div
              key={sq}
              data-square={sq}
              className={`chess-square ${light ? 'sq-light' : 'sq-dark'} ${
                isLast ? 'sq-last-move' : ''
              } ${isSelected ? 'sq-selected' : ''} ${isCheck ? 'sq-in-check' : ''} ${
                isCheckmatedSq ? 'sq-checkmated-king' : ''
              } ${isConfirmSq ? 'sq-pending-confirm' : ''} ${isFogged ? 'sq-fogged' : ''}`}
            >
              {renderCoordLabels(sq, row, col)}
            </div>
          );
        })}
      </div>

      {!viewOnly && <PremoveLayer orientation={orientation} premoveQueue={premoveQueue} />}

      <MarkersLayer orientation={orientation} markers={annotations.markers} />

      <LegalMovesLayer
        orientation={orientation}
        legalTargets={legalTargets}
        premoveTargets={premoveTargets}
      />

      {/* GPU-accelerated translate3d Pieces Layer (rotates top pieces 180° when tabletop mode is active) */}
      <div className="board-layer pointer-events-none">
        {pieces.map((p) => {
          if (fogVisibleSquares && !fogVisibleSquares.has(p.square)) return null;
          const pos = squareToGridPos(p.square, orientation);
          const isBeingDragged = dragging?.from === p.square && dragging.moved;
          const topColor: Color | null =
            orientation === 'side' ? null : orientation === 'black' ? 'w' : 'b';
          const isUpsideDown = Boolean(flipTopPieces && topColor && p.color === topColor);
          const isToppledKing = Boolean(checkmatedKingSquare && p.type === 'k' && p.square === checkmatedKingSquare);
          return (
            <div
              key={`${p.square}-${p.color}-${p.type}`}
              className={`board-piece-wrap ${isBeingDragged ? 'is-dragging-origin' : ''}`}
              style={{
                transform: `translate3d(${pos.col * 100}%, ${pos.row * 100}%, 0)`,
              }}
            >
              <div
                className={`piece-rot-inner ${isUpsideDown ? 'is-upside-down' : ''} ${
                  isToppledKing ? 'is-king-toppled' : ''
                }`}
              >
                <ChessPieceSvg
                  type={p.type}
                  color={p.color}
                  style={pieceStyle}
                  className="piece-svg"
                />
                {isToppledKing && (
                  <span className="checkmate-king-badge" aria-label="Rei em xeque-mate">
                    #
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {dragging && dragging.moved && (
        <div
          className="dragging-piece-ghost"
          style={{ transform: `translate3d(${dragging.x}px, ${dragging.y}px, 0) translate(-50%, -50%)` }}
        >
          <div
            className={`piece-rot-inner ${
              flipTopPieces &&
              orientation !== 'side' &&
              dragging.piece.color === (orientation === 'black' ? 'w' : 'b')
                ? 'is-upside-down'
                : ''
            }`}
          >
            <ChessPieceSvg
              type={dragging.piece.type}
              color={dragging.piece.color}
              style={pieceStyle}
              className="piece-svg"
            />
          </div>
        </div>
      )}

      <ArrowsLayer
        orientation={orientation}
        arrows={annotations.arrows}
        pendingLockArrowId={annotations.pendingLockArrowId}
        draftArrow={draftArrow}
        onToggleArrowLock={onToggleArrowLock}
        onTruncateArrow={onTruncateArrow}
      />

      {pendingConfirm && (
        <div
          className="confirm-move-floating"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <span className="confirm-move-label">
            🛡️ {pendingConfirm.from.toUpperCase()}→{pendingConfirm.to.toUpperCase()}
          </span>
          <button
            type="button"
            className="btn btn-primary btn-xs confirm-move-yes"
            onClick={() => {
              onPlayMove(pendingConfirm.from, pendingConfirm.to, pendingConfirm.promotion);
              setPendingConfirm(null);
            }}
          >
            ✓ Confirmar
          </button>
          <button
            type="button"
            className="btn btn-danger-ghost btn-xs"
            onClick={() => setPendingConfirm(null)}
          >
            ✕
          </button>
        </div>
      )}

      {pendingPromo && promoPos && mySeat && (
        <div
          className="promo-backdrop"
          onPointerDown={(e) => {
            e.stopPropagation();
            setPendingPromo(null);
          }}
        >
          <div
            className="promo-picker"
            style={{
              left: `${Math.min(75, Math.max(0, promoPos.col * 12.5))}%`,
              top: promoPos.row < 4 ? `${promoPos.row * 12.5}%` : undefined,
              bottom: promoPos.row >= 4 ? `${(7 - promoPos.row) * 12.5}%` : undefined,
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            {PROMO_OPTIONS.map((pieceType) => (
              <button
                key={pieceType}
                type="button"
                className="promo-btn"
                onClick={() => {
                  if (pendingPromo.isPremove) {
                    onEnqueuePremove({
                      from: pendingPromo.from,
                      to: pendingPromo.to,
                      promotion: pieceType,
                    });
                  } else {
                    onPlayMove(pendingPromo.from, pendingPromo.to, pieceType);
                  }
                  setPendingPromo(null);
                  setSelectedSquare(null);
                }}
              >
                <ChessPieceSvg
                  type={pieceType}
                  color={mySeat}
                  style={pieceStyle}
                  className="piece-svg"
                />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
