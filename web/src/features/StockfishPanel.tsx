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
  const [viewMode, setViewMode] = useState<'all' | 'worst'>('all');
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
    sfRef.current.analyze(fen, 10, (next) => setEv(next), true);
  }, [enabled, fen]);

  const parsed = useMemo(() => {
    if (!ev) return null;
    const bestSan = uciToSan(fen, ev.bestMove);
    let replySan: string | null = null;
    let followUpSan: string | null = null;

    if (ev.bestMove && ev.nextReply) {
      const afterBest = tryApplyMove(
        fen,
        ev.bestMove.slice(0, 2),
        ev.bestMove.slice(2, 4),
        ev.bestMove[4] as 'q' | 'r' | 'b' | 'n' | undefined
      );
      if (afterBest) {
        replySan = uciToSan(afterBest.fenAfter, ev.nextReply);
        if (ev.followUpMove) {
          const afterReply = tryApplyMove(
            afterBest.fenAfter,
            ev.nextReply.slice(0, 2),
            ev.nextReply.slice(2, 4),
            ev.nextReply[4] as 'q' | 'r' | 'b' | 'n' | undefined
          );
          if (afterReply) {
            followUpSan = uciToSan(afterReply.fenAfter, ev.followUpMove);
          }
        }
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

    return { bestSan, replySan, followUpSan, worstSan, worstReplySan };
  }, [fen, ev]);

  useEffect(() => {
    if (!enabled || !ev) {
      onEvalChange?.(null, []);
      return;
    }
    const arrows: BoardArrow[] = [];

    if (viewMode === 'all') {
      // ALWAYS show worst move as a vivid RED arrow ("??")!
      if (ev.worstMove && ev.worstMove.length >= 4) {
        arrows.push({
          id: 'sf-worst-always',
          from: ev.worstMove.slice(0, 2),
          to: ev.worstMove.slice(2, 4),
          color: 'red',
          locked: true,
          order: 0,
          label: '??',
        });
      }
      // 1. Meu melhor lance (verde)
      if (ev.bestMove && ev.bestMove.length >= 4) {
        arrows.push({
          id: 'sf-best-1',
          from: ev.bestMove.slice(0, 2),
          to: ev.bestMove.slice(2, 4),
          color: 'green',
          locked: true,
          order: 1,
          label: '1',
        });
      }
      // 2. Resposta do adversário (azul tracejada)
      if (ev.nextReply && ev.nextReply.length >= 4) {
        arrows.push({
          id: 'sf-reply-2',
          from: ev.nextReply.slice(0, 2),
          to: ev.nextReply.slice(2, 4),
          color: 'blue',
          locked: true,
          order: 2,
          label: '2',
          dashed: true,
        });
      }
      // 3. Meu próximo lance de novo (verde)
      if (ev.followUpMove && ev.followUpMove.length >= 4) {
        arrows.push({
          id: 'sf-followup-3',
          from: ev.followUpMove.slice(0, 2),
          to: ev.followUpMove.slice(2, 4),
          color: 'green',
          locked: true,
          order: 3,
          label: '3',
        });
      }
    } else {
      // Focused Worst + Opponent Punishment view
      if (ev.worstMove && ev.worstMove.length >= 4) {
        arrows.push({
          id: 'sf-worst-1',
          from: ev.worstMove.slice(0, 2),
          to: ev.worstMove.slice(2, 4),
          color: 'red',
          locked: true,
          order: 1,
          label: '??',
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
          label: '!',
          dashed: true,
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
              className={viewMode === 'all' ? 'active' : ''}
              onClick={() => setViewMode('all')}
            >
              ⚡ 1→2→3 + 🔴 Pior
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
            <span className="sf-tag-green">1→2→3</span>
            <div className="sf-seq-text">
              <div className="sf-seq-steps">
                <span>
                  <b className="sf-step-you">1. Você:</b>{' '}
                  <strong>{parsed.bestSan ?? '...'}</strong>
                </span>
                {parsed.replySan && (
                  <span>
                    {' '}
                    → <b className="sf-step-opp">2. Rival:</b>{' '}
                    <strong>{parsed.replySan}</strong>
                  </span>
                )}
                {parsed.followUpSan && (
                  <span>
                    {' '}
                    → <b className="sf-step-you">3. Você:</b>{' '}
                    <strong>{parsed.followUpSan}</strong>
                  </span>
                )}
              </div>
              <div className="sf-seq-meta">
                <span className="mono badge-subtle">{formatEvalScore(ev.cp, ev.mate)}</span>
                <small className="muted-text">prof. {ev.depth}</small>
              </div>
            </div>
          </div>

          {parsed.worstSan && (
            <div className="sf-insight-row sf-worst-row">
              <span className="sf-tag-red">??</span>
              <div>
                <strong>Pior lance (seta vermelha): {parsed.worstSan}</strong>{' '}
                <span className="mono badge-subtle">
                  {formatEvalScore(ev.worstCp, ev.worstMate)}
                </span>
                {parsed.worstReplySan && (
                  <span className="muted-text">
                    {' '}
                    → Consequência: rival pune com <strong>{parsed.worstReplySan}</strong>!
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
