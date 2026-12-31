import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clearAllAnnotations,
  clearTemporaryAnnotations,
  computeRemainingMs,
  consumeNextPremove,
  createEmptyAnnotations,
  enqueuePremove,
  formatClockDisplay,
  formatTimeControlLabel,
  getModePreset,
  handleArrowDraw,
  handleMarkerClick,
  lockPendingArrow,
  MAX_PREMOVES,
  toggleArrowLockById,
  togglePlayerFlip,
  type AnnotationColor,
  type AnnotationsState,
  type BoardOrientation,
  type Color,
  type GameEndReason,
  type PieceSymbol,
  type PremoveItem,
} from '@eleitochess/shared';
import { ChessBoard } from '../board/ChessBoard.tsx';
import { useChessRoom } from '../hooks/useChessRoom.ts';
import {
  CAPIVARA_AID_COINS,
  getRivalRecord,
  getWalletBalance,
  normalizePlayerKey,
  recordMatchResult,
  setWalletBalance,
} from '../lib/localStats.ts';
import { isSfxMuted, playChessSfx, setSfxMuted } from '../lib/sound.ts';
import type { EleitoTheme } from '../lib/themes.ts';
import { EmoteBar } from './EmoteBar.tsx';
import { SpectatorPanel } from './SpectatorPanel.tsx';
import { TimeConfigModal } from './TimeConfigModal.tsx';

interface TableViewProps {
  roomId: string;
  playerName: string;
  theme: EleitoTheme;
  onGoHome: () => void;
  onOpenThemes: () => void;
  onOpenStats: () => void;
}

const END_REASON_PT: Record<GameEndReason, string> = {
  checkmate: 'Xeque-mate',
  timeout: 'Tempo esgotado',
  resign: 'Desistência',
  stalemate: 'Afogamento (empate)',
  threefold: 'Repetição tripla (empate)',
  insufficient: 'Material insuficiente',
  'fifty-move': 'Regra dos 50 lances',
  'draw-agreement': 'Empate por acordo',
};

const COLOR_OPTIONS: Array<{ id: AnnotationColor; label: string; hex: string }> = [
  { id: 'red', label: 'Vermelho', hex: '#ef4444' },
  { id: 'blue', label: 'Azul (Alt)', hex: '#3b82f6' },
  { id: 'green', label: 'Verde (Shift)', hex: '#22c55e' },
];

export const TableView: React.FC<TableViewProps> = ({
  roomId,
  playerName,
  theme,
  onGoHome,
  onOpenThemes,
  onOpenStats,
}) => {
  const room = useChessRoom(roomId, playerName);
  const { roomState, mySeat, clientId, clockOffsetMs } = room;

  // Board orientation: spectators default to 90° table-side view ('side')!
  const [orientation, setOrientation] = useState<BoardOrientation>('side');
  const prevSeatRef = useRef<Color | null>(null);

  useEffect(() => {
    if (mySeat !== prevSeatRef.current) {
      prevSeatRef.current = mySeat;
      if (mySeat === 'w') setOrientation('white');
      else if (mySeat === 'b') setOrientation('black');
      else setOrientation('side');
    }
  }, [mySeat]);

  // 100% local & private annotations and premove queue
  const [annotations, setAnnotations] = useState<AnnotationsState>(() => createEmptyAnnotations());
  const [annotationColor, setAnnotationColor] = useState<AnnotationColor>('red');
  const [premoveQueue, setPremoveQueue] = useState<PremoveItem[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [swapRematch, setSwapRematch] = useState(true);
  const [confirmResign, setConfirmResign] = useState(false);
  const [sfxMuted, setSfxMutedState] = useState(() => isSfxMuted());
  const [walletCoins, setWalletCoins] = useState(() => getWalletBalance());
  const [h2hTick, setH2hTick] = useState(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3200);
  }, []);

  // Smooth local clock interpolation (zero polling)
  const [displayClock, setDisplayClock] = useState<{ whiteMs: number; blackMs: number }>({
    whiteMs: 300_000,
    blackMs: 300_000,
  });

  useEffect(() => {
    if (!roomState) return;
    const syncClock = () => {
      const serverNowApprox = Date.now() + clockOffsetMs;
      setDisplayClock(computeRemainingMs(roomState.clock, roomState.turn, serverNowApprox));
    };
    syncClock();
    if (!roomState.clock.running || roomState.config.timeControl.unlimited) return;
    const id = window.setInterval(syncClock, 100);
    return () => window.clearInterval(id);
  }, [roomState, clockOffsetMs]);

  // Sound effects on moves / match lifecycle
  const prevPlyRef = useRef<number>(0);
  const prevStatusRef = useRef<string>('lobby');

  useEffect(() => {
    if (!roomState) return;

    if (roomState.status === 'playing' && prevStatusRef.current !== 'playing') {
      playChessSfx('start');
      setPremoveQueue([]);
      setConfirmResign(false);
    } else if (roomState.status === 'finished' && prevStatusRef.current === 'playing') {
      playChessSfx('end');
      setPremoveQueue([]);
      setConfirmResign(false);
    }
    prevStatusRef.current = roomState.status;

    const ply = roomState.moves.length;
    if (ply > prevPlyRef.current) {
      const last = roomState.moves[ply - 1];
      if (last.san.includes('+') || last.san.includes('#')) {
        playChessSfx('check');
      } else if (last.san.startsWith('O-O')) {
        playChessSfx('castle');
      } else if (last.captured) {
        playChessSfx('capture');
      } else {
        playChessSfx('move');
      }
      // Clear ONLY temporary annotations after a move, preserving locked ones!
      setAnnotations((prev) => clearTemporaryAnnotations(prev));
    }
    prevPlyRef.current = ply;
  }, [roomState]);

  // Auto-execute queued premoves when it becomes my turn
  useEffect(() => {
    if (!roomState || roomState.status !== 'playing' || !mySeat) return;
    if (roomState.turn !== mySeat || premoveQueue.length === 0) return;

    const res = consumeNextPremove(premoveQueue, roomState.fen, mySeat);
    if (res.cancelled) {
      setPremoveQueue([]);
      showToast('Pre-moves cancelados (lance ficou ilegal).');
      return;
    }
    if (res.nextMove) {
      setPremoveQueue(res.remainingQueue);
      room.sendMove(res.nextMove.from, res.nextMove.to, res.nextMove.promotion);
    }
  }, [roomState, mySeat, premoveQueue, room, showToast]);

  // Record H2H result locally & settle spectator bet wallet once per finishedAt
  const settledFinishRef = useRef<number | null>(null);
  const myActiveStakeRef = useRef<number>(0);

  useEffect(() => {
    if (!roomState || !clientId) return;
    const myBet = roomState.bets.find((b) => b.clientId === clientId);
    if (myBet) {
      myActiveStakeRef.current = myBet.amount;
    } else if (roomState.status !== 'finished') {
      myActiveStakeRef.current = 0;
    }
  }, [roomState, clientId]);

  useEffect(() => {
    if (!roomState?.result) return;
    const finishedAt = roomState.result.finishedAt;
    if (settledFinishRef.current === finishedAt) return;
    settledFinishRef.current = finishedAt;

    // 1. Update local H2H stats if I was one of the two seated players
    if (mySeat) {
      const oppSeat = mySeat === 'w' ? roomState.seats.b : roomState.seats.w;
      if (oppSeat) {
        const outcome =
          roomState.result.winner === 'draw'
            ? 'draw'
            : roomState.result.winner === mySeat
              ? 'win'
              : 'loss';
        recordMatchResult(oppSeat.name, outcome);
        setH2hTick((n) => n + 1);
      }
    }

    // 2. Credit spectator bet settlement to local wallet
    if (clientId) {
      const mine = roomState.lastSettlements.find((s) => s.clientId === clientId);
      if (mine) {
        const nextBal = setWalletBalance(getWalletBalance() + mine.payout);
        setWalletCoins(nextBal);
        myActiveStakeRef.current = 0;
        if (mine.net > 0) {
          showToast(`🎉 Bolão ganho! +${mine.net} moedas (recebeu ${mine.payout})!`);
        } else if (mine.net === 0) {
          showToast(`🤝 Empate! Suas ${mine.staked} moedas foram devolvidas.`);
        } else {
          showToast(`💀 Aposta perdida (-${mine.staked} moedas).`);
        }
      }
    }
  }, [roomState, mySeat, clientId, showToast]);

  // Share my local H2H score whenever both seats are filled
  useEffect(() => {
    if (!roomState || !mySeat) return;
    const oppSeat = mySeat === 'w' ? roomState.seats.b : roomState.seats.w;
    if (!oppSeat) return;
    const rec = getRivalRecord(oppSeat.name);
    room.shareH2h(oppSeat.name, rec.wins, rec.losses, rec.draws);
  }, [roomState?.seats.w?.name, roomState?.seats.b?.name, mySeat, h2hTick, room.shareH2h]);

  // Compute displayed H2H header badge
  const h2hBanner = useMemo(() => {
    if (!roomState?.seats.w || !roomState?.seats.b) return null;
    const wName = roomState.seats.w.name;
    const bName = roomState.seats.b.name;

    if (mySeat === 'w') {
      const rec = getRivalRecord(bName);
      return { white: wName, black: bName, wWins: rec.wins, bWins: rec.losses, draws: rec.draws };
    }
    if (mySeat === 'b') {
      const rec = getRivalRecord(wName);
      return { white: wName, black: bName, wWins: rec.losses, bWins: rec.wins, draws: rec.draws };
    }
    if (room.peerH2h) {
      const p = room.peerH2h;
      if (normalizePlayerKey(p.fromName) === normalizePlayerKey(wName)) {
        return { white: wName, black: bName, wWins: p.wins, bWins: p.losses, draws: p.draws };
      }
      if (normalizePlayerKey(p.fromName) === normalizePlayerKey(bName)) {
        return { white: wName, black: bName, wWins: p.losses, bWins: p.wins, draws: p.draws };
      }
    }
    return null;
  }, [roomState?.seats.w?.name, roomState?.seats.b?.name, mySeat, room.peerH2h, h2hTick]);

  // Board handlers
  const handlePlayMove = useCallback(
    (from: string, to: string, promotion?: Exclude<PieceSymbol, 'p' | 'k'>) => {
      room.sendMove(from, to, promotion);
    },
    [room]
  );

  const handleEnqueuePremove = useCallback(
    (item: PremoveItem) => {
      if (!roomState || !mySeat) return;
      const res = enqueuePremove(premoveQueue, roomState.fen, mySeat, item);
      if (!res.accepted) {
        if (res.reason) showToast(res.reason);
        return;
      }
      playChessSfx('premove');
      setPremoveQueue(res.queue);
    },
    [premoveQueue, roomState, mySeat, showToast]
  );

  const handleClearPremoves = useCallback(() => {
    setPremoveQueue([]);
    showToast('Pre-moves cancelados.');
  }, [showToast]);

  const handleRightSquareClick = useCallback(
    (square: string, color: AnnotationColor) => {
      setAnnotations((prev) => {
        const res = handleMarkerClick(prev, square, color, Date.now());
        if (res.lockedNow) {
          playChessSfx('lock');
          showToast(`🔒 Casa ${square.toUpperCase()} travada!`);
        }
        return res.state;
      });
    },
    [showToast]
  );

  const handleDrawArrow = useCallback(
    (from: string, to: string, color: AnnotationColor, lockImmediately: boolean) => {
      setAnnotations((prev) => {
        const res = handleArrowDraw(prev, from, to, color, Date.now(), lockImmediately);
        if (lockImmediately && res.createdArrowId) {
          playChessSfx('lock');
          showToast(`🔒 Seta ${from}→${to} travada!`);
        }
        return res.state;
      });
    },
    [showToast]
  );

  const handleLeftBoardClick = useCallback((): boolean => {
    let locked = false;
    setAnnotations((prev) => {
      const attempt = lockPendingArrow(prev);
      if (attempt.locked) {
        locked = true;
        playChessSfx('lock');
        showToast('🔒 Seta travada! Fica fixa entre os lances.');
        return attempt.state;
      }
      return clearTemporaryAnnotations(prev);
    });
    return locked;
  }, [showToast]);

  const handleToggleArrowLock = useCallback((arrowId: string) => {
    playChessSfx('lock');
    setAnnotations((prev) => toggleArrowLockById(prev, arrowId));
  }, []);

  const handlePlaceBet = (side: Color, amount: number) => {
    const prevStake = myActiveStakeRef.current;
    const diff = amount - prevStake;
    if (diff > walletCoins) {
      showToast('Moedas insuficientes!');
      return;
    }
    const nextBal = setWalletBalance(walletCoins - diff);
    setWalletCoins(nextBal);
    myActiveStakeRef.current = amount;
    room.placeBet(side, amount);
  };

  const handleClaimCapivaraAid = () => {
    const nextBal = setWalletBalance(walletCoins + CAPIVARA_AID_COINS);
    setWalletCoins(nextBal);
    showToast(`🦫 Auxílio Capivara recebido: +${CAPIVARA_AID_COINS} moedas!`);
  };

  const handleCopyInvite = async () => {
    const url = `${window.location.origin}/m/${roomId}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast('📋 Link da mesa copiado!');
    } catch {
      showToast(`Link: ${url}`);
    }
  };

  const toggleSfx = () => {
    const next = !sfxMuted;
    setSfxMutedState(next);
    setSfxMuted(next);
  };

  const lastMove =
    roomState && roomState.moves.length > 0
      ? roomState.moves[roomState.moves.length - 1]
      : null;

  const movePairs = useMemo(() => {
    if (!roomState) return [];
    const pairs: Array<{ num: number; w?: string; b?: string }> = [];
    for (let i = 0; i < roomState.moves.length; i += 2) {
      pairs.push({
        num: Math.floor(i / 2) + 1,
        w: roomState.moves[i]?.san,
        b: roomState.moves[i + 1]?.san,
      });
    }
    return pairs;
  }, [roomState]);

  const renderPlayerCard = (color: Color, compact = false) => {
    if (!roomState) return null;
    const seat = roomState.seats[color];
    const isTurn = roomState.status === 'playing' && roomState.turn === color;
    const ms = color === 'w' ? displayClock.whiteMs : displayClock.blackMs;
    const isLowTime = !roomState.config.timeControl.unlimited && ms < 10_000 && roomState.status === 'playing';
    const isMine = mySeat === color;

    return (
      <div className={`player-bar ${isTurn ? 'is-active-turn' : ''} ${compact ? 'is-side-card' : ''}`}>
        <div className="player-bar-left">
          <span className={`color-badge ${color === 'w' ? 'badge-white' : 'badge-black'}`}>
            {color === 'w' ? '⬜' : '⬛'}
          </span>
          {seat ? (
            <div className="player-meta">
              <div className="player-name-row">
                <strong>
                  {seat.name} {isMine ? '(Você)' : ''}
                </strong>
                {!seat.connected && <span className="tag-offline">reconectando...</span>}
              </div>
              <small className="muted-text">
                {roomState.status === 'lobby'
                  ? seat.ready
                    ? '✅ Pronto para jogar'
                    : '⏳ Aguardando clicar em Pronto'
                  : color === 'w'
                    ? 'Brancas'
                    : 'Pretas'}
              </small>
            </div>
          ) : (
            <div className="player-meta">
              <strong className="muted-text">
                Cadeira {color === 'w' ? 'Brancas' : 'Pretas'} livre
              </strong>
              {roomState.status !== 'playing' && (
                <button
                  type="button"
                  className="btn btn-primary btn-xs mt-xs"
                  onClick={() => room.sit(color)}
                >
                  Sentar nas {color === 'w' ? 'Brancas' : 'Pretas'}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="player-bar-right">
          {isMine && roomState.status !== 'playing' && (
            <button type="button" className="btn btn-ghost btn-xs" onClick={room.stand}>
              Levantar
            </button>
          )}
          <div className={`clock-box ${isTurn ? 'ticking' : ''} ${isLowTime ? 'low-time' : ''}`}>
            {roomState.config.timeControl.unlimited ? '∞' : formatClockDisplay(ms)}
          </div>
        </div>
      </div>
    );
  };

  if (!roomState) {
    return (
      <div className="loading-screen">
        <div className="panel-card stack-sm text-center">
          <span className="brand-icon">♞</span>
          <h2>Conectando à mesa #{roomId}...</h2>
          <p className="muted-text">
            {room.reconnecting ? 'Tentando reconectar ao servidor...' : 'Preparando o tabuleiro...'}
          </p>
          <button type="button" className="btn btn-ghost" onClick={onGoHome}>
            Voltar ao início
          </button>
        </div>
      </div>
    );
  }

  const topColor: Color = orientation === 'black' ? 'w' : 'b';
  const bottomColor: Color = orientation === 'black' ? 'b' : 'w';
  const modeLabel =
    roomState.config.modeId === 'custom'
      ? 'FEN Customizada'
      : getModePreset(roomState.config.modeId).name;
  const mySeatObj = mySeat ? roomState.seats[mySeat] : null;
  const canEditConfig =
    roomState.status !== 'playing' &&
    (mySeat !== null || (!roomState.seats.w && !roomState.seats.b));

  return (
    <div className="table-shell">
      {/* Top Bar */}
      <header className="topbar">
        <div className="row-wrap gap-sm align-center">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onGoHome}>
            ← Início
          </button>
          <div className="room-title-block">
            <strong>{roomState.roomName}</strong>
            <small className="muted-text">
              #{roomState.roomId} · {formatTimeControlLabel(roomState.config.timeControl)} · {modeLabel}
            </small>
          </div>
          {!room.connected && <span className="tag-offline">Reconectando...</span>}
        </div>

        {h2hBanner && (
          <div className="h2h-header-banner" title="Placar Head-to-Head local">
            <span>{h2hBanner.white}</span>
            <strong>
              {h2hBanner.wWins} × {h2hBanner.bWins}
            </strong>
            <span>{h2hBanner.black}</span>
            {h2hBanner.draws > 0 && <small>({h2hBanner.draws}E)</small>}
          </div>
        )}

        <div className="topbar-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyInvite}>
            📋 Convidar
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={toggleSfx}>
            {sfxMuted ? '🔇' : '🔊'}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenThemes}>
            🎨
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenStats}>
            🏆
          </button>
        </div>
      </header>

      {/* Toasts & Errors */}
      {(room.lastError || toast) && (
        <div className="toast-stack">
          {room.lastError && <div className="toast toast-error">⚠️ {room.lastError}</div>}
          {toast && <div className="toast toast-info">{toast}</div>}
        </div>
      )}

      {/* Main Arena Grid */}
      <main className="arena-layout">
        {/* Left/Center: Board + Player Bars + Floating Emotes */}
        <section className="board-column">
          {/* Floating Clash Royale Emotes */}
          <div className="floating-emotes-anchor" aria-live="polite">
            {room.floatingEmotes.map((em) => (
              <div key={em.id} className="emote-bubble">
                <span className="emote-bubble-emoji">{em.emoji}</span>
                <div>
                  <small className="emote-bubble-author">
                    {em.fromName}
                    {em.fromRole === 'w' ? ' (⬜)' : em.fromRole === 'b' ? ' (⬛)' : ' (👀)'}
                  </small>
                  {em.text && <div className="emote-bubble-text">{em.text}</div>}
                </div>
              </div>
            ))}
          </div>

          {orientation === 'side' ? (
            <div className="side-view-bars">
              {renderPlayerCard('w', true)}
              <span className="side-vs-pill">VS</span>
              {renderPlayerCard('b', true)}
            </div>
          ) : (
            renderPlayerCard(topColor)
          )}

          <div className="board-frame">
            <ChessBoard
              fen={roomState.fen}
              turn={roomState.turn}
              orientation={orientation}
              mySeat={mySeat}
              isPlaying={roomState.status === 'playing'}
              lastMove={lastMove}
              pieceStyle={theme.pieceStyle}
              annotations={annotations}
              selectedAnnotationColor={annotationColor}
              premoveQueue={premoveQueue}
              onPlayMove={handlePlayMove}
              onEnqueuePremove={handleEnqueuePremove}
              onClearPremoves={handleClearPremoves}
              onRightSquareClick={handleRightSquareClick}
              onDrawArrow={handleDrawArrow}
              onLeftBoardClick={handleLeftBoardClick}
              onToggleArrowLock={handleToggleArrowLock}
            />
          </div>

          {orientation !== 'side' && renderPlayerCard(bottomColor)}

          {/* Board Controls Toolbar */}
          <div className="board-toolbar panel-card">
            {/* Orientation / Flip */}
            <div className="row-wrap gap-xs align-center">
              {mySeat ? (
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  onClick={() => setOrientation((o) => togglePlayerFlip(o))}
                  title="Girar tabuleiro 180° localmente (suas setas permanecem só para você)"
                >
                  🔄 Girar 180°
                </button>
              ) : (
                <div className="segmented">
                  <button
                    type="button"
                    className={orientation === 'side' ? 'active' : ''}
                    onClick={() => setOrientation('side')}
                  >
                    Lateral 90°
                  </button>
                  <button
                    type="button"
                    className={orientation === 'white' ? 'active' : ''}
                    onClick={() => setOrientation('white')}
                  >
                    Brancas
                  </button>
                  <button
                    type="button"
                    className={orientation === 'black' ? 'active' : ''}
                    onClick={() => setOrientation('black')}
                  >
                    Pretas
                  </button>
                </div>
              )}
            </div>

            {/* 3 Annotation Colors + Clear Controls */}
            <div className="row-wrap gap-xs align-center">
              <div className="color-dots" title="Cor das marcações e setas (botão direito)">
                {COLOR_OPTIONS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`color-dot-btn ${annotationColor === c.id ? 'active' : ''}`}
                    style={{ background: c.hex }}
                    title={c.label}
                    onClick={() => setAnnotationColor(c.id)}
                  />
                ))}
              </div>

              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => setAnnotations((prev) => clearTemporaryAnnotations(prev))}
                title="Limpar marcações/setas temporárias (mantém travadas)"
              >
                Limpar temp.
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => setAnnotations(clearAllAnnotations())}
                title="Limpar todas as marcações e setas (inclusive travadas)"
              >
                Limpar tudo
              </button>
            </div>

            {/* Premove Counter & Cancel */}
            {premoveQueue.length > 0 && (
              <div className="row-wrap gap-xs align-center">
                <span className="premove-pill">
                  ⚡ Pre-moves: {premoveQueue.length}/{MAX_PREMOVES}
                </span>
                <button
                  type="button"
                  className="btn btn-danger-ghost btn-xs"
                  onClick={handleClearPremoves}
                >
                  Cancelar fila
                </button>
              </div>
            )}
          </div>

          <p className="board-tip muted-text">
            💡 <strong>Dica:</strong> Botão direito marca/desenha setas (<code>Alt</code>=Azul,{' '}
            <code>Shift</code>=Verde). <strong>3× direito (2s)</strong> trava casa ·{' '}
            <strong>esquerdo logo após seta</strong> (ou clique no número) trava a seta!
          </p>
        </section>

        {/* Right Sidebar */}
        <aside className="sidebar-column stack-md">
          {/* Match Status / Lobby / Controls Card */}
          <div className="panel-card stack-sm">
            {roomState.status === 'lobby' && (
              <>
                <div className="panel-header">
                  <h3>🪑 Lobby da Mesa</h3>
                  {canEditConfig && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      onClick={() => setShowConfigModal(true)}
                    >
                      ⚙️ Tempo & Modo
                    </button>
                  )}
                </div>

                <p className="muted-text text-sm">
                  {!roomState.seats.w || !roomState.seats.b
                    ? 'Aguardando os 2 jogadores sentarem nas cadeiras (Brancas e Pretas).'
                    : 'Ambos sentados! A partida só começa quando os dois clicarem em Pronto.'}
                </p>

                {mySeat && mySeatObj && (
                  <button
                    type="button"
                    className={`btn btn-lg ${mySeatObj.ready ? 'btn-secondary' : 'btn-primary'}`}
                    onClick={() => room.setReady(!mySeatObj.ready)}
                  >
                    {mySeatObj.ready ? '✅ Estou Pronto! (clique p/ cancelar)' : '🚀 Estou Pronto!'}
                  </button>
                )}

                {!mySeat && (
                  <div className="row-wrap gap-xs">
                    {!roomState.seats.w && (
                      <button
                        type="button"
                        className="btn btn-primary flex-1"
                        onClick={() => room.sit('w')}
                      >
                        ⬜ Sentar Brancas
                      </button>
                    )}
                    {!roomState.seats.b && (
                      <button
                        type="button"
                        className="btn btn-secondary flex-1"
                        onClick={() => room.sit('b')}
                      >
                        ⬛ Sentar Pretas
                      </button>
                    )}
                  </div>
                )}
              </>
            )}

            {roomState.status === 'playing' && (
              <>
                <div className="panel-header">
                  <h3>
                    {roomState.turn === 'w' ? '⬜ Vez das Brancas' : '⬛ Vez das Pretas'}
                  </h3>
                  <span className="badge-subtle">Lance {Math.floor(roomState.moves.length / 2) + 1}</span>
                </div>

                {mySeat && (
                  <div className="row-wrap gap-xs">
                    <button
                      type="button"
                      className={`btn flex-1 btn-sm ${
                        roomState.drawOfferBy && roomState.drawOfferBy !== mySeat
                          ? 'btn-primary'
                          : 'btn-secondary'
                      }`}
                      onClick={room.offerDraw}
                    >
                      {roomState.drawOfferBy === mySeat
                        ? '🤝 Empate proposto...'
                        : roomState.drawOfferBy
                          ? '🤝 Aceitar empate!'
                          : '🤝 Propor empate'}
                    </button>

                    <button
                      type="button"
                      className="btn btn-danger-ghost btn-sm"
                      onClick={() => {
                        if (!confirmResign) {
                          setConfirmResign(true);
                          window.setTimeout(() => setConfirmResign(false), 4000);
                        } else {
                          room.resign();
                          setConfirmResign(false);
                        }
                      }}
                    >
                      {confirmResign ? '⚠️ Confirmar?' : '🏳️ Desistir'}
                    </button>
                  </div>
                )}
              </>
            )}

            {roomState.status === 'finished' && roomState.result && (
              <div className="finish-banner stack-sm">
                <div className="finish-headline">
                  <span className="finish-trophy">
                    {roomState.result.winner === 'draw' ? '🤝' : '👑'}
                  </span>
                  <div>
                    <strong>
                      {roomState.result.winner === 'draw'
                        ? 'Empate!'
                        : roomState.result.winner === 'w'
                          ? `${roomState.seats.w?.name ?? 'Brancas'} venceu!`
                          : `${roomState.seats.b?.name ?? 'Pretas'} venceu!`}
                    </strong>
                    <div className="muted-text text-sm">
                      {END_REASON_PT[roomState.result.reason]}
                    </div>
                  </div>
                </div>

                {mySeat && (
                  <div className="stack-xs">
                    <label className="checkbox-row">
                      <input
                        type="checkbox"
                        checked={swapRematch}
                        onChange={(e) => setSwapRematch(e.target.checked)}
                      />
                      <span>Inverter cores na revanche</span>
                    </label>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => room.requestRematch(swapRematch)}
                    >
                      {roomState.rematchVotes[mySeat]
                        ? '⏳ Aguardando oponente aceitar revanche...'
                        : `🔁 Pedir Revanche (${
                            (roomState.rematchVotes.w ? 1 : 0) + (roomState.rematchVotes.b ? 1 : 0)
                          }/2)`}
                    </button>
                  </div>
                )}

                {canEditConfig && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setShowConfigModal(true)}
                  >
                    ⚙️ Mudar tempo / modo para próxima
                  </button>
                )}
              </div>
            )}

            {/* Move List */}
            {movePairs.length > 0 && (
              <div className="moves-list">
                {movePairs.map((pair) => (
                  <div key={pair.num} className="move-row">
                    <span className="move-num">{pair.num}.</span>
                    <span className="move-san">{pair.w ?? ''}</span>
                    <span className="move-san">{pair.b ?? ''}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Clash Royale Meme Bar */}
          <EmoteBar onSendEmote={room.sendEmote} />

          {/* Spectator Cheer & Betting Panel */}
          <SpectatorPanel
            roomState={roomState}
            clientId={clientId}
            mySeat={mySeat}
            walletCoins={walletCoins}
            onClaimCapivaraAid={handleClaimCapivaraAid}
            onPlaceBet={handlePlaceBet}
            onCheer={room.cheer}
          />
        </aside>
      </main>

      {showConfigModal && (
        <TimeConfigModal
          config={roomState.config}
          onApply={(patch) => room.updateConfig(patch)}
          onClose={() => setShowConfigModal(false)}
        />
      )}
    </div>
  );
};
