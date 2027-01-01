import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getBoardPieces, type Color } from '@eleitochess/shared';

export type MoveQualityTier =
  | 'genio'
  | 'cirurgico'
  | 'solido'
  | 'vacilo'
  | 'deslize'
  | 'capivarada';

export interface MoveReviewItem {
  ply: number;
  san: string;
  color: Color;
  /** White-perspective score after move (centipawns clamped -1000..1000 for graph) */
  whiteCpAfter: number;
  cpLoss: number;
  tier: MoveQualityTier;
}

export interface ReviewMoveInput {
  from: string;
  to: string;
  san: string;
  fenAfter: string;
}

interface MatchReviewPanelProps {
  startFen: string;
  moves: ReviewMoveInput[];
  onJumpToPly: (ply: number) => void;
}

const TIER_META: Record<
  MoveQualityTier,
  { icon: string; label: string; color: string; bg: string }
> = {
  genio: {
    icon: '⚡',
    label: 'Gênio',
    color: '#22d3ee',
    bg: 'rgba(34, 211, 238, 0.16)',
  },
  cirurgico: {
    icon: '🎯',
    label: 'Cirúrgico',
    color: '#4ade80',
    bg: 'rgba(74, 222, 128, 0.15)',
  },
  solido: {
    icon: '👍',
    label: 'Sólido',
    color: '#a3e635',
    bg: 'rgba(163, 230, 53, 0.14)',
  },
  vacilo: {
    icon: '😬',
    label: 'Vacilo',
    color: '#fde047',
    bg: 'rgba(250, 204, 21, 0.16)',
  },
  deslize: {
    icon: '💥',
    label: 'Deslize',
    color: '#fb923c',
    bg: 'rgba(249, 115, 22, 0.18)',
  },
  capivarada: {
    icon: '🦫',
    label: 'Capivarada',
    color: '#f87171',
    bg: 'rgba(239, 68, 68, 0.2)',
  },
};

function materialSum(fen: string, color: Color): number {
  const vals: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  let sum = 0;
  for (const p of getBoardPieces(fen)) {
    if (p.color === color) sum += vals[p.type] ?? 0;
  }
  return sum;
}

function classifyMove(
  cpLoss: number,
  whiteCpBefore: number,
  whiteCpAfter: number,
  mover: Color,
  prevFen: string,
  nextFen: string,
  bestMoveUci: string | null,
  playedUci: string
): MoveQualityTier {
  const moverBefore = mover === 'w' ? whiteCpBefore : -whiteCpBefore;
  const moverAfter = mover === 'w' ? whiteCpAfter : -whiteCpAfter;

  // "Gênio": top engine move involving a sacrifice OR huge tactical turn/checkmate find!
  const matDrop = materialSum(prevFen, mover) - materialSum(nextFen, mover);
  const isTopMove = bestMoveUci === playedUci;
  if (
    cpLoss <= 12 &&
    ((isTopMove && matDrop >= 2 && moverAfter >= -30) ||
      (isTopMove && moverAfter - moverBefore >= 140 && moverAfter >= 150))
  ) {
    return 'genio';
  }
  if (cpLoss <= 18 || isTopMove) return 'cirurgico';
  if (cpLoss <= 58) return 'solido';
  if (cpLoss <= 135) return 'vacilo';
  if (cpLoss <= 280) return 'deslize';
  return 'capivarada';
}

function evaluateFenQuick(
  worker: Worker,
  fen: string,
  depth = 7
): Promise<{ whiteCp: number; bestMove: string | null }> {
  return new Promise((resolve) => {
    const turn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
    const sign = turn === 'w' ? 1 : -1;
    let latestCp = 0;
    let bestMove: string | null = null;

    const onMsg = (e: MessageEvent<string>) => {
      const line = String(e.data ?? '');
      if (line.startsWith('info ') && line.includes(' score ')) {
        const cpM = line.match(/\bscore cp (-?\d+)/);
        const mateM = line.match(/\bscore mate (-?\d+)/);
        if (mateM) {
          const m = Number(mateM[1]);
          latestCp = (m > 0 ? 1500 : -1500) * sign;
        } else if (cpM) {
          latestCp = Number(cpM[1]) * sign;
        }
      } else if (line.startsWith('bestmove ')) {
        const bm = line.split(' ')[1];
        bestMove = bm && bm !== '(none)' ? bm : null;
        worker.removeEventListener('message', onMsg);
        resolve({ whiteCp: latestCp, bestMove });
      }
    };

    worker.addEventListener('message', onMsg);
    worker.postMessage(`position fen ${fen}`);
    worker.postMessage(`go depth ${depth}`);
  });
}

function accuracyFromAvgLoss(avgLoss: number): number {
  // Smooth 0..100 precision score
  const raw = 100 * Math.exp(-0.0042 * avgLoss);
  return Math.max(5, Math.min(100, Math.round(raw)));
}

export const MatchReviewPanel: React.FC<MatchReviewPanelProps> = ({
  startFen,
  moves,
  onJumpToPly,
}) => {
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [items, setItems] = useState<MoveReviewItem[] | null>(null);
  const cancelRef = useRef(false);
  const workerRef = useRef<Worker | null>(null);

  useEffect(() => {
    setItems(null);
    setRunning(false);
    setProgress(0);
    cancelRef.current = true;
    workerRef.current?.terminate();
    workerRef.current = null;
  }, [startFen, moves.length]);

  useEffect(() => {
    return () => {
      cancelRef.current = true;
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  const startReview = async () => {
    if (moves.length === 0 || running) return;
    cancelRef.current = false;
    setRunning(true);
    setProgress(0);
    setItems(null);

    const worker = new Worker('/stockfish/stockfish.js');
    workerRef.current = worker;

    await new Promise<void>((res) => {
      const onReady = (e: MessageEvent<string>) => {
        if (String(e.data ?? '').includes('readyok')) {
          worker.removeEventListener('message', onReady);
          res();
        }
      };
      worker.addEventListener('message', onReady);
      worker.postMessage('uci');
      worker.postMessage('setoption name Skill Level value 20');
      worker.postMessage('setoption name MultiPV value 1');
      worker.postMessage('isready');
    });

    const fens = [startFen, ...moves.map((m) => m.fenAfter)];
    const evals: Array<{ whiteCp: number; bestMove: string | null }> = [];

    for (let i = 0; i < fens.length; i++) {
      if (cancelRef.current) {
        worker.terminate();
        workerRef.current = null;
        setRunning(false);
        return;
      }
      const ev = await evaluateFenQuick(worker, fens[i], 7);
      evals.push(ev);
      setProgress(Math.round(((i + 1) / fens.length) * 100));
    }

    worker.terminate();
    workerRef.current = null;

    if (cancelRef.current) return;

    const review: MoveReviewItem[] = moves.map((m, idx) => {
      const color: Color = idx % 2 === 0 ? 'w' : 'b';
      const before = evals[idx].whiteCp;
      const after = evals[idx + 1].whiteCp;
      const moverBefore = color === 'w' ? before : -before;
      const moverAfter = color === 'w' ? after : -after;
      const cpLoss = Math.max(0, moverBefore - moverAfter);
      const playedUci = `${m.from}${m.to}`;
      const tier = classifyMove(
        cpLoss,
        before,
        after,
        color,
        fens[idx],
        fens[idx + 1],
        evals[idx].bestMove,
        playedUci
      );

      return {
        ply: idx + 1,
        san: m.san,
        color,
        whiteCpAfter: Math.max(-900, Math.min(900, after)),
        cpLoss,
        tier,
      };
    });

    setItems(review);
    setRunning(false);
  };

  const summary = useMemo(() => {
    if (!items || items.length === 0) return null;
    const countSide = (c: Color) => {
      const sideItems = items.filter((i) => i.color === c);
      const avgLoss =
        sideItems.length > 0
          ? sideItems.reduce((acc, x) => acc + Math.min(600, x.cpLoss), 0) / sideItems.length
          : 0;
      const counts: Record<MoveQualityTier, number> = {
        genio: 0,
        cirurgico: 0,
        solido: 0,
        vacilo: 0,
        deslize: 0,
        capivarada: 0,
      };
      for (const it of sideItems) counts[it.tier]++;
      return { acc: accuracyFromAvgLoss(avgLoss), counts };
    };

    const worstBlunder = [...items].sort((a, b) => b.cpLoss - a.cpLoss)[0] ?? null;
    const bestGem =
      items.find((i) => i.tier === 'genio') ??
      items.find((i) => i.tier === 'cirurgico') ??
      null;

    return {
      white: countSide('w'),
      black: countSide('b'),
      worstBlunder: worstBlunder && worstBlunder.cpLoss >= 120 ? worstBlunder : null,
      bestGem,
    };
  }, [items]);

  if (moves.length === 0) return null;

  return (
    <div className="review-meter-card stack-xs">
      <div className="row-wrap gap-xs align-center" style={{ justifyContent: 'space-between' }}>
        <strong className="text-sm">📊 Medidores da Partida</strong>
        {!running ? (
          <button
            type="button"
            className="btn btn-secondary btn-xs"
            onClick={() => void startReview()}
          >
            {items ? '🔄 Reanalisar' : '📊 Analisar Partida Inteira'}
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-danger-ghost btn-xs"
            onClick={() => {
              cancelRef.current = true;
              workerRef.current?.terminate();
              workerRef.current = null;
              setRunning(false);
            }}
          >
            ✕ Parar ({progress}%)
          </button>
        )}
      </div>

      {running && (
        <div className="review-progress-track">
          <div className="review-progress-fill" style={{ width: `${progress}%` }} />
        </div>
      )}

      {items && summary && (
        <div className="stack-xs">
          {/* Precision summary */}
          <div className="review-acc-grid">
            <div className="review-acc-box">
              <small className="muted-text">⬜ Precisão Brancas</small>
              <strong>{summary.white.acc}%</strong>
            </div>
            <div className="review-acc-box">
              <small className="muted-text">⬛ Precisão Pretas</small>
              <strong>{summary.black.acc}%</strong>
            </div>
          </div>

          {/* Interactive Advantage SVG Graph */}
          <div className="review-graph-wrap">
            <svg viewBox="0 0 320 74" className="review-graph-svg" preserveAspectRatio="none">
              <line x1="0" y1="37" x2="320" y2="37" stroke="rgba(255,255,255,0.22)" strokeDasharray="4 4" />
              <polyline
                fill="none"
                stroke="#81b64c"
                strokeWidth="2.4"
                points={items
                  .map((it, idx) => {
                    const x = items.length === 1 ? 160 : (idx / (items.length - 1)) * 310 + 5;
                    const y = 37 - (it.whiteCpAfter / 900) * 32;
                    return `${x.toFixed(1)},${y.toFixed(1)}`;
                  })
                  .join(' ')}
              />
              {items.map((it, idx) => {
                const x = items.length === 1 ? 160 : (idx / (items.length - 1)) * 310 + 5;
                const y = 37 - (it.whiteCpAfter / 900) * 32;
                const isSpecial =
                  it.tier === 'capivarada' || it.tier === 'genio' || it.tier === 'deslize';
                return (
                  <circle
                    key={it.ply}
                    cx={x}
                    cy={y}
                    r={isSpecial ? 4.2 : 2.3}
                    fill={TIER_META[it.tier].color}
                    style={{ cursor: 'pointer' }}
                    onClick={() => onJumpToPly(it.ply)}
                  >
                    <title>
                      {it.ply}. {it.san} — {TIER_META[it.tier].icon} {TIER_META[it.tier].label}
                    </title>
                  </circle>
                );
              })}
            </svg>
          </div>

          {/* Original Brazilian Tier Counters */}
          <div className="review-tiers-grid">
            {(Object.keys(TIER_META) as MoveQualityTier[]).map((tier) => {
              const meta = TIER_META[tier];
              const wCount = summary.white.counts[tier];
              const bCount = summary.black.counts[tier];
              if (wCount === 0 && bCount === 0 && (tier === 'genio' || tier === 'capivarada')) {
                // Still show Gênio and Capivarada so the player sees 0 capivaradas with pride!
              }
              return (
                <div
                  key={tier}
                  className="review-tier-pill"
                  style={{ borderColor: meta.color, background: meta.bg }}
                >
                  <span>
                    {meta.icon} <strong>{meta.label}</strong>
                  </span>
                  <span className="mono">
                    ⬜{wCount} · ⬛{bCount}
                  </span>
                </div>
              );
            })}
          </div>

          {/* 1-Click Jump Callouts */}
          <div className="row-wrap gap-xs">
            {summary.bestGem && (
              <button
                type="button"
                className="btn btn-secondary btn-xs flex-1"
                onClick={() => onJumpToPly(summary.bestGem!.ply)}
              >
                {TIER_META[summary.bestGem.tier].icon} Destaque: {summary.bestGem.san} (#
                {summary.bestGem.ply})
              </button>
            )}
            {summary.worstBlunder && (
              <button
                type="button"
                className="btn btn-danger-ghost btn-xs flex-1"
                onClick={() => onJumpToPly(summary.worstBlunder!.ply)}
              >
                🦫 Maior Capivarada: {summary.worstBlunder.san} (#{summary.worstBlunder.ply})
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
