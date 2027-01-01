import {
  formatRoomCodeDisplay,
  getBoardPieces,
  getModePreset,
  type Color,
  type GameEndReason,
  type GameModeId,
  type PieceSymbol,
} from '@eleitochess/shared';
import type { RivalRecord } from './localStats.ts';

const UNICODE_PIECE: Record<Color, Record<PieceSymbol, string>> = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
};

const REASON_PT: Record<GameEndReason, string> = {
  checkmate: 'Xeque-mate',
  'king-of-the-hill': 'Rei da Colina',
  timeout: 'Tempo esgotado',
  resign: 'Desistência',
  stalemate: 'Afogamento',
  threefold: 'Repetição Tripla',
  insufficient: 'Material Insuficiente',
  'fifty-move': 'Regra dos 50 Lances',
  'draw-agreement': 'Empate por Acordo',
};

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.closePath();
}

export interface MatchCardInput {
  roomId: string;
  whiteName: string;
  blackName: string;
  winner: Color | 'draw';
  reason: GameEndReason;
  modeId: GameModeId;
  timeLabel: string;
  totalMoves: number;
  finalFen: string;
  lastMove?: { from: string; to: string } | null;
  h2h?: { wWins: number; bWins: number; draws: number } | null;
}

/**
 * Generates a crisp, minimalist, WhatsApp/Instagram-ready Match Summary PNG card (900x1120).
 */
export function generateMatchCardDataUrl(input: MatchCardInput): string {
  const W = 900;
  const H = 1120;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0f131a');
  bg.addColorStop(0.55, '#151922');
  bg.addColorStop(1, '#0d1016');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Top accent bar
  const accent = ctx.createLinearGradient(0, 0, W, 0);
  accent.addColorStop(0, '#81b64c');
  accent.addColorStop(1, '#4ade80');
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, W, 10);

  // Header brand + room metadata
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 38px Inter, system-ui, sans-serif';
  ctx.fillText('♞ EleitoChess', 56, 78);

  const modeName =
    input.modeId === 'custom' ? 'Personalizado' : getModePreset(input.modeId).shortLabel;
  const metaText = `${input.timeLabel} · ${modeName} · #${formatRoomCodeDisplay(input.roomId)}`;
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 22px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(metaText, W - 56, 74);
  ctx.textAlign = 'left';

  // Winner headline pill
  const headline =
    input.winner === 'draw'
      ? `🤝 Empate · ${REASON_PT[input.reason]}`
      : `👑 ${input.winner === 'w' ? input.whiteName : input.blackName} venceu por ${REASON_PT[input.reason]}`;

  roundRect(ctx, 56, 108, W - 112, 74, 18);
  ctx.fillStyle =
    input.winner === 'draw' ? 'rgba(250, 204, 21, 0.14)' : 'rgba(129, 182, 76, 0.16)';
  ctx.fill();
  ctx.strokeStyle = input.winner === 'draw' ? '#fde047' : '#81b64c';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 28px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(headline, W / 2, 154);

  // Draw crisp 8x8 final board centered
  const boardSize = 624;
  const sqSize = boardSize / 8;
  const bx = (W - boardSize) / 2;
  const by = 212;

  ctx.save();
  roundRect(ctx, bx - 6, by - 6, boardSize + 12, boardSize + 12, 16);
  ctx.fillStyle = '#262b36';
  ctx.fill();
  roundRect(ctx, bx, by, boardSize, boardSize, 12);
  ctx.clip();

  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = `${files[c]}${8 - r}`;
      const isLight = (r + c) % 2 === 0;
      ctx.fillStyle = isLight ? '#ebecd0' : '#739552';
      ctx.fillRect(bx + c * sqSize, by + r * sqSize, sqSize, sqSize);

      if (input.lastMove && (input.lastMove.from === sq || input.lastMove.to === sq)) {
        ctx.fillStyle = 'rgba(245, 246, 130, 0.56)';
        ctx.fillRect(bx + c * sqSize, by + r * sqSize, sqSize, sqSize);
      }
    }
  }

  // Draw final pieces with high-contrast silhouette
  const pieces = getBoardPieces(input.finalFen);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(sqSize * 0.78)}px "Segoe UI Symbol", "Noto Sans Symbols 2", serif`;
  for (const p of pieces) {
    const fileIdx = files.indexOf(p.square[0]);
    const rankNum = Number(p.square[1]);
    if (fileIdx < 0 || !Number.isFinite(rankNum)) continue;
    const cx = bx + fileIdx * sqSize + sqSize / 2;
    const cy = by + (8 - rankNum) * sqSize + sqSize / 2 + 2;
    const glyph = UNICODE_PIECE[p.color][p.type];

    ctx.lineWidth = p.color === 'w' ? 4.5 : 3;
    ctx.strokeStyle = p.color === 'w' ? '#0f172a' : 'rgba(255,255,255,0.65)';
    ctx.strokeText(glyph, cx, cy);
    ctx.fillStyle = p.color === 'w' ? '#ffffff' : '#111827';
    ctx.fillText(glyph, cx, cy);
  }
  ctx.restore();

  // Players footer strip
  const fy = by + boardSize + 44;
  roundRect(ctx, 56, fy, W - 112, 130, 18);
  ctx.fillStyle = '#1b202b';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 18px Inter, system-ui, sans-serif';
  ctx.fillText('⬜ BRANCAS', 92, fy + 44);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 30px Inter, system-ui, sans-serif';
  ctx.fillText(input.whiteName.slice(0, 18), 92, fy + 86);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 18px Inter, system-ui, sans-serif';
  ctx.fillText('PRETAS ⬛', W - 92, fy + 44);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 30px Inter, system-ui, sans-serif';
  ctx.fillText(input.blackName.slice(0, 18), W - 92, fy + 86);

  // Center VS / H2H score
  ctx.textAlign = 'center';
  ctx.fillStyle = '#81b64c';
  ctx.font = '900 30px ui-monospace, Menlo, monospace';
  const centerScore = input.h2h
    ? `${input.h2h.wWins} × ${input.h2h.bWins}`
    : `${input.totalMoves} lances`;
  ctx.fillText(centerScore, W / 2, fy + 76);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 16px Inter, system-ui, sans-serif';
  ctx.fillText(
    input.h2h ? `Placar direto · ${input.totalMoves} lances` : 'Partida finalizada',
    W / 2,
    fy + 106
  );

  // Bottom signature
  ctx.fillStyle = '#64748b';
  ctx.font = '600 19px Inter, system-ui, sans-serif';
  ctx.fillText('eleitochess.vercel.app · Xadrez entre amigos', W / 2, H - 36);

  return canvas.toDataURL('image/png');
}

export interface PlayerProfileCardInput {
  playerName: string;
  rivals: RivalRecord[];
}

/**
 * Computes "Maior Inimigo" (most losses to) and "Maior Vítima" (most wins over)
 * and renders a sleek general Player History PNG card (900x1040).
 */
export function computePlayerRivalryHighlights(rivals: RivalRecord[]) {
  let wins = 0;
  let losses = 0;
  let draws = 0;
  let nemesis: RivalRecord | null = null;
  let victim: RivalRecord | null = null;

  for (const r of rivals) {
    wins += r.wins;
    losses += r.losses;
    draws += r.draws;

    if (r.losses > 0) {
      if (
        !nemesis ||
        r.losses > nemesis.losses ||
        (r.losses === nemesis.losses && r.losses - r.wins > nemesis.losses - nemesis.wins)
      ) {
        nemesis = r;
      }
    }
    if (r.wins > 0) {
      if (
        !victim ||
        r.wins > victim.wins ||
        (r.wins === victim.wins && r.wins - r.losses > victim.wins - victim.losses)
      ) {
        victim = r;
      }
    }
  }

  const total = wins + losses + draws;
  const winRate = total > 0 ? Math.round((wins / total) * 100) : 0;
  return { wins, losses, draws, total, winRate, nemesis, victim };
}

export function generatePlayerProfileCardDataUrl(input: PlayerProfileCardInput): string {
  const W = 900;
  const H = 1040;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const stats = computePlayerRivalryHighlights(input.rivals);

  // Dark editorial gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0d1118');
  bg.addColorStop(0.5, '#151b26');
  bg.addColorStop(1, '#0b0e14');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Top green-gold accent line
  const topBar = ctx.createLinearGradient(0, 0, W, 0);
  topBar.addColorStop(0, '#81b64c');
  topBar.addColorStop(0.5, '#facc15');
  topBar.addColorStop(1, '#38bdf8');
  ctx.fillStyle = topBar;
  ctx.fillRect(0, 0, W, 10);

  // Header
  ctx.fillStyle = '#81b64c';
  ctx.font = '800 22px Inter, system-ui, sans-serif';
  ctx.fillText('♞ ELEITOCHESS · HISTÓRICO DO JOGADOR', 56, 72);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 54px Inter, system-ui, sans-serif';
  ctx.fillText((input.playerName || 'Jogador').slice(0, 20), 56, 140);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 22px Inter, system-ui, sans-serif';
  ctx.fillText(
    `${stats.total} ${stats.total === 1 ? 'partida registrada' : 'partidas registradas'} · ${stats.winRate}% de vitórias`,
    56,
    178
  );

  // Big 3-stat row (Vitórias / Empates / Derrotas)
  const cardY = 224;
  const gap = 20;
  const boxW = (W - 112 - gap * 2) / 3;
  const boxes = [
    { label: 'VITÓRIAS', val: String(stats.wins), color: '#4ade80', bg: 'rgba(34,197,94,0.12)' },
    { label: 'EMPATES', val: String(stats.draws), color: '#fde047', bg: 'rgba(250,204,21,0.12)' },
    { label: 'DERROTAS', val: String(stats.losses), color: '#f87171', bg: 'rgba(239,68,68,0.12)' },
  ];

  boxes.forEach((b, i) => {
    const x = 56 + i * (boxW + gap);
    roundRect(ctx, x, cardY, boxW, 152, 20);
    ctx.fillStyle = b.bg;
    ctx.fill();
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = b.color;
    ctx.font = '900 62px ui-monospace, Menlo, monospace';
    ctx.fillText(b.val, x + boxW / 2, cardY + 86);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '800 18px Inter, system-ui, sans-serif';
    ctx.fillText(b.label, x + boxW / 2, cardY + 126);
  });

  // Win/Draw/Loss proportional bar
  const barY = 408;
  const barW = W - 112;
  roundRect(ctx, 56, barY, barW, 20, 10);
  ctx.fillStyle = '#262d3d';
  ctx.fill();
  if (stats.total > 0) {
    ctx.save();
    roundRect(ctx, 56, barY, barW, 20, 10);
    ctx.clip();
    const wW = (stats.wins / stats.total) * barW;
    const dW = (stats.draws / stats.total) * barW;
    const lW = barW - wW - dW;
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(56, barY, wW, 20);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(56 + wW, barY, dW, 20);
    ctx.fillStyle = '#f87171';
    ctx.fillRect(56 + wW + dW, barY, lW, 20);
    ctx.restore();
  }

  // Two Highlight Cards: Maior Vítima (left) & Maior Inimigo (right)
  const hlY = 468;
  const hlW = (W - 112 - 24) / 2;

  // Maior Vítima
  roundRect(ctx, 56, hlY, hlW, 210, 22);
  ctx.fillStyle = 'rgba(34, 197, 94, 0.1)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(74, 222, 128, 0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#4ade80';
  ctx.font = '800 20px Inter, system-ui, sans-serif';
  ctx.fillText('🎯 MAIOR VÍTIMA', 84, hlY + 48);

  if (stats.victim) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 36px Inter, system-ui, sans-serif';
    ctx.fillText(stats.victim.displayName.slice(0, 14), 84, hlY + 106);
    ctx.fillStyle = '#bbf7d0';
    ctx.font = '700 22px Inter, system-ui, sans-serif';
    ctx.fillText(`${stats.victim.wins} vitórias sobre ele(a)`, 84, hlY + 148);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 18px ui-monospace, Menlo, monospace';
    ctx.fillText(
      `Placar: ${stats.victim.wins}V · ${stats.victim.draws}E · ${stats.victim.losses}D`,
      84,
      hlY + 182
    );
  } else {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 24px Inter, system-ui, sans-serif';
    ctx.fillText('Nenhuma vítima ainda', 84, hlY + 118);
  }

  // Maior Inimigo
  const nemX = 56 + hlW + 24;
  roundRect(ctx, nemX, hlY, hlW, 210, 22);
  ctx.fillStyle = 'rgba(239, 68, 68, 0.1)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(248, 113, 113, 0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#f87171';
  ctx.font = '800 20px Inter, system-ui, sans-serif';
  ctx.fillText('😈 MAIOR INIMIGO', nemX + 28, hlY + 48);

  if (stats.nemesis) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 36px Inter, system-ui, sans-serif';
    ctx.fillText(stats.nemesis.displayName.slice(0, 14), nemX + 28, hlY + 106);
    ctx.fillStyle = '#fecaca';
    ctx.font = '700 22px Inter, system-ui, sans-serif';
    ctx.fillText(`${stats.nemesis.losses} derrotas para ele(a)`, nemX + 28, hlY + 148);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 18px ui-monospace, Menlo, monospace';
    ctx.fillText(
      `Placar: ${stats.nemesis.wins}V · ${stats.nemesis.draws}E · ${stats.nemesis.losses}D`,
      nemX + 28,
      hlY + 182
    );
  } else {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 24px Inter, system-ui, sans-serif';
    ctx.fillText('Invicto até agora! 👑', nemX + 28, hlY + 118);
  }

  // Top 3 Rivals mini-strip
  const topRivals = [...input.rivals]
    .sort((a, b) => b.wins + b.losses + b.draws - (a.wins + a.losses + a.draws))
    .slice(0, 3);

  const listY = 716;
  roundRect(ctx, 56, listY, W - 112, 232, 20);
  ctx.fillStyle = '#181e2a';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '800 18px Inter, system-ui, sans-serif';
  ctx.fillText('⚔️ PRINCIPAIS CONFRONTOS', 84, listY + 42);

  if (topRivals.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = '600 22px Inter, system-ui, sans-serif';
    ctx.fillText('Jogue partidas online para registrar seus rivais!', 84, listY + 128);
  } else {
    topRivals.forEach((r, idx) => {
      const ry = listY + 94 + idx * 52;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 24px Inter, system-ui, sans-serif';
      ctx.fillText(`${idx + 1}. ${r.displayName.slice(0, 20)}`, 84, ry);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '700 22px ui-monospace, Menlo, monospace';
      ctx.fillText(`${r.wins}V  ·  ${r.draws}E  ·  ${r.losses}D`, W - 84, ry);
    });
  }

  // Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748b';
  ctx.font = '600 19px Inter, system-ui, sans-serif';
  ctx.fillText('eleitochess.vercel.app · Card gerado localmente', W / 2, H - 34);

  return canvas.toDataURL('image/png');
}
