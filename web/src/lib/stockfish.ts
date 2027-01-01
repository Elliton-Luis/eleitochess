export interface StockfishLine {
  multipv: number;
  depth: number;
  /** Score from White's perspective */
  cp: number | null;
  mate: number | null;
  /** Score from the side-to-move's perspective (for comparing best vs worst move) */
  moverScore: number;
  pv: string[];
}

export interface StockfishEvaluation {
  depth: number;
  /** Score in centipawns from White's perspective */
  cp: number | null;
  /** Forced mate in N moves from White's perspective */
  mate: number | null;
  /** 1. Best move UCI for side-to-move (e.g. "g1f3") */
  bestMove: string | null;
  /** 2. Expected opponent reply UCI (e.g. "b8c6") */
  nextReply: string | null;
  /** 3. Side-to-move's follow-up move after opponent's reply (e.g. "f1b5") */
  followUpMove: string | null;
  pv: string[];
  /** Worst legal move (blunder) + opponent's punishing consequence! */
  worstMove: string | null;
  worstReply: string | null;
  worstCp: number | null;
  worstMate: number | null;
  thinking: boolean;
}

export interface BotMoveResult {
  from: string;
  to: string;
  promotion?: 'q' | 'r' | 'b' | 'n';
  pv: string[];
  cp: number | null;
  mate: number | null;
}

export type BotDifficulty = 'beginner' | 'casual' | 'strong' | 'master';

const BOT_PRESETS: Record<BotDifficulty, { skill: number; depth: number; label: string; elo: string }> = {
  beginner: { skill: 1, depth: 2, label: '🐣 Iniciante', elo: '~600' },
  casual: { skill: 6, depth: 5, label: '🦊 Casual', elo: '~1200' },
  strong: { skill: 13, depth: 9, label: '🦅 Forte', elo: '~1800' },
  master: { skill: 20, depth: 12, label: '👑 Mestre', elo: '~2500' },
};

export const BOT_LEVELS = Object.entries(BOT_PRESETS).map(([id, info]) => ({
  id: id as BotDifficulty,
  ...info,
}));

function scoreToNumber(cp: number | null, mate: number | null): number {
  if (mate !== null) return mate > 0 ? 100_000 - mate * 100 : -100_000 - mate * 100;
  return cp ?? 0;
}

/**
 * Lazy-loaded Stockfish Web Worker controller.
 * Supports:
 * - Post-game / Replay deep analysis (Best Move + Next Reply + Worst Blunder & Opponent Consequence)
 * - Offline Bot opponent with skill levels
 * NEVER loaded during live multiplayer games!
 */
export class StockfishAnalyzer {
  private worker: Worker | null = null;
  private currentTurn: 'w' | 'b' = 'w';
  private phase: 'idle' | 'deep-best' | 'deep-worst' | 'bot' = 'idle';
  private activeFen = '';
  private linesByMove = new Map<string, StockfishLine>();
  private onEvalUpdate: ((ev: StockfishEvaluation) => void) | null = null;
  private onBotMove: ((res: BotMoveResult | null) => void) | null = null;

  private latest: StockfishEvaluation = {
    depth: 0,
    cp: 0,
    mate: null,
    bestMove: null,
    nextReply: null,
    followUpMove: null,
    pv: [],
    worstMove: null,
    worstReply: null,
    worstCp: null,
    worstMate: null,
    thinking: false,
  };

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker('/stockfish/stockfish.js');
    worker.onmessage = (e: MessageEvent<string>) => {
      this.handleLine(String(e.data ?? ''));
    };
    worker.postMessage('uci');
    worker.postMessage('isready');
    this.worker = worker;
    return worker;
  }

  /**
   * Analyzes a position deeply:
   * Phase 1: finds Best Move + Opponent's Next Reply up to `depth`.
   * Phase 2 (when `includeWorst` is true): scans MultiPV to discover the Worst Move & its opponent punishment!
   */
  analyze(
    fen: string,
    depth: number,
    onUpdate: (ev: StockfishEvaluation) => void,
    includeWorst = true
  ): void {
    const worker = this.ensureWorker();
    this.activeFen = fen;
    this.onEvalUpdate = onUpdate;
    this.onBotMove = null;
    this.currentTurn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
    this.linesByMove.clear();
    this.phase = includeWorst ? 'deep-best' : 'deep-best';

    this.latest = {
      depth: 0,
      cp: null,
      mate: null,
      bestMove: null,
      nextReply: null,
      followUpMove: null,
      pv: [],
      worstMove: null,
      worstReply: null,
      worstCp: null,
      worstMate: null,
      thinking: true,
    };
    this.shouldScanWorst = includeWorst;
    onUpdate({ ...this.latest });

    worker.postMessage('stop');
    worker.postMessage('setoption name Skill Level value 20');
    worker.postMessage('setoption name MultiPV value 1');
    worker.postMessage(`position fen ${fen}`);
    worker.postMessage(`go depth ${depth}`);
  }

  private shouldScanWorst = false;

  /** Computes a move for the offline Stockfish Bot at the chosen difficulty */
  computeBotMove(
    fen: string,
    difficulty: BotDifficulty,
    callback: (res: BotMoveResult | null) => void
  ): void {
    const worker = this.ensureWorker();
    const cfg = BOT_PRESETS[difficulty];
    this.activeFen = fen;
    this.currentTurn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
    this.onEvalUpdate = null;
    this.onBotMove = callback;
    this.phase = 'bot';
    this.latest = {
      ...this.latest,
      cp: null,
      mate: null,
      pv: [],
      bestMove: null,
      thinking: true,
    };

    worker.postMessage('stop');
    worker.postMessage(`setoption name Skill Level value ${cfg.skill}`);
    worker.postMessage('setoption name MultiPV value 1');
    worker.postMessage(`position fen ${fen}`);
    worker.postMessage(`go depth ${cfg.depth}`);
  }

  stop(): void {
    this.phase = 'idle';
    if (this.worker) {
      this.worker.postMessage('stop');
    }
    this.latest = { ...this.latest, thinking: false };
    this.onEvalUpdate?.({ ...this.latest });
  }

  dispose(): void {
    this.phase = 'idle';
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.onEvalUpdate = null;
    this.onBotMove = null;
  }

  private handleLine(line: string): void {
    if (line.startsWith('info ') && line.includes(' score ')) {
      const depthMatch = line.match(/\bdepth (\d+)/);
      const mpvMatch = line.match(/\bmultipv (\d+)/);
      const cpMatch = line.match(/\bscore cp (-?\d+)/);
      const mateMatch = line.match(/\bscore mate (-?\d+)/);
      const pvMatch = line.match(/\bpv ([a-h1-8qrbn ]+)/);

      const sign = this.currentTurn === 'w' ? 1 : -1;
      const depth = depthMatch ? Number(depthMatch[1]) : 0;
      const multipv = mpvMatch ? Number(mpvMatch[1]) : 1;
      const rawCp = cpMatch ? Number(cpMatch[1]) : null;
      const rawMate = mateMatch ? Number(mateMatch[1]) : null;
      const whiteCp = rawCp !== null ? rawCp * sign : null;
      const whiteMate = rawMate !== null ? rawMate * sign : null;
      const pv = pvMatch ? pvMatch[1].trim().split(/\s+/).slice(0, 6) : [];

      if (this.phase === 'deep-best' || this.phase === 'bot') {
        const sameBest = pv[0] && pv[0] === this.latest.bestMove;
        const resolvedPv =
          pv.length >= 3 || !sameBest
            ? pv.length > 0
              ? pv
              : this.latest.pv
            : this.latest.pv.length > pv.length
              ? this.latest.pv
              : pv;

        this.latest = {
          ...this.latest,
          depth,
          cp: whiteCp,
          mate: whiteMate,
          bestMove: resolvedPv[0] ?? this.latest.bestMove,
          nextReply: resolvedPv[1] ?? null,
          followUpMove: resolvedPv[2] ?? null,
          pv: resolvedPv,
          thinking: true,
        };
        if (this.phase === 'deep-best') {
          this.onEvalUpdate?.({ ...this.latest });
        }
        return;
      }

      if (this.phase === 'deep-worst' && pv.length > 0) {
        const moverScore = scoreToNumber(rawCp, rawMate);
        this.linesByMove.set(pv[0], {
          multipv,
          depth,
          cp: whiteCp,
          mate: whiteMate,
          moverScore,
          pv,
        });
        // Stream worst move live as MultiPV lines arrive so the RED arrow shows immediately!
        if (this.linesByMove.size >= 2) {
          let worst: StockfishLine | null = null;
          for (const c of this.linesByMove.values()) {
            if (c.pv[0] === this.latest.bestMove) continue;
            if (!worst || c.moverScore < worst.moverScore) {
              worst = c;
            }
          }
          if (worst && worst.pv[0] !== this.latest.worstMove) {
            this.latest = {
              ...this.latest,
              worstMove: worst.pv[0],
              worstReply: worst.pv[1] ?? null,
              worstCp: worst.cp,
              worstMate: worst.mate,
            };
            this.onEvalUpdate?.({ ...this.latest });
          }
        }
      }
      return;
    }

    if (line.startsWith('bestmove ')) {
      const bm = line.split(' ')[1];

      if (this.phase === 'bot') {
        this.phase = 'idle';
        const cb = this.onBotMove;
        this.onBotMove = null;
        if (!cb) return;
        if (!bm || bm === '(none)' || bm.length < 4) {
          cb(null);
          return;
        }
        const promoChar = bm[4] as 'q' | 'r' | 'b' | 'n' | undefined;
        cb({
          from: bm.slice(0, 2),
          to: bm.slice(2, 4),
          promotion: promoChar,
          pv: this.latest.pv,
          cp: this.latest.cp,
          mate: this.latest.mate,
        });
        return;
      }

      if (this.phase === 'deep-best') {
        this.latest = {
          ...this.latest,
          bestMove: bm && bm !== '(none)' ? bm : this.latest.bestMove,
        };
        if (this.shouldScanWorst && this.worker && bm && bm !== '(none)') {
          // Kick off fast MultiPV scan (depth 4) to identify the worst legal move + opponent's punishment!
          this.phase = 'deep-worst';
          this.linesByMove.clear();
          this.worker.postMessage('setoption name MultiPV value 40');
          this.worker.postMessage(`position fen ${this.activeFen}`);
          this.worker.postMessage('go depth 4');
          this.onEvalUpdate?.({ ...this.latest });
        } else {
          this.phase = 'idle';
          this.latest = { ...this.latest, thinking: false };
          this.onEvalUpdate?.({ ...this.latest });
        }
        return;
      }

      if (this.phase === 'deep-worst') {
        this.phase = 'idle';
        const candidates = Array.from(this.linesByMove.values());
        let worst: StockfishLine | null = null;
        for (const c of candidates) {
          if (c.pv[0] === this.latest.bestMove) continue;
          if (!worst || c.moverScore < worst.moverScore) {
            worst = c;
          }
        }
        this.latest = {
          ...this.latest,
          worstMove: worst?.pv[0] ?? null,
          worstReply: worst?.pv[1] ?? null,
          worstCp: worst?.cp ?? null,
          worstMate: worst?.mate ?? null,
          thinking: false,
        };
        this.onEvalUpdate?.({ ...this.latest });
      }
    }
  }
}

export function formatEvalScore(cp: number | null, mate: number | null): string {
  if (mate !== null) {
    return mate > 0 ? `M${mate}` : `-M${Math.abs(mate)}`;
  }
  if (cp === null) return '0.0';
  const pawns = cp / 100;
  return pawns > 0 ? `+${pawns.toFixed(1)}` : pawns.toFixed(1);
}

export function evalToWhitePercent(ev: StockfishEvaluation): number {
  if (ev.mate !== null) return ev.mate > 0 ? 97 : 3;
  if (ev.cp === null) return 50;
  const pct = 50 + 50 * (2 / (1 + Math.exp(-0.0038 * ev.cp)) - 1);
  return Math.max(4, Math.min(96, Math.round(pct)));
}
