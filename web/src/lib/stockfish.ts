export interface StockfishEvaluation {
  depth: number;
  /** Score in centipawns from White's perspective (positive = White better) */
  cp: number | null;
  /** Forced mate in N moves from White's perspective (positive = White mates, negative = Black mates) */
  mate: number | null;
  bestMove: string | null; // UCI e.g. "e2e4"
  pv: string[];
  thinking: boolean;
}

/**
 * Lazy-loaded Stockfish Web Worker controller.
 * NEVER loaded during live gameplay — instantiated ONLY when the user explicitly
 * clicks "Analisar com Stockfish" in the Replay / Post-Game History modal.
 */
export class StockfishAnalyzer {
  private worker: Worker | null = null;
  private currentTurn: 'w' | 'b' = 'w';
  private onUpdate: ((evalState: StockfishEvaluation) => void) | null = null;
  private latest: StockfishEvaluation = {
    depth: 0,
    cp: 0,
    mate: null,
    bestMove: null,
    pv: [],
    thinking: false,
  };

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker('/stockfish/stockfish.js');
    worker.onmessage = (e: MessageEvent<string>) => {
      const line = String(e.data ?? '');
      this.handleLine(line);
    };
    worker.postMessage('uci');
    worker.postMessage('isready');
    this.worker = worker;
    return worker;
  }

  analyze(
    fen: string,
    depth: number,
    onUpdate: (evalState: StockfishEvaluation) => void
  ): void {
    const worker = this.ensureWorker();
    this.onUpdate = onUpdate;
    this.currentTurn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
    this.latest = {
      depth: 0,
      cp: null,
      mate: null,
      bestMove: null,
      pv: [],
      thinking: true,
    };
    onUpdate({ ...this.latest });

    worker.postMessage('stop');
    worker.postMessage(`position fen ${fen}`);
    worker.postMessage(`go depth ${depth}`);
  }

  stop(): void {
    if (this.worker) {
      this.worker.postMessage('stop');
    }
    this.latest = { ...this.latest, thinking: false };
    this.onUpdate?.({ ...this.latest });
  }

  dispose(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.onUpdate = null;
  }

  private handleLine(line: string): void {
    if (line.startsWith('info ') && line.includes(' score ')) {
      const depthMatch = line.match(/\bdepth (\d+)/);
      const cpMatch = line.match(/\bscore cp (-?\d+)/);
      const mateMatch = line.match(/\bscore mate (-?\d+)/);
      const pvMatch = line.match(/\bpv ([a-h1-8qrbn ]+)/);

      const sign = this.currentTurn === 'w' ? 1 : -1;
      const depth = depthMatch ? Number(depthMatch[1]) : this.latest.depth;
      const cp = cpMatch ? Number(cpMatch[1]) * sign : null;
      const mate = mateMatch ? Number(mateMatch[1]) * sign : null;
      const pv = pvMatch ? pvMatch[1].trim().split(/\s+/).slice(0, 6) : this.latest.pv;

      this.latest = {
        depth,
        cp,
        mate,
        bestMove: pv[0] ?? this.latest.bestMove,
        pv,
        thinking: true,
      };
      this.onUpdate?.({ ...this.latest });
      return;
    }

    if (line.startsWith('bestmove ')) {
      const bm = line.split(' ')[1];
      this.latest = {
        ...this.latest,
        bestMove: bm && bm !== '(none)' ? bm : this.latest.bestMove,
        thinking: false,
      };
      this.onUpdate?.({ ...this.latest });
    }
  }
}

export function formatEvalScore(ev: StockfishEvaluation): string {
  if (ev.mate !== null) {
    return ev.mate > 0 ? `M${ev.mate}` : `-M${Math.abs(ev.mate)}`;
  }
  if (ev.cp === null) return '0.0';
  const pawns = ev.cp / 100;
  return pawns > 0 ? `+${pawns.toFixed(1)}` : pawns.toFixed(1);
}

/** Converts centipawn/mate eval to White's bar percentage (5%..95%) */
export function evalToWhitePercent(ev: StockfishEvaluation): number {
  if (ev.mate !== null) return ev.mate > 0 ? 97 : 3;
  if (ev.cp === null) return 50;
  // Sigmoid scaling like Lichess/Chess.com
  const pct = 50 + 50 * (2 / (1 + Math.exp(-0.0038 * ev.cp)) - 1);
  return Math.max(4, Math.min(96, Math.round(pct)));
}
