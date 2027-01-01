import { useCallback, useEffect, useState } from 'react';
import { tryApplyMove, type PieceSymbol } from '@eleitochess/shared';
import { playChessSfx } from '../lib/sound.ts';

export interface SandboxMove {
  from: string;
  to: string;
  san: string;
  fenAfter: string;
}

/**
 * Local non-persisted "Modo Teste" (sandbox exploration) starting from any historical FEN.
 * Moves played here are NEVER saved and never sent to the server.
 */
export function useSandboxMoves(baseFen: string | null) {
  const [moves, setMoves] = useState<SandboxMove[]>([]);
  const [index, setIndex] = useState<number>(0);

  // Reset sandbox whenever the underlying historical position changes
  useEffect(() => {
    setMoves([]);
    setIndex(0);
  }, [baseFen]);

  const isActive = index > 0 && moves.length > 0;
  const activeFen = isActive ? moves[index - 1].fenAfter : baseFen;
  const activeLastMove = isActive
    ? { from: moves[index - 1].from, to: moves[index - 1].to }
    : null;

  const playSandboxMove = useCallback(
    (from: string, to: string, promotion?: Exclude<PieceSymbol, 'p' | 'k'>): boolean => {
      const currentFen = index > 0 && moves[index - 1] ? moves[index - 1].fenAfter : baseFen;
      if (!currentFen) return false;
      const applied = tryApplyMove(currentFen, from, to, promotion);
      if (!applied) return false;

      if (applied.san.includes('+') || applied.san.includes('#')) playChessSfx('check');
      else if (applied.san.startsWith('O-O')) playChessSfx('castle');
      else if (applied.captured) playChessSfx('capture');
      else playChessSfx('move');

      const nextMoves = [
        ...moves.slice(0, index),
        {
          from: applied.from,
          to: applied.to,
          san: applied.san,
          fenAfter: applied.fenAfter,
        },
      ];
      setMoves(nextMoves);
      setIndex(nextMoves.length);
      return true;
    },
    [baseFen, moves, index]
  );

  const undoSandboxMove = useCallback(() => {
    if (index <= 1) {
      setMoves([]);
      setIndex(0);
      return;
    }
    const next = moves.slice(0, index - 1);
    setMoves(next);
    setIndex(next.length);
  }, [moves, index]);

  const stepSandboxBack = useCallback((): boolean => {
    if (index <= 0) return false;
    if (index === 1) {
      setMoves([]);
      setIndex(0);
      return true;
    }
    setIndex((i) => i - 1);
    return true;
  }, [index]);

  const stepSandboxForward = useCallback((): boolean => {
    if (index >= moves.length) return false;
    setIndex((i) => i + 1);
    return true;
  }, [index, moves.length]);

  const jumpToSandboxIndex = useCallback(
    (targetIdx: number) => {
      if (targetIdx <= 0) {
        setMoves([]);
        setIndex(0);
        return;
      }
      setIndex(Math.min(moves.length, targetIdx));
    },
    [moves.length]
  );

  const exitSandbox = useCallback(() => {
    setMoves([]);
    setIndex(0);
  }, []);

  return {
    isActive,
    sandboxMoves: moves,
    sandboxIndex: index,
    activeFen,
    activeLastMove,
    playSandboxMove,
    undoSandboxMove,
    stepSandboxBack,
    stepSandboxForward,
    jumpToSandboxIndex,
    exitSandbox,
  };
}
