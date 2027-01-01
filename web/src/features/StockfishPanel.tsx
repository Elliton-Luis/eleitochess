import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  tryApplyMove,
  type BoardArrow,
} from '@eleitochess/shared';
import { uciToSan } from '../lib/moveExplainer.ts';
import {
  formatEvalScore,
  StockfishAnalyzer,
  type StockfishEvaluation,
} from '../lib/stockfish.ts';

interface StockfishPanelProps {
  fen: string;
  enabled: boolean;
  onToggleEnabled: () => void;
  onEvalChange?: (ev: StockfishEvaluation | null, arrows: BoardArrow[]) => void;
}

export const StockfishPanel: React.FC<StockfishPanelProps> = ({
  fen,
  enabled,
  onToggleEnabled,
  onEvalChange,
}) => {
  const [ev, setEv] = useState<StockfishEvaluation | null>(null);
  const [viewMode, setViewMode] = useState<'best' | 'worst'>('best');
  const sfRef = useRef<StockfishAnalyzer | null>(null);

  useEffect(() => {
    return () => {
      sfRef.current?.dispose();
      sfRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!enabled) {
      sfRef.current?.stop();
      setEv(null);
      onEvalChange?.(null, []);
      return;
    }
    if (!sfRef.current) {
      sfRef.current = new StockfishAnalyzer();
    }
    sfRef.current.analyze(fen, 13, (next) => setEv(next), true);
  }, [enabled, fen]);

  const parsed = useMemo(() => {
    if (!ev) return null;
    const bestSan = uciToSan(fen, ev.bestMove);
    let replySan: string | null = null;
    if (ev.bestMove && ev.nextReply) {
      const afterBest = tryApplyMove(
        fen,
        ev.bestMove.slice(0, 2),
        ev.bestMove.slice(2, 4),
        ev.bestMove[4] as 'q' | 'r' | 'b' | 'n' | undefined
      );
      if (afterBest) {
        replySan = uciToSan(afterBest.fenAfter, ev.nextReply);
      }
    }

    const worstSan = uciToSan(fen, ev.worstMove);
    let worstReplySan: string | null = null;
    if (ev.worstMove && ev.worstReply) {
      const afterWorst = tryApplyMove(
        fen,
        ev.worstMove.slice(0, 2),
        ev.worstMove.slice(2, 4),
        ev.worstMove[4] as 'q' | 'r' | 'b' | 'n' | undefined
      );
      if (afterWorst) {
        worstReplySan = uciToSan(afterWorst.fenAfter, ev.worstReply);
      }
    }

    return { bestSan, replySan, worstSan, worstReplySan };
  }, [fen, ev]);

  useEffect(() => {
    if (!enabled || !ev) {
      onEvalChange?.(null, []);
      return;
    }
    const arrows: BoardArrow[] = [];
    if (viewMode === 'best') {
      if (ev.bestMove && ev.bestMove.length >= 4) {
        arrows.push({
          id: 'sf-best-1',
          from: ev.bestMove.slice(0, 2),
          to: ev.bestMove.slice(2, 4),
          color: 'green',
          locked: true,
          order: 1,
        });
      }
      if (ev.nextReply && ev.nextReply.length >= 4) {
        arrows.push({
          id: 'sf-reply-2',
          from: ev.nextReply.slice(0, 2),
          to: ev.nextReply.slice(2, 4),
          color: 'blue',
          locked: true,
          order: 2,
        });
      }
    } else {
      if (ev.worstMove && ev.worstMove.length >= 4) {
        arrows.push({
          id: 'sf-worst-1',
          from: ev.worstMove.slice(0, 2),
          to: ev.worstMove.slice(2, 4),
          color: 'red',
          locked: true,
          order: 1,
        });
      }
      if (ev.worstReply && ev.worstReply.length >= 4) {
        arrows.push({
          id: 'sf-punish-2',
          from: ev.worstReply.slice(0, 2),
          to: ev.worstReply.slice(2, 4),
          color: 'blue',
          locked: true,
          order: 2,
        });
      }
    }
    onEvalChange?.(ev, arrows);
  }, [enabled, ev, viewMode, onEvalChange]);

  return (
    <div className="sf-deep-card stack-xs">
      <div className="row-wrap gap-xs align-center" style={{ justifyContent: 'space-between' }}>
        <button
          type="button"
          className={`btn btn-xs ${enabled ? 'btn-primary' : 'btn-secondary'}`}
          onClick={onToggleEnabled}
        >
          {enabled ? '🤖 Stockfish Ativo' : '🤖 Analisar com Stockfish'}
        </button>

        {enabled && ev && (
          <div className="segmented">
            <button
              type="button"
              className={viewMode === 'best' ? 'active' : ''}
              onClick={() => setViewMode('best')}
            >
              🟢 Melhor + Próx.
            </button>
            <button
              type="button"
              className={viewMode === 'worst' ? 'active' : ''}
              onClick={() => setViewMode('worst')}
            >
              🔴 Pior + Punição
            </button>
          </div>
        )}
      </div>

      {enabled && ev && parsed && (
        <div className="sf-insights stack-xs">
          <div className="sf-insight-row sf-best-row">
            <span className="sf-tag-green">1→2</span>
            <div>
              <strong>Melhor: {parsed.bestSan ?? '...'}</strong>{' '}
              <span className="mono badge-subtle">{formatEvalScore(ev.cp, ev.mate)}</span>
              {parsed.replySan && (
                <span className="muted-text">
                  {' '}
                  → Próxima resposta: <strong>{parsed.replySan}</strong>
                </span>
              )}
              <small className="muted-text"> (prof. {ev.depth})</small>
            </div>
          </div>

          {parsed.worstSan && (
            <div className="sf-insight-row sf-worst-row">
              <span className="sf-tag-red">??</span>
              <div>
                <strong>Pior lance: {parsed.worstSan}</strong>{' '}
                <span className="mono badge-subtle">
                  {formatEvalScore(ev.worstCp, ev.worstMate)}
                </span>
                {parsed.worstReplySan && (
                  <span className="muted-text">
                    {' '}
                    → Consequência: adversário joga <strong>{parsed.worstReplySan}</strong>!
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
