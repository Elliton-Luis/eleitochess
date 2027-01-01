import React, { useMemo, useState } from 'react';
import {
  MAX_BET_OPEN_PLY,
  MAX_SPECTATORS,
  MIN_BET_AMOUNT,
  type Color,
  type PublicRoomState,
} from '@eleitochess/shared';
import { CAPIVARA_AID_COINS } from '../lib/localStats.ts';

interface SpectatorPanelProps {
  roomState: PublicRoomState;
  clientId: string | null;
  mySeat: Color | null;
  walletCoins: number;
  onClaimCapivaraAid: () => void;
  onPlaceBet: (side: Color, amount: number) => void;
  onCheer: (side: Color | null) => void;
}

const QUICK_AMOUNTS = [50, 100, 250, 500];

export const SpectatorPanel: React.FC<SpectatorPanelProps> = ({
  roomState,
  clientId,
  mySeat,
  walletCoins,
  onClaimCapivaraAid,
  onPlaceBet,
  onCheer,
}) => {
  const [betSide, setBetSide] = useState<Color>('w');
  const [betAmount, setBetAmount] = useState<number>(100);

  const myBet = useMemo(
    () => roomState.bets.find((b) => b.clientId === clientId) ?? null,
    [roomState.bets, clientId]
  );

  const mySpectator = useMemo(
    () => roomState.spectators.find((s) => s.clientId === clientId) ?? null,
    [roomState.spectators, clientId]
  );

  const cheerStats = useMemo(() => {
    let whiteScore = 0;
    let blackScore = 0;
    let whitePool = 0;
    let blackPool = 0;

    for (const s of roomState.spectators) {
      if (s.cheeringFor === 'w') whiteScore += 1;
      if (s.cheeringFor === 'b') blackScore += 1;
    }
    for (const b of roomState.bets) {
      if (b.side === 'w') {
        whitePool += b.amount;
        whiteScore += b.amount / 100;
      } else {
        blackPool += b.amount;
        blackScore += b.amount / 100;
      }
    }

    const total = whiteScore + blackScore;
    const whitePct = total > 0 ? Math.round((whiteScore / total) * 100) : 50;
    return {
      whitePct,
      blackPct: 100 - whitePct,
      whitePool,
      blackPool,
      hasActivity: total > 0,
    };
  }, [roomState.spectators, roomState.bets]);

  const betsOpen =
    roomState.status !== 'finished' &&
    (roomState.status === 'lobby' || roomState.moves.length < MAX_BET_OPEN_PLY);

  const availableCoins = walletCoins + (myBet?.amount ?? 0);

  const handleSubmitBet = (e: React.FormEvent) => {
    e.preventDefault();
    const safeAmount = Math.min(availableCoins, Math.max(MIN_BET_AMOUNT, Math.round(betAmount)));
    if (safeAmount < MIN_BET_AMOUNT || safeAmount > availableCoins) return;
    onPlaceBet(betSide, safeAmount);
  };

  const whiteName = roomState.seats.w?.name ?? 'Brancas';
  const blackName = roomState.seats.b?.name ?? 'Pretas';

  return (
    <div className="panel-card stack-sm">
      <div className="panel-header">
        <h3>📣 Arquibancada & Torcida ({roomState.spectators.length}/{MAX_SPECTATORS})</h3>
        {!mySeat && <span className="coin-badge">🪙 {walletCoins}</span>}
      </div>

      {/* Live Cheer Progress Bar */}
      <div className="cheer-bar-block">
        <div className="cheer-labels">
          <span>
            ⬜ {whiteName}: <strong>{cheerStats.whitePct}%</strong>
          </span>
          <span>
            ⬛ {blackName}: <strong>{cheerStats.blackPct}%</strong>
          </span>
        </div>
        <div className="cheer-track">
          <div className="cheer-fill-white" style={{ width: `${cheerStats.whitePct}%` }} />
          <div className="cheer-fill-black" style={{ width: `${cheerStats.blackPct}%` }} />
        </div>
        {(cheerStats.whitePool > 0 || cheerStats.blackPool > 0) && (
          <div className="cheer-pools muted-text">
            <span>Pote Brancas: 🪙 {cheerStats.whitePool}</span>
            <span>Pote Pretas: 🪙 {cheerStats.blackPool}</span>
          </div>
        )}
      </div>

      {/* Spectator-only cheer & betting controls */}
      {!mySeat && (
        <div className="stack-sm">
          <div className="row-wrap gap-xs">
            <button
              type="button"
              className={`chip-btn flex-1 ${mySpectator?.cheeringFor === 'w' ? 'active' : ''}`}
              onClick={() => onCheer(mySpectator?.cheeringFor === 'w' ? null : 'w')}
            >
              📣 Torcer Brancas
            </button>
            <button
              type="button"
              className={`chip-btn flex-1 ${mySpectator?.cheeringFor === 'b' ? 'active' : ''}`}
              onClick={() => onCheer(mySpectator?.cheeringFor === 'b' ? null : 'b')}
            >
              📣 Torcer Pretas
            </button>
          </div>

          {walletCoins === 0 && !myBet && (
            <button type="button" className="btn btn-accent-outline" onClick={onClaimCapivaraAid}>
              🦫 Auxílio Capivara (+{CAPIVARA_AID_COINS} moedas)
            </button>
          )}

          {betsOpen ? (
            <form onSubmit={handleSubmitBet} className="bet-box stack-xs">
              <div className="bet-header-row">
                <strong>🎰 Bolão da Arquibancada</strong>
                <small className="muted-text">
                  {roomState.status === 'lobby'
                    ? 'Aberto no lobby'
                    : `Fecha no lance 2 (${roomState.moves.length}/${MAX_BET_OPEN_PLY})`}
                </small>
              </div>

              <div className="row-wrap gap-xs">
                <button
                  type="button"
                  className={`chip-btn flex-1 ${betSide === 'w' ? 'active' : ''}`}
                  onClick={() => setBetSide('w')}
                >
                  ⬜ {whiteName}
                </button>
                <button
                  type="button"
                  className={`chip-btn flex-1 ${betSide === 'b' ? 'active' : ''}`}
                  onClick={() => setBetSide('b')}
                >
                  ⬛ {blackName}
                </button>
              </div>

              <div className="row-wrap gap-xs">
                {QUICK_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    className={`chip-btn chip-xs ${betAmount === amt ? 'active' : ''}`}
                    disabled={availableCoins < amt}
                    onClick={() => setBetAmount(amt)}
                  >
                    {amt}
                  </button>
                ))}
                <input
                  type="number"
                  className="text-input bet-num-input"
                  min={MIN_BET_AMOUNT}
                  max={Math.max(MIN_BET_AMOUNT, availableCoins)}
                  value={betAmount}
                  onChange={(e) => setBetAmount(Number(e.target.value) || 0)}
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={availableCoins < MIN_BET_AMOUNT}
              >
                {myBet
                  ? `Atualizar aposta (atual: 🪙 ${myBet.amount} em ${myBet.side === 'w' ? 'Brancas' : 'Pretas'})`
                  : `Apostar 🪙 ${Math.min(availableCoins, Math.max(MIN_BET_AMOUNT, betAmount))}`}
              </button>
            </form>
          ) : (
            <p className="muted-text text-sm">
              {myBet
                ? `🔒 Sua aposta: 🪙 ${myBet.amount} nas ${myBet.side === 'w' ? 'Brancas' : 'Pretas'}.`
                : '🔒 Apostas encerradas para esta partida.'}
            </p>
          )}
        </div>
      )}

      {/* Spectator Names */}
      {roomState.spectators.length > 0 && (
        <div className="spectator-chips">
          {roomState.spectators.map((s) => (
            <span key={s.clientId} className="spectator-pill">
              {s.cheeringFor === 'w' ? '⬜ ' : s.cheeringFor === 'b' ? '⬛ ' : '👀 '}
              {s.name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
