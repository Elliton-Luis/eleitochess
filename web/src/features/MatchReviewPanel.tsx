import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  getBoardPieces,
  tryApplyMove,
  type BoardArrow,
  type Color,
} from '@eleitochess/shared';
import { BiIcon } from '../components/BiIcon.tsx';
import { explainChessMove, uciToSan } from '../lib/moveExplainer.ts';
import { detectOpening, type DetectedOpening } from '../lib/openings.ts';

export type MoveQualityTier =
  | 'classico'
  | 'genio'
  | 'mestre'
  | 'cirurgico'
  | 'solido'
  | 'vacilo'
  | 'deslize'
  | 'capivarada';

export interface MoveReviewItem {
  ply: number;
  from: string;
  to: string;
  san: string;
  color: Color;
  fenBefore: string;
  fenAfter: string;
  whiteCpBefore: number;
  whiteCpAfter: number;
  mateBefore: number | null;
  mateAfter: number | null;
  cpLoss: number;
  tier: MoveQualityTier;
  bestUci: string | null;
  bestSan: string | null;
  /** Ideal 3-ply continuation from position BEFORE this move (1. Você → 2. Rival → 3. Você) */
  bestPvUcis: string[];
  bestPvSans: string[];
  /** Opponent's punishing move right AFTER this move was played */
  punishUci: string | null;
  punishSan: string | null;
  /** Educational Portuguese coaching commentary for this exact move */
  coachNote: string;
  /** Why the recommended best move was stronger (when played move wasn't best) */
  betterNote: string | null;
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
  /** Currently displayed ply on the board (0..moves.length) */
  currentPly?: number;
  whiteName?: string;
  blackName?: string;
  onJumpToPly: (ply: number) => void;
  onReviewArrowsChange?: (arrows: BoardArrow[]) => void;
}

export const TIER_META: Record<
  MoveQualityTier,
  { icon: string; label: string; short: string; color: string; bg: string; desc: string }
> = {
  classico: {
    icon: '📖',
    label: 'Clássico',
    short: 'Livro',
    color: '#c084fc',
    bg: 'rgba(192, 132, 252, 0.16)',
    desc: 'Lance de abertura teórica consolidada',
  },
  genio: {
    icon: '⚡',
    label: 'Gênio',
    short: 'Gênio',
    color: '#22d3ee',
    bg: 'rgba(34, 211, 238, 0.18)',
    desc: 'Sacrifício ou golpe tático extraordinário',
  },
  mestre: {
    icon: '💎',
    label: 'Mestre',
    short: 'Mestre',
    color: '#60a5fa',
    bg: 'rgba(96, 165, 250, 0.18)',
    desc: 'Melhor lance difícil / único (sem sacrifício)',
  },
  cirurgico: {
    icon: '🎯',
    label: 'Cirúrgico',
    short: 'Melhor',
    color: '#4ade80',
    bg: 'rgba(74, 222, 128, 0.16)',
    desc: 'O melhor lance preciso da posição',
  },
  solido: {
    icon: '👍',
    label: 'Sólido',
    short: 'Bom',
    color: '#a3e635',
    bg: 'rgba(163, 230, 53, 0.14)',
    desc: 'Jogada boa e segura mantendo equilíbrio',
  },
  vacilo: {
    icon: '😬',
    label: 'Vacilo',
    short: 'Vacilo',
    color: '#fde047',
    bg: 'rgba(250, 204, 21, 0.16)',
    desc: 'Imprecisão leve — havia lance mais ativo',
  },
  deslize: {
    icon: '💥',
    label: 'Deslize',
    short: 'Erro',
    color: '#fb923c',
    bg: 'rgba(249, 115, 22, 0.18)',
    desc: 'Erro grave que entrega vantagem ou tática',
  },
  capivarada: {
    icon: '🦫',
    label: 'Capivarada',
    short: 'Fatal',
    color: '#f87171',
    bg: 'rgba(239, 68, 68, 0.22)',
    desc: 'Erro decisivo que entrega peça ou mate',
  },
};

interface DeepPosEval {
  whiteCp: number;
  whiteMate: number | null;
  bestMove: string | null;
  bestPv: string[];
  /** Gap in expected Win% between #1 best move and #2 second-best move */
  secondMoveWinGap: number;
}

/** Official Lichess-style Winning Chances % (0..100) from mover's centipawn/mate score */
function scoreToWinPct(cp: number, mate: number | null): number {
  if (mate !== null) return mate > 0 ? 100 : 0;
  const clamped = Math.max(-1500, Math.min(1500, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

function moveAccuracyFromWinDrop(winDrop: number): number {
  if (winDrop <= 0.5) return 100;
  const acc = 103.1668 * Math.exp(-0.04354 * winDrop) - 3.1669;
  return Math.max(0, Math.min(100, acc));
}

function materialSum(fen: string, color: Color): number {
  const vals: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  let sum = 0;
  for (const p of getBoardPieces(fen)) {
    if (p.color === color) sum += vals[p.type] ?? 0;
  }
  return sum;
}

function formatScoreCp(cp: number, mate: number | null): string {
  if (mate !== null) return mate > 0 ? `+M${mate}` : `-M${Math.abs(mate)}`;
  const p = cp / 100;
  return p > 0 ? `+${p.toFixed(1)}` : p.toFixed(1);
}

function pvUcisToSans(startFen: string, ucis: string[]): string[] {
  const out: string[] = [];
  let fen = startFen;
  for (const u of ucis.slice(0, 3)) {
    if (!u || u.length < 4) break;
    const applied = tryApplyMove(
      fen,
      u.slice(0, 2),
      u.slice(2, 4),
      u[4] as 'q' | 'r' | 'b' | 'n' | undefined
    );
    if (!applied) break;
    out.push(applied.san);
    fen = applied.fenAfter;
  }
  return out;
}

function classifyDeepMove(args: {
  ply: number;
  bookPlies: number;
  winDrop: number;
  whiteCpBefore: number;
  whiteCpAfter: number;
  mateBefore: number | null;
  mateAfter: number | null;
  mover: Color;
  prevFen: string;
  nextFen: string;
  bestMoveUci: string | null;
  playedUci: string;
  secondMoveWinGap: number;
}): MoveQualityTier {
  const {
    ply,
    bookPlies,
    winDrop,
    whiteCpBefore,
    whiteCpAfter,
    mateBefore,
    mateAfter,
    mover,
    prevFen,
    nextFen,
    bestMoveUci,
    playedUci,
    secondMoveWinGap,
  } = args;

  const moverBefore = mover === 'w' ? whiteCpBefore : -whiteCpBefore;
  const moverAfter = mover === 'w' ? whiteCpAfter : -whiteCpAfter;
  const isTopMove = bestMoveUci === playedUci;

  // Recognized classical opening book move (unless it's a real blunder!)
  if (ply <= bookPlies && winDrop < 16) {
    return 'classico';
  }

  // Walked into forced mate -> Capivarada
  const moverMateBefore = mateBefore !== null ? (mover === 'w' ? mateBefore : -mateBefore) : null;
  const moverMateAfter = mateAfter !== null ? (mover === 'w' ? mateAfter : -mateAfter) : null;
  if (moverMateAfter !== null && moverMateAfter < 0 && (moverMateBefore === null || moverMateBefore > 0)) {
    return 'capivarada';
  }

  // "⚡ Gênio": top move with genuine sacrifice OR huge decisive tactical turn!
  const matDrop = materialSum(prevFen, mover) - materialSum(nextFen, mover);
  if (
    winDrop <= 2.5 &&
    ((isTopMove && matDrop >= 2 && moverAfter >= -30) ||
      (isTopMove && moverAfter - moverBefore >= 180 && moverAfter >= 180))
  ) {
    return 'genio';
  }

  // "💎 Mestre": Best move WITHOUT being a sacrifice, when finding it was genuinely hard (2nd best move is >= 9% win-chance worse, or finding forced mate!)
  if (
    isTopMove &&
    winDrop <= 3.5 &&
    (secondMoveWinGap >= 9 || (moverMateAfter !== null && moverMateAfter > 0 && moverMateAfter <= 4))
  ) {
    return 'mestre';
  }

  if (isTopMove || winDrop <= 3.2) return 'cirurgico';
  if (winDrop <= 9.5) return 'solido';
  if (winDrop <= 16.5) return 'vacilo';
  if (winDrop <= 26.0) return 'deslize';
  return 'capivarada';
}

function buildCoachNarrative(
  tier: MoveQualityTier,
  san: string,
  from: string,
  to: string,
  fenBefore: string,
  bestUci: string | null,
  bestSan: string | null,
  bestPvSans: string[],
  punishSan: string | null,
  cpLoss: number,
  openingName: string | null
): { coachNote: string; betterNote: string | null } {
  const moveWhy = explainChessMove(fenBefore, from, to);

  if (tier === 'classico') {
    return {
      coachNote: `Lance teórico da ${openingName ?? 'abertura'}. ${moveWhy}`,
      betterNote: null,
    };
  }

  if (tier === 'genio') {
    return {
      coachNote: `Jogada extraordinária! ${moveWhy} Lance de altíssimo impacto tático.`,
      betterNote: null,
    };
  }

  if (tier === 'mestre') {
    return {
      coachNote: `Excelente achado — era praticamente o único lance forte da posição! ${moveWhy}`,
      betterNote: null,
    };
  }

  if (tier === 'cirurgico') {
    return {
      coachNote: `Melhor escolha da posição! ${moveWhy}`,
      betterNote: null,
    };
  }

  if (tier === 'solido') {
    const alt =
      bestSan && bestSan !== san
        ? `Alternativa ainda mais precisa era ${bestSan}${bestPvSans.length >= 2 ? ` (${bestPvSans.join(' → ')})` : ''}.`
        : null;
    return {
      coachNote: `Lance seguro e consistente. ${moveWhy}`,
      betterNote: alt,
    };
  }

  const lossPawns = (cpLoss / 100).toFixed(1);
  const punishText = punishSan ? ` O adversário pode punir com ${punishSan}.` : '';
  const tierIntro =
    tier === 'vacilo'
      ? `Pequena imprecisão (-${lossPawns} peões).`
      : tier === 'deslize'
        ? `Erro grave que cede vantagem (-${lossPawns} peões).${punishText}`
        : `Erro decisivo (-${lossPawns} peões) que entrega peça ou ataque mortal!${punishText}`;

  let betterNote: string | null = null;
  if (bestUci && bestSan && bestSan !== san) {
    const bestWhy = explainChessMove(
      fenBefore,
      bestUci.slice(0, 2),
      bestUci.slice(2, 4),
      bestUci[4] as 'q' | 'r' | 'b' | 'n' | undefined
    );
    const seq = bestPvSans.length >= 2 ? ` Sequência ideal: ${bestPvSans.join(' → ')}.` : '';
    betterNote = `Melhor teria sido ${bestSan}: ${bestWhy}${seq}`;
  }

  return { coachNote: `${tierIntro} ${moveWhy}`, betterNote };
}

function evaluateFenMultiPv2(worker: Worker, fen: string, depth = 9): Promise<DeepPosEval> {
  return new Promise((resolve) => {
    const turn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
    const sign = turn === 'w' ? 1 : -1;

    let pv1WinPct = 50;
    let pv2WinPct: number | null = null;
    let whiteCp = 0;
    let whiteMate: number | null = null;
    let bestPv: string[] = [];

    const onMsg = (e: MessageEvent<string>) => {
      const line = String(e.data ?? '');
      if (line.startsWith('info ') && line.includes(' score ')) {
        // Ignore aspiration fail-high/low bounds so scores never spike artificially
        if (line.includes('lowerbound') || line.includes('upperbound')) return;
        const mpvM = line.match(/\bmultipv (\d+)/);
        const cpM = line.match(/\bscore cp (-?\d+)/);
        const mateM = line.match(/\bscore mate (-?\d+)/);
        const pvM = line.match(/\bpv ([a-h1-8qrbn ]+)/);
        const mpv = mpvM ? Number(mpvM[1]) : 1;

        const rawMate = mateM ? Number(mateM[1]) : null;
        const rawCp = cpM ? Number(cpM[1]) : null;
        const moverCp = rawMate !== null ? (rawMate > 0 ? 1500 : -1500) : (rawCp ?? 0);
        const moverWin = scoreToWinPct(moverCp, rawMate);

        if (mpv === 1) {
          pv1WinPct = moverWin;
          whiteCp = moverCp * sign;
          whiteMate = rawMate !== null ? rawMate * sign : null;
          if (pvM) bestPv = pvM[1].trim().split(/\s+/).slice(0, 4);
        } else if (mpv === 2) {
          pv2WinPct = moverWin;
        }
      } else if (line.startsWith('bestmove ')) {
        const bm = line.split(' ')[1];
        const bestMove = bm && bm !== '(none)' ? bm : (bestPv[0] ?? null);
        worker.removeEventListener('message', onMsg);
        resolve({
          whiteCp,
          whiteMate,
          bestMove,
          bestPv: bestPv.length > 0 ? bestPv : bestMove ? [bestMove] : [],
          secondMoveWinGap: pv2WinPct !== null ? Math.max(0, pv1WinPct - pv2WinPct) : 0,
        });
      }
    };

    worker.addEventListener('message', onMsg);
    worker.postMessage(`position fen ${fen}`);
    worker.postMessage(`go depth ${depth}`);
  });
}

function accuracyFromMoves(arr: MoveReviewItem[]): number {
  if (arr.length === 0) return 0;
  const total = arr.reduce((sum, it) => {
    if (it.tier === 'classico') return sum + 100;
    const wBefore = scoreToWinPct(
      it.color === 'w' ? it.whiteCpBefore : -it.whiteCpBefore,
      it.mateBefore !== null ? (it.color === 'w' ? it.mateBefore : -it.mateBefore) : null
    );
    const wAfter = scoreToWinPct(
      it.color === 'w' ? it.whiteCpAfter : -it.whiteCpAfter,
      it.mateAfter !== null ? (it.color === 'w' ? it.mateAfter : -it.mateAfter) : null
    );
    return sum + moveAccuracyFromWinDrop(Math.max(0, wBefore - wAfter));
  }, 0);
  return Math.max(10, Math.min(100, Math.round(total / arr.length)));
}

function estimateMatchElo(acc: number): number {
  // Fun motivating performance Elo estimate (~400..2500)
  return Math.round(450 + Math.pow(acc / 100, 1.55) * 1950);
}

interface WavePoint {
  ply: number;
  x: number;
  y: number;
  whitePct: number;
  item: MoveReviewItem | null;
}

/**
 * Monotone cubic Hermite spline (Fritsch-Carlson) so the B&W advantage wave
 * flows smoothly like rodeo.chess without ever overshooting [0, height].
 */
function buildMonotoneWavePaths(
  pts: WavePoint[],
  height: number
): { linePath: string; whiteAreaPath: string } {
  if (pts.length === 0) return { linePath: '', whiteAreaPath: '' };
  if (pts.length === 1) {
    const p = pts[0];
    const linePath = `M 0 ${p.y.toFixed(2)} L ${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
    const whiteAreaPath = `${linePath} L ${p.x.toFixed(2)} ${height} L 0 ${height} Z`;
    return { linePath, whiteAreaPath };
  }

  const n = pts.length;
  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const d = Math.max(0.001, pts[i + 1].x - pts[i].x);
    dx.push(d);
    slope.push((pts[i + 1].y - pts[i].y) / d);
  }

  const tangents = new Array<number>(n).fill(0);
  tangents[0] = slope[0] ?? 0;
  tangents[n - 1] = slope[n - 2] ?? 0;
  for (let i = 1; i < n - 1; i++) {
    if (slope[i - 1] * slope[i] <= 0) {
      tangents[i] = 0;
    } else {
      const w1 = dx[i - 1] + 2 * dx[i];
      const w2 = 2 * dx[i - 1] + dx[i];
      const denom = w1 / slope[i - 1] + w2 / slope[i];
      tangents[i] = Number.isFinite(denom) && denom !== 0 ? (w1 + w2) / denom : 0;
    }
  }

  let linePath = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const h = dx[i];
    const t0 = Number.isFinite(tangents[i]) ? tangents[i] : 0;
    const t1 = Number.isFinite(tangents[i + 1]) ? tangents[i + 1] : 0;
    const c1x = p0.x + h / 3;
    const c1y = Math.max(0, Math.min(height, p0.y + (t0 * h) / 3));
    const c2x = p1.x - h / 3;
    const c2y = Math.max(0, Math.min(height, p1.y - (t1 * h) / 3));
    linePath += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
  }

  const last = pts[n - 1];
  const first = pts[0];
  const whiteAreaPath = `${linePath} L ${last.x.toFixed(2)} ${height} L ${first.x.toFixed(2)} ${height} Z`;
  return { linePath, whiteAreaPath };
}

interface EvalWaveChartProps {
  items: MoveReviewItem[];
  activeItem: MoveReviewItem | null;
  whiteName: string;
  blackName: string;
  onSelectPly: (ply: number) => void;
}

const EvalWaveChart: React.FC<EvalWaveChartProps> = ({
  items,
  activeItem,
  whiteName,
  blackName,
  onSelectPly,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);
  const W = 360;
  const H = 112;

  const { points, linePath, whiteAreaPath } = useMemo(() => {
    const totalSteps = items.length;
    const startPct =
      items.length > 0
        ? scoreToWinPct(items[0].whiteCpBefore, items[0].mateBefore)
        : 50;

    const toY = (pct: number) => {
      const clamped = Math.max(2, Math.min(98, pct));
      return H * (1 - clamped / 100);
    };

    const pts: WavePoint[] = [
      {
        ply: 0,
        x: 0,
        y: toY(startPct),
        whitePct: startPct,
        item: null,
      },
    ];

    items.forEach((it, idx) => {
      const pct = scoreToWinPct(it.whiteCpAfter, it.mateAfter);
      const x = totalSteps === 0 ? W : ((idx + 1) / totalSteps) * W;
      pts.push({
        ply: it.ply,
        x,
        y: toY(pct),
        whitePct: pct,
        item: it,
      });
    });

    const paths = buildMonotoneWavePaths(pts, H);
    return { points: pts, ...paths };
  }, [items]);

  const activePoint = useMemo(() => {
    if (!activeItem) return points[points.length - 1] ?? null;
    return points.find((p) => p.ply === activeItem.ply) ?? points[points.length - 1] ?? null;
  }, [points, activeItem]);

  const pickPlyFromClientX = (clientX: number) => {
    const el = svgRef.current;
    if (!el || items.length === 0) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const ply = Math.max(1, Math.min(items.length, Math.round(ratio * items.length)));
    onSelectPly(ply);
  };

  const whitePctRounded = Math.round(activePoint?.whitePct ?? 50);
  const blackPctRounded = 100 - whitePctRounded;

  const leaderLabel = useMemo(() => {
    if (!activeItem) return '⚖️ Equilibrado';
    const scoreStr = formatScoreCp(activeItem.whiteCpAfter, activeItem.mateAfter);
    if (activeItem.mateAfter !== null) {
      return activeItem.mateAfter > 0
        ? `⬜ ${whiteName} com Mate (${scoreStr})`
        : `⬛ ${blackName} com Mate (${scoreStr})`;
    }
    if (activeItem.whiteCpAfter >= 80) {
      return `⬜ ${whiteName} ganhando (${scoreStr})`;
    }
    if (activeItem.whiteCpAfter <= -80) {
      return `⬛ ${blackName} ganhando (${scoreStr})`;
    }
    return `⚖️ Equilibrado (${scoreStr})`;
  }, [activeItem, whiteName, blackName]);

  return (
    <div className="review-wave-card stack-xs">
      <div className="review-wave-header">
        <span className="review-wave-leader">{leaderLabel}</span>
        <span className="review-wave-pct mono">
          ⬜ {whitePctRounded}% · ⬛ {blackPctRounded}%
        </span>
      </div>

      <div className="review-graph-wrap review-wave-wrap">
        <span className="review-wave-corner top-left" aria-hidden="true">
          ⬛ {blackName}
        </span>
        <span className="review-wave-corner bottom-left" aria-hidden="true">
          ⬜ {whiteName}
        </span>
        <span className="review-wave-corner bottom-right" aria-hidden="true">
          {activeItem ? `#${activeItem.ply}/${items.length}` : `${items.length} lances`}
        </span>

        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="review-wave-svg"
          preserveAspectRatio="none"
          role="img"
          aria-label="Gráfico de onda de vantagem entre Brancas e Pretas por jogada"
          onPointerDown={(e) => {
            draggingRef.current = true;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore pointer capture issues on synthetic events
            }
            pickPlyFromClientX(e.clientX);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            pickPlyFromClientX(e.clientX);
          }}
          onPointerUp={() => {
            draggingRef.current = false;
          }}
          onPointerCancel={() => {
            draggingRef.current = false;
          }}
        >
          <defs>
            <linearGradient id="waveBlackBg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1b1d24" />
              <stop offset="100%" stopColor="#090a0e" />
            </linearGradient>
            <linearGradient id="waveWhiteFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="65%" stopColor="#eef2f7" />
              <stop offset="100%" stopColor="#d8dfe9" />
            </linearGradient>
          </defs>

          {/* Black territory background */}
          <rect x="0" y="0" width={W} height={H} fill="url(#waveBlackBg)" />

          {/* White advantage smooth wave filling from bottom up */}
          <path d={whiteAreaPath} fill="url(#waveWhiteFill)" />

          {/* Crisp wave crest contour */}
          <path
            d={linePath}
            fill="none"
            stroke="rgba(148, 163, 184, 0.85)"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />

          {/* 50/50 equilibrium midline (always readable over both white & black!) */}
          <line
            x1="0"
            y1={H / 2}
            x2={W}
            y2={H / 2}
            stroke="rgba(148, 163, 184, 0.55)"
            strokeWidth="1"
            strokeDasharray="4 4"
            vectorEffect="non-scaling-stroke"
          />

          {/* Active move vertical scrubber line */}
          {activePoint && (
            <line
              x1={activePoint.x}
              y1="0"
              x2={activePoint.x}
              y2={H}
              stroke="#f59e0b"
              strokeWidth="1.8"
              strokeDasharray="3 2"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>

        {/* Perfectly round move markers positioned in % over the wave */}
        <div className="review-wave-dots-layer" aria-hidden="true">
          {points.map((pt) => {
            if (!pt.item) return null;
            const it = pt.item;
            const isSelected = activeItem?.ply === it.ply;
            const isSpecial =
              it.tier === 'capivarada' ||
              it.tier === 'genio' ||
              it.tier === 'mestre' ||
              it.tier === 'deslize';
            if (!isSelected && !isSpecial) return null;
            const leftPct = (pt.x / W) * 100;
            const topPct = (pt.y / H) * 100;
            return (
              <button
                key={it.ply}
                type="button"
                className={`review-wave-dot ${isSelected ? 'selected' : ''}`}
                style={{
                  left: `${leftPct.toFixed(2)}%`,
                  top: `${topPct.toFixed(2)}%`,
                  backgroundColor: TIER_META[it.tier].color,
                }}
                title={`#${it.ply} ${it.san} — ${TIER_META[it.tier].icon} ${TIER_META[it.tier].label} (${formatScoreCp(it.whiteCpAfter, it.mateAfter)})`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectPly(it.ply);
                }}
              />
            );
          })}
        </div>
      </div>

      <small className="muted-text" style={{ fontSize: '0.72rem' }}>
        🌊 Onda de vantagem (branco = Brancas · preto = Pretas) — clique ou arraste para viajar pelos lances!
      </small>
    </div>
  );
};

export const MatchReviewPanel: React.FC<MatchReviewPanelProps> = ({
  startFen,
  moves,
  currentPly,
  whiteName = 'Brancas',
  blackName = 'Pretas',
  onJumpToPly,
  onReviewArrowsChange,
}) => {
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [items, setItems] = useState<MoveReviewItem[] | null>(null);
  const [opening, setOpening] = useState<DetectedOpening | null>(null);
  const [selectedPly, setSelectedPly] = useState<number>(0);
  const [listFilter, setListFilter] = useState<'all' | 'best' | 'errors'>('all');
  const cancelRef = useRef(false);
  const workerRef = useRef<Worker | null>(null);

  useEffect(() => {
    setItems(null);
    setOpening(null);
    setRunning(false);
    setProgress(0);
    setSelectedPly(0);
    cancelRef.current = true;
    workerRef.current?.terminate();
    workerRef.current = null;
    onReviewArrowsChange?.([]);
  }, [startFen, moves.length]);

  useEffect(() => {
    return () => {
      cancelRef.current = true;
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  // Keep selected move synced when user navigates via board buttons or keyboard arrows!
  useEffect(() => {
    if (items && currentPly !== undefined && currentPly >= 1 && currentPly <= items.length) {
      setSelectedPly(currentPly);
    }
  }, [currentPly, items]);

  const activeItem = useMemo(() => {
    if (!items || items.length === 0) return null;
    return items.find((i) => i.ply === selectedPly) ?? items[items.length - 1];
  }, [items, selectedPly]);

  // Emit educational board arrows for the currently inspected move!
  useEffect(() => {
    if (!onReviewArrowsChange) return;
    if (!activeItem) {
      onReviewArrowsChange([]);
      return;
    }

    const arrows: BoardArrow[] = [];
    const isMistake =
      activeItem.tier === 'vacilo' ||
      activeItem.tier === 'deslize' ||
      activeItem.tier === 'capivarada';

    if (isMistake) {
      // Show played mistake in RED ("??")
      arrows.push({
        id: `rev-played-${activeItem.ply}`,
        from: activeItem.from,
        to: activeItem.to,
        color: 'red',
        locked: true,
        order: 0,
        label: activeItem.tier === 'capivarada' ? '??' : '?!',
      });
      // Show what SHOULD have been played (Green 1) + opponent punishment of actual move (Blue dashed !)
      if (activeItem.bestUci && activeItem.bestUci.length >= 4) {
        arrows.push({
          id: `rev-best-${activeItem.ply}`,
          from: activeItem.bestUci.slice(0, 2),
          to: activeItem.bestUci.slice(2, 4),
          color: 'green',
          locked: true,
          order: 1,
          label: '★',
        });
      }
      if (activeItem.punishUci && activeItem.punishUci.length >= 4) {
        arrows.push({
          id: `rev-punish-${activeItem.ply}`,
          from: activeItem.punishUci.slice(0, 2),
          to: activeItem.punishUci.slice(2, 4),
          color: 'blue',
          locked: true,
          order: 2,
          label: '!',
          dashed: true,
        });
      }
    } else {
      // Strong move: show played move in GREEN (badge icon) + opponent's expected reply (Blue dashed 2)
      arrows.push({
        id: `rev-good-${activeItem.ply}`,
        from: activeItem.from,
        to: activeItem.to,
        color: 'green',
        locked: true,
        order: 1,
        label:
          activeItem.tier === 'genio'
            ? '⚡'
            : activeItem.tier === 'mestre'
              ? '💎'
              : '✓',
      });
      if (activeItem.punishUci && activeItem.punishUci.length >= 4) {
        arrows.push({
          id: `rev-next-${activeItem.ply}`,
          from: activeItem.punishUci.slice(0, 2),
          to: activeItem.punishUci.slice(2, 4),
          color: 'blue',
          locked: true,
          order: 2,
          label: '2',
          dashed: true,
        });
      }
    }

    onReviewArrowsChange(arrows);
  }, [activeItem, onReviewArrowsChange]);

  const startReview = async () => {
    if (moves.length === 0 || running) return;
    cancelRef.current = false;
    setRunning(true);
    setProgress(0);
    setItems(null);

    const detected = detectOpening(moves.map((m) => m.san));
    setOpening(detected);

    const worker = new Worker('/stockfish/stockfish.js');
    workerRef.current = worker;

    await new Promise<void>((res) => {
      const onInit = (e: MessageEvent<string>) => {
        const line = String(e.data ?? '');
        if (line.startsWith('uciok')) {
          worker.postMessage('setoption name Skill Level value 20');
          worker.postMessage('setoption name Contempt value 0');
          worker.postMessage('setoption name MultiPV value 2');
          worker.postMessage('isready');
        } else if (line.includes('readyok')) {
          worker.removeEventListener('message', onInit);
          res();
        }
      };
      worker.addEventListener('message', onInit);
      worker.postMessage('uci');
    });

    const fens = [startFen, ...moves.map((m) => m.fenAfter)];
    const evals: DeepPosEval[] = [];

    for (let i = 0; i < fens.length; i++) {
      if (cancelRef.current) {
        worker.terminate();
        workerRef.current = null;
        setRunning(false);
        return;
      }
      const ev = await evaluateFenMultiPv2(worker, fens[i], 9);
      evals.push(ev);
      setProgress(Math.round(((i + 1) / fens.length) * 100));
    }

    worker.terminate();
    workerRef.current = null;
    if (cancelRef.current) return;

    const bookPlies = detected?.bookPlies ?? 0;

    const review: MoveReviewItem[] = moves.map((m, idx) => {
      const ply = idx + 1;
      const color: Color = idx % 2 === 0 ? 'w' : 'b';
      const beforeEv = evals[idx];
      const afterEv = evals[idx + 1];
      const moverBefore = color === 'w' ? beforeEv.whiteCp : -beforeEv.whiteCp;
      const moverAfter = color === 'w' ? afterEv.whiteCp : -afterEv.whiteCp;
      const moverMateBefore =
        beforeEv.whiteMate !== null ? (color === 'w' ? beforeEv.whiteMate : -beforeEv.whiteMate) : null;
      const moverMateAfter =
        afterEv.whiteMate !== null ? (color === 'w' ? afterEv.whiteMate : -afterEv.whiteMate) : null;
      const winBefore = scoreToWinPct(moverBefore, moverMateBefore);
      const winAfter = scoreToWinPct(moverAfter, moverMateAfter);
      const winDrop = Math.max(0, winBefore - winAfter);
      const cpLoss = Math.max(0, moverBefore - moverAfter);
      const playedUci = `${m.from}${m.to}`;

      const tier = classifyDeepMove({
        ply,
        bookPlies,
        winDrop,
        whiteCpBefore: beforeEv.whiteCp,
        whiteCpAfter: afterEv.whiteCp,
        mateBefore: beforeEv.whiteMate,
        mateAfter: afterEv.whiteMate,
        mover: color,
        prevFen: fens[idx],
        nextFen: fens[idx + 1],
        bestMoveUci: beforeEv.bestMove,
        playedUci,
        secondMoveWinGap: beforeEv.secondMoveWinGap,
      });

      const bestUci = beforeEv.bestMove;
      const bestSan = uciToSan(fens[idx], bestUci);
      const bestPvSans = pvUcisToSans(fens[idx], beforeEv.bestPv);
      const punishUci = afterEv.bestMove;
      const punishSan = uciToSan(fens[idx + 1], punishUci);

      const { coachNote, betterNote } = buildCoachNarrative(
        tier,
        m.san,
        m.from,
        m.to,
        fens[idx],
        bestUci,
        bestSan,
        bestPvSans,
        punishSan,
        cpLoss,
        detected?.name ?? null
      );

      return {
        ply,
        from: m.from,
        to: m.to,
        san: m.san,
        color,
        fenBefore: fens[idx],
        fenAfter: fens[idx + 1],
        whiteCpBefore: Math.max(-900, Math.min(900, beforeEv.whiteCp)),
        whiteCpAfter: Math.max(-900, Math.min(900, afterEv.whiteCp)),
        mateBefore: beforeEv.whiteMate,
        mateAfter: afterEv.whiteMate,
        cpLoss,
        tier,
        bestUci,
        bestSan,
        bestPvUcis: beforeEv.bestPv.slice(0, 3),
        bestPvSans,
        punishUci,
        punishSan,
        coachNote,
        betterNote,
      };
    });

    setItems(review);
    // Automatically focus on the most instructive moment (biggest blunder or best master move)
    const firstInteresting =
      review.find((r) => r.tier === 'capivarada' || r.tier === 'deslize') ??
      review.find((r) => r.tier === 'genio' || r.tier === 'mestre') ??
      review[review.length - 1];
    if (firstInteresting) {
      setSelectedPly(firstInteresting.ply);
      onJumpToPly(firstInteresting.ply);
    }
    setRunning(false);
  };

  const summary = useMemo(() => {
    if (!items || items.length === 0) return null;

    const sideStats = (c: Color) => {
      const side = items.filter((i) => i.color === c);
      const acc = accuracyFromMoves(side);
      const openingMoves = side.filter((i) => i.ply <= 12);
      const middleMoves = side.filter((i) => i.ply > 12 && i.ply <= 36);
      const endMoves = side.filter((i) => i.ply > 36);

      const counts: Record<MoveQualityTier, number> = {
        classico: 0,
        genio: 0,
        mestre: 0,
        cirurgico: 0,
        solido: 0,
        vacilo: 0,
        deslize: 0,
        capivarada: 0,
      };
      for (const it of side) counts[it.tier]++;

      return {
        acc,
        elo: estimateMatchElo(acc),
        counts,
        phases: {
          opening: openingMoves.length > 0 ? accuracyFromMoves(openingMoves) : null,
          middle: middleMoves.length > 0 ? accuracyFromMoves(middleMoves) : null,
          end: endMoves.length > 0 ? accuracyFromMoves(endMoves) : null,
        },
      };
    };

    const white = sideStats('w');
    const black = sideStats('b');

    // Turning point: largest absolute swing in whiteCp
    let turningPoint: MoveReviewItem | null = null;
    let maxSwing = 0;
    for (const it of items) {
      const swing = Math.abs(it.whiteCpAfter - it.whiteCpBefore);
      if (swing > maxSwing) {
        maxSwing = swing;
        turningPoint = it;
      }
    }

    const worstBlunder = [...items].sort((a, b) => b.cpLoss - a.cpLoss)[0] ?? null;
    const bestHighlight =
      items.find((i) => i.tier === 'genio') ??
      items.find((i) => i.tier === 'mestre') ??
      items.find((i) => i.tier === 'cirurgico') ??
      null;

    // Personalized Portuguese lessons ("🎓 O que aprender desta partida")
    const lessons: string[] = [];
    const totalBlunders = white.counts.capivarada + black.counts.capivarada;
    const totalMaster =
      white.counts.genio + black.counts.genio + white.counts.mestre + black.counts.mestre;

    if (opening) {
      lessons.push(`📖 Abertura jogada: ${opening.name} (${opening.eco}). ${opening.tip}`);
    }
    if (turningPoint && maxSwing >= 150) {
      const sidePt = turningPoint.color === 'w' ? whiteName : blackName;
      lessons.push(
        `🔄 Ponto de virada no lance #${turningPoint.ply} (${sidePt}: ${turningPoint.san}) — a vantagem mudou ${(maxSwing / 100).toFixed(1)} peões de uma vez.`
      );
    }
    if (totalMaster > 0) {
      lessons.push(
        `💎 ${totalMaster} ${totalMaster === 1 ? 'lance de nível Mestre/Gênio' : 'lances de nível Mestre/Gênio'} encontrados! Clique no filtro "Melhores" para rever os acertos de elite.`
      );
    }
    if (totalBlunders > 0 && worstBlunder) {
      lessons.push(
        `🦫 Antes de jogar lances decisivos (como ${worstBlunder.san} no lance #${worstBlunder.ply}), faça o checklist de 3 segundos: "Alguma peça minha fica solta ou levo xeque/garfo?".`
      );
    } else {
      lessons.push(
        '🛡️ Partida muito disciplinada — zero capivaradas fatais! O diferencial veio na precisão posicional.'
      );
    }

    return {
      white,
      black,
      turningPoint: turningPoint && maxSwing >= 120 ? turningPoint : null,
      worstBlunder: worstBlunder && worstBlunder.cpLoss >= 120 ? worstBlunder : null,
      bestHighlight,
      lessons,
    };
  }, [items, opening, whiteName, blackName]);

  const filteredItems = useMemo(() => {
    if (!items) return [];
    if (listFilter === 'best') {
      return items.filter(
        (i) => i.tier === 'genio' || i.tier === 'mestre' || i.tier === 'cirurgico'
      );
    }
    if (listFilter === 'errors') {
      return items.filter(
        (i) => i.tier === 'vacilo' || i.tier === 'deslize' || i.tier === 'capivarada'
      );
    }
    return items;
  }, [items, listFilter]);

  const selectAndJump = (ply: number) => {
    setSelectedPly(ply);
    onJumpToPly(ply);
  };

  if (moves.length === 0) return null;

  return (
    <div className="review-meter-card stack-sm">
      <div className="row-wrap gap-xs align-center" style={{ justifyContent: 'space-between' }}>
        <strong className="text-sm">
          <BiIcon name="mortarboard" fill /> Análise Completa da Partida
        </strong>
        {!running ? (
          <button
            type="button"
            className="btn btn-primary btn-xs"
            onClick={() => void startReview()}
          >
            <BiIcon name={items ? 'arrow-repeat' : 'bar-chart'} fill />{' '}
            {items ? 'Reanalisar tudo' : 'Analisar Partida'}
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
        <div className="stack-xs">
          <small className="muted-text">
            Avaliando cada lance com Stockfish MultiPV (melhores, únicos, erros e punições)...{' '}
            <strong>{progress}%</strong>
          </small>
          <div className="review-progress-track">
            <div className="review-progress-fill" style={{ width: `${progress}%` }} />
          </div>
        </div>
      )}

      {items && summary && (
        <div className="stack-sm">
          {/* Detected Opening Banner */}
          {opening && (
            <div className="review-opening-pill">
              <span>
                📖 <strong>{opening.name}</strong> <span className="mono">({opening.eco})</span>
              </span>
              <small>{opening.tip}</small>
            </div>
          )}

          {/* Precision + Estimated Elo + 3-Phase Breakdown */}
          <div className="review-acc-grid">
            <div className="review-acc-box">
              <div className="row-wrap align-center" style={{ justifyContent: 'space-between' }}>
                <small className="muted-text">⬜ {whiteName}</small>
                <span className="elo-est-pill">~{summary.white.elo}</span>
              </div>
              <strong>{summary.white.acc}% precisão</strong>
              <div className="phase-mini-row">
                {summary.white.phases.opening !== null && (
                  <span>Abert. {summary.white.phases.opening}%</span>
                )}
                {summary.white.phases.middle !== null && (
                  <span>Meio {summary.white.phases.middle}%</span>
                )}
                {summary.white.phases.end !== null && (
                  <span>Final {summary.white.phases.end}%</span>
                )}
              </div>
            </div>

            <div className="review-acc-box">
              <div className="row-wrap align-center" style={{ justifyContent: 'space-between' }}>
                <small className="muted-text">⬛ {blackName}</small>
                <span className="elo-est-pill">~{summary.black.elo}</span>
              </div>
              <strong>{summary.black.acc}% precisão</strong>
              <div className="phase-mini-row">
                {summary.black.phases.opening !== null && (
                  <span>Abert. {summary.black.phases.opening}%</span>
                )}
                {summary.black.phases.middle !== null && (
                  <span>Meio {summary.black.phases.middle}%</span>
                )}
                {summary.black.phases.end !== null && (
                  <span>Final {summary.black.phases.end}%</span>
                )}
              </div>
            </div>
          </div>

          {/* Interactive Black & White Smooth Advantage Wave Graph (rodeo.chess style) */}
          <EvalWaveChart
            items={items}
            activeItem={activeItem}
            whiteName={whiteName}
            blackName={blackName}
            onSelectPly={selectAndJump}
          />

          {/* Interactive Move-by-Move Coach Card */}
          {activeItem && (
            <div
              className="coach-detail-card stack-xs"
              style={{ borderColor: TIER_META[activeItem.tier].color }}
            >
              <div
                className="row-wrap gap-xs align-center"
                style={{ justifyContent: 'space-between' }}
              >
                <div className="row-wrap gap-xs align-center">
                  <span
                    className="coach-tier-badge"
                    style={{
                      background: TIER_META[activeItem.tier].bg,
                      borderColor: TIER_META[activeItem.tier].color,
                      color: TIER_META[activeItem.tier].color,
                    }}
                  >
                    {TIER_META[activeItem.tier].icon} {TIER_META[activeItem.tier].label}
                  </span>
                  <strong>
                    {Math.ceil(activeItem.ply / 2)}
                    {activeItem.color === 'w' ? '.' : '...'} {activeItem.san}
                  </strong>
                  <span className="mono badge-subtle">
                    {formatScoreCp(activeItem.whiteCpBefore, activeItem.mateBefore)} →{' '}
                    {formatScoreCp(activeItem.whiteCpAfter, activeItem.mateAfter)}
                  </span>
                </div>

                <div className="row-wrap gap-xs">
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    disabled={activeItem.ply <= 1}
                    onClick={() => selectAndJump(Math.max(1, activeItem.ply - 1))}
                  >
                    ◀
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    disabled={activeItem.ply >= items.length}
                    onClick={() => selectAndJump(Math.min(items.length, activeItem.ply + 1))}
                  >
                    ▶
                  </button>
                </div>
              </div>

              <p className="coach-note-text">{activeItem.coachNote}</p>

              {activeItem.betterNote && (
                <div className="coach-better-box">
                  <strong>💡 O que poderia ter jogado:</strong> {activeItem.betterNote}
                </div>
              )}

              <div className="row-wrap gap-xs align-center">
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  onClick={() => onJumpToPly(Math.max(0, activeItem.ply - 1))}
                  title="Volta 1 lance antes desta jogada para você testar outra ideia no tabuleiro (Modo Teste)"
                >
                  🧪 Tentar outra jogada aqui
                </button>
                {activeItem.bestPvSans.length > 0 && (
                  <small className="muted-text mono">
                    Linha ideal: {activeItem.bestPvSans.join(' → ')}
                  </small>
                )}
              </div>
            </div>
          )}

          {/* 8 Original EleitoChess Tier Counters */}
          <div className="review-tiers-grid">
            {(Object.keys(TIER_META) as MoveQualityTier[]).map((tier) => {
              const meta = TIER_META[tier];
              const wCount = summary.white.counts[tier];
              const bCount = summary.black.counts[tier];
              return (
                <div
                  key={tier}
                  className="review-tier-pill"
                  style={{ borderColor: meta.color, background: meta.bg }}
                  title={meta.desc}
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

          {/* Key Turning Point & Quick Jump Highlights */}
          <div className="row-wrap gap-xs">
            {summary.bestHighlight && (
              <button
                type="button"
                className="btn btn-secondary btn-xs flex-1"
                onClick={() => selectAndJump(summary.bestHighlight!.ply)}
              >
                {TIER_META[summary.bestHighlight.tier].icon} Melhor:{' '}
                {summary.bestHighlight.san} (#{summary.bestHighlight.ply})
              </button>
            )}
            {summary.turningPoint && (
              <button
                type="button"
                className="btn btn-secondary btn-xs flex-1"
                onClick={() => selectAndJump(summary.turningPoint!.ply)}
              >
                🔄 Virada: {summary.turningPoint.san} (#{summary.turningPoint.ply})
              </button>
            )}
            {summary.worstBlunder && (
              <button
                type="button"
                className="btn btn-danger-ghost btn-xs flex-1"
                onClick={() => selectAndJump(summary.worstBlunder!.ply)}
              >
                🦫 Pior: {summary.worstBlunder.san} (#{summary.worstBlunder.ply})
              </button>
            )}
          </div>

          {/* Interactive Classified Move Timeline with Filters */}
          <div className="stack-xs">
            <div className="row-wrap gap-xs align-center" style={{ justifyContent: 'space-between' }}>
              <small className="muted-text">
                <strong>Lances classificados</strong> (clique para aprender):
              </small>
              <div className="segmented">
                <button
                  type="button"
                  className={listFilter === 'all' ? 'active' : ''}
                  onClick={() => setListFilter('all')}
                >
                  Todos ({items.length})
                </button>
                <button
                  type="button"
                  className={listFilter === 'best' ? 'active' : ''}
                  onClick={() => setListFilter('best')}
                >
                  ⚡💎 Melhores
                </button>
                <button
                  type="button"
                  className={listFilter === 'errors' ? 'active' : ''}
                  onClick={() => setListFilter('errors')}
                >
                  💥🦫 Erros
                </button>
              </div>
            </div>

            <div className="review-timeline-strip">
              {filteredItems.length === 0 ? (
                <small className="muted-text">Nenhum lance nesta categoria.</small>
              ) : (
                filteredItems.map((it) => {
                  const meta = TIER_META[it.tier];
                  return (
                    <button
                      key={it.ply}
                      type="button"
                      className={`review-move-pill ${activeItem?.ply === it.ply ? 'active' : ''}`}
                      style={{ borderColor: meta.color }}
                      onClick={() => selectAndJump(it.ply)}
                      title={`${meta.icon} ${meta.label} — ${it.coachNote}`}
                    >
                      <span>{meta.icon}</span>
                      <strong>
                        {Math.ceil(it.ply / 2)}
                        {it.color === 'w' ? '.' : '...'}
                        {it.san}
                      </strong>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Personalized Lessons ("🎓 O que aprender desta partida") */}
          <div className="review-lessons-box stack-xs">
            <strong>🎓 Lições desta partida</strong>
            <ul>
              {summary.lessons.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
