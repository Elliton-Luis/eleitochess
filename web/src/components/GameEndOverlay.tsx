import React from 'react';
import type { Color, GameEndReason } from '@eleitochess/shared';

interface GameEndOverlayProps {
  winner: Color | 'draw';
  reason: GameEndReason;
  whiteName: string;
  blackName: string;
  onDismiss: () => void;
  onAnalyze?: () => void;
}

const REASON_HEADLINE: Record<GameEndReason, { title: string; icon: string; sub: string }> = {
  checkmate: {
    title: 'XEQUE-MATE!',
    icon: '👑',
    sub: 'O Rei foi derrubado — não há escapatória!',
  },
  'king-of-the-hill': {
    title: 'REI DA COLINA!',
    icon: '⛰️',
    sub: 'O Rei conquistou o centro do tabuleiro!',
  },
  timeout: {
    title: 'TEMPO ESGOTADO!',
    icon: '⏱️',
    sub: 'O relógio chegou a zero.',
  },
  resign: {
    title: 'DESISTÊNCIA',
    icon: '🏳️',
    sub: 'Partida encerrada por abandono.',
  },
  stalemate: {
    title: 'EMPATE · AFOGAMENTO',
    icon: '🤝',
    sub: 'Sem lances legais disponíveis e fora de xeque.',
  },
  threefold: {
    title: 'EMPATE · REPETIÇÃO 3×',
    icon: '🔁',
    sub: 'Mesma posição repetida três vezes.',
  },
  insufficient: {
    title: 'EMPATE · MATERIAL INSUF.',
    icon: '🤝',
    sub: 'Peças insuficientes para dar xeque-mate.',
  },
  'fifty-move': {
    title: 'EMPATE · 50 LANCES',
    icon: '🤝',
    sub: '50 lances sem captura ou movimento de peão.',
  },
  'draw-agreement': {
    title: 'EMPATE POR ACORDO',
    icon: '🤝',
    sub: 'Ambos os jogadores concordaram em empatar.',
  },
};

export const GameEndOverlay: React.FC<GameEndOverlayProps> = ({
  winner,
  reason,
  whiteName,
  blackName,
  onDismiss,
  onAnalyze,
}) => {
  const info = REASON_HEADLINE[reason];
  const isMate = reason === 'checkmate';
  const winnerLine =
    winner === 'draw'
      ? `${whiteName} × ${blackName}`
      : winner === 'w'
        ? `⬜ ${whiteName} venceu!`
        : `⬛ ${blackName} venceu!`;

  return (
    <div
      className={`game-end-overlay ${isMate ? 'is-checkmate-overlay' : ''}`}
      role="status"
      aria-live="assertive"
    >
      <div className={`game-end-card ${isMate ? 'is-checkmate-card' : ''}`}>
        <div className="game-end-icon">{info.icon}</div>
        <h2 className="game-end-title">{info.title}</h2>
        <div className="game-end-winner">{winnerLine}</div>
        <p className="game-end-sub">{info.sub}</p>

        <div className="row-wrap gap-xs" style={{ justifyContent: 'center', marginTop: 6 }}>
          {onAnalyze && (
            <button type="button" className="btn btn-primary btn-sm" onClick={onAnalyze}>
              🎓 Análise Completa
            </button>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={onDismiss}>
            👁️ Ver tabuleiro
          </button>
        </div>
      </div>
    </div>
  );
};
