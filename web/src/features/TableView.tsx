import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clearAllAnnotations,
  clearTemporaryAnnotations,
  computeMaterialBalance,
  computeRemainingMs,
  consumeNextPremove,
  createEmptyAnnotations,
  enqueuePremove,
  formatClockDisplay,
  formatRoomCodeDisplay,
  formatTimeControlLabel,
  getKingSquareInCheck,
  getModePreset,
  getTurnFromFen,
  handleArrowDraw,
  handleMarkerClick,
  lockPendingArrow,
  MAX_PREMOVES,
  MAX_ROOM_CAPACITY,
  MAX_SPECTATORS,
  toggleArrowLockById,
  togglePlayerFlip,
  truncateArrowsFromId,
  truncateArrowsFromIndex,
  truncatePremovesFrom,
  undoLastAnnotation,
  undoLastPremove,
  type AnnotationColor,
  type AnnotationsState,
  type BoardArrow,
  type BoardOrientation,
  type Color,
  type GameEndReason,
  type PieceSymbol,
  type PremoveItem,
} from '@eleitochess/shared';
import { ChessBoard } from '../board/ChessBoard.tsx';
import { ChessPieceSvg } from '../board/pieces.tsx';
import { AnnotationControlBar } from '../components/AnnotationControlBar.tsx';
import { BiIcon } from '../components/BiIcon.tsx';
import { EleitoLogo } from '../components/Logo.tsx';
import { GameEndOverlay } from '../components/GameEndOverlay.tsx';
import { SandboxBanner } from '../components/SandboxBanner.tsx';
import { ShareCardModal } from '../components/ShareCardModal.tsx';
import { useChessRoom } from '../hooks/useChessRoom.ts';
import { useSandboxMoves } from '../hooks/useSandboxMoves.ts';
import {
  loadDevicePrefs,
  saveDevicePrefs,
  subscribeDevicePrefs,
  useMobileBoardScrollLock,
  useScreenWakeLock,
  type DevicePrefs,
} from '../lib/deviceUX.ts';
import {
  CAPIVARA_AID_COINS,
  getRivalRecord,
  getWalletBalance,
  normalizePlayerKey,
  recordMatchResult,
  setWalletBalance,
} from '../lib/localStats.ts';
import { saveMatchToHistory } from '../lib/matchHistory.ts';
import { generateMatchCardDataUrl } from '../lib/shareCards.ts';
import { isSfxMuted, playChessSfx, setSfxMuted } from '../lib/sound.ts';
import {
  evalToWhitePercent,
  formatEvalScore,
  StockfishAnalyzer,
  type StockfishEvaluation,
} from '../lib/stockfish.ts';
import type { EleitoTheme } from '../lib/themes.ts';
import { EmoteBar } from './EmoteBar.tsx';
import { InviteModal } from './InviteModal.tsx';
import { MatchReviewPanel } from './MatchReviewPanel.tsx';
import { SpectatorPanel } from './SpectatorPanel.tsx';
import { StockfishPanel } from './StockfishPanel.tsx';
import { TimeConfigModal } from './TimeConfigModal.tsx';

interface TableViewProps {
  roomId: string;
  playerName: string;
  theme: EleitoTheme;
  autoOpenInvite?: boolean;
  onConsumeAutoInvite?: () => void;
  onGoHome: () => void;
  onOpenThemes: () => void;
  onOpenStats: () => void;
  onOpenHistory: (matchId?: string) => void;
  onOpenHelp: () => void;
}

type LayerTab = 'match' | 'emotes' | 'crowd' | 'tools';

const END_REASON_PT: Record<GameEndReason, string> = {
  checkmate: 'Xeque-mate',
  'king-of-the-hill': 'Rei da Colina (centro conquistado!)',
  timeout: 'Tempo esgotado',
  resign: 'Desistência',
  stalemate: 'Afogamento (empate)',
  threefold: 'Repetição tripla (empate)',
  insufficient: 'Material insuficiente (empate)',
  'fifty-move': 'Regra dos 50 lances (empate)',
  'draw-agreement': 'Empate por acordo',
};

const COLOR_OPTIONS: Array<{ id: AnnotationColor; label: string; varName: string }> = [
  { id: 'red', label: 'Vermelho', varName: 'var(--arrow-red, #ef4444)' },
  { id: 'blue', label: 'Azul (Alt)', varName: 'var(--arrow-blue, #3b82f6)' },
  { id: 'green', label: 'Verde (Shift)', varName: 'var(--arrow-green, #22c55e)' },
];

export const TableView: React.FC<TableViewProps> = ({
  roomId,
  playerName,
  theme,
  autoOpenInvite = false,
  onConsumeAutoInvite,
  onGoHome,
  onOpenThemes,
  onOpenStats,
  onOpenHistory,
  onOpenHelp,
}) => {
  const room = useChessRoom(roomId, playerName);
  const { roomState, mySeat, clientId, clockOffsetMs } = room;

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

  const [desktopTab, setDesktopTab] = useState<LayerTab>('match');
  const [mobileSheet, setMobileSheet] = useState<LayerTab | null>(null);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState<boolean>(() => Boolean(autoOpenInvite));

  useEffect(() => {
    if (autoOpenInvite) {
      setShowInviteModal(true);
      onConsumeAutoInvite?.();
    }
  }, [autoOpenInvite, onConsumeAutoInvite]);

  const [annotations, setAnnotations] = useState<AnnotationsState>(() => createEmptyAnnotations());
  const [annotationColor, setAnnotationColor] = useState<AnnotationColor>('red');
  const [drawMode, setDrawMode] = useState(false);
  const [drawLockAll, setDrawLockAll] = useState(false);
  const [sfEnabled, setSfEnabled] = useState(false);
  const [sfEval, setSfEval] = useState<StockfishEvaluation | null>(null);
  const [sfArrows, setSfArrows] = useState<BoardArrow[]>([]);
  const [reviewArrows, setReviewArrows] = useState<BoardArrow[]>([]);
  // Mutual 2/2 Live Assisted Training (Eval Bar + Red Worst Move arrow ONLY when BOTH approve!)
  const [assistEval, setAssistEval] = useState<StockfishEvaluation | null>(null);
  const assistSfRef = useRef<StockfishAnalyzer | null>(null);
  const [premoveQueue, setPremoveQueue] = useState<PremoveItem[]>([]);
  const [reviewPly, setReviewPly] = useState<number | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [hideMoves, setHideMoves] = useState(false);
  const [swapRematch, setSwapRematch] = useState(true);
  const [confirmResign, setConfirmResign] = useState(false);
  const [confirmGiveTime, setConfirmGiveTime] = useState(false);
  const [showEndOverlay, setShowEndOverlay] = useState(false);
  const [matchCardUrl, setMatchCardUrl] = useState<string | null>(null);
  const reviewAnchorRef = useRef<HTMLDivElement | null>(null);
  const [devicePrefs, setDevicePrefs] = useState<DevicePrefs>(() => loadDevicePrefs());
  const [sfxMuted, setSfxMutedState] = useState(() => isSfxMuted());
  const [walletCoins, setWalletCoins] = useState(() => getWalletBalance());
  const [h2hTick, setH2hTick] = useState(0);
  const [mobileLockPaused, setMobileLockPaused] = useState(false);
  const boardStageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => subscribeDevicePrefs(setDevicePrefs), []);
  useScreenWakeLock(roomState?.status === 'playing');
  useMobileBoardScrollLock(
    Boolean(
      roomState?.status === 'playing' &&
        mySeat &&
        devicePrefs.boardScrollLock &&
        !mobileLockPaused &&
        !showConfigModal &&
        !showMoreMenu
    ),
    boardStageRef
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3000);
  }, []);

  // Keyboard shortcuts are attached below after sandbox state is initialized.

  const [displayClock, setDisplayClock] = useState<{ whiteMs: number; blackMs: number }>({
    whiteMs: 600_000,
    blackMs: 600_000,
  });

  // Urgent 10-second low-time sound alert on my turn (plays once entering <10s and at 5s/3s)
  const lastAlertSecRef = useRef<number | null>(null);

  useEffect(() => {
    if (!roomState) return;
    const syncClock = () => {
      const serverNowApprox = Date.now() + clockOffsetMs;
      const rem = computeRemainingMs(roomState.clock, roomState.turn, serverNowApprox);
      setDisplayClock(rem);

      if (
        roomState.status === 'playing' &&
        !roomState.config.timeControl.unlimited &&
        roomState.clock.running
      ) {
        const activeMs = roomState.turn === 'w' ? rem.whiteMs : rem.blackMs;
        if (activeMs > 0 && activeMs < 10_000) {
          const sec = Math.ceil(activeMs / 1000);
          if (lastAlertSecRef.current !== sec && (sec === 10 || sec === 5 || sec <= 3)) {
            lastAlertSecRef.current = sec;
            if (!mySeat || mySeat === roomState.turn) {
              playChessSfx('lowTime');
            }
          }
        } else {
          lastAlertSecRef.current = null;
        }
      }
    };
    syncClock();
    if (!roomState.clock.running || roomState.config.timeControl.unlimited) return;
    const id = window.setInterval(syncClock, 100);
    return () => window.clearInterval(id);
  }, [roomState, clockOffsetMs, mySeat]);

  const prevPlyRef = useRef<number>(0);
  const prevStatusRef = useRef<string>('lobby');

  useEffect(() => {
    if (!roomState) return;

    if (roomState.status === 'playing' && prevStatusRef.current !== 'playing') {
      playChessSfx('start');
      setPremoveQueue([]);
      setReviewPly(null);
      setSfEnabled(false);
      setSfEval(null);
      setSfArrows([]);
      setReviewArrows([]);
      setConfirmResign(false);
      setShowEndOverlay(false);
      setMobileSheet(null);
    } else if (roomState.status === 'finished' && prevStatusRef.current === 'playing') {
      const iWon = mySeat && roomState.result?.winner === mySeat;
      const iLost =
        mySeat &&
        roomState.result &&
        roomState.result.winner !== 'draw' &&
        roomState.result.winner !== mySeat;
      if (roomState.result?.reason === 'checkmate') {
        playChessSfx('checkmate');
        window.setTimeout(() => {
          playChessSfx(iWon ? 'victory' : iLost ? 'defeat' : 'victory');
        }, 230);
      } else {
        playChessSfx(iWon ? 'victory' : iLost ? 'defeat' : 'end');
      }
      setShowEndOverlay(true);
      setPremoveQueue([]);
      setConfirmResign(false);
    } else if (roomState.status === 'lobby') {
      setShowEndOverlay(false);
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
      setAnnotations((prev) => clearTemporaryAnnotations(prev));
    }
    prevPlyRef.current = ply;
  }, [roomState, mySeat]);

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

    saveMatchToHistory({
      id: `${roomState.roomId}-${finishedAt}`,
      roomId: roomState.roomId,
      roomName: roomState.roomName,
      playedAt: finishedAt,
      whiteName: roomState.seats.w?.name ?? 'Brancas',
      blackName: roomState.seats.b?.name ?? 'Pretas',
      myColor: mySeat,
      winner: roomState.result.winner,
      reason: roomState.result.reason,
      modeId: roomState.config.modeId,
      timeLabel: formatTimeControlLabel(roomState.config.timeControl),
      startFen: roomState.config.startFen,
      moves: roomState.moves,
    });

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

    if (clientId) {
      const mine = roomState.lastSettlements.find((s) => s.clientId === clientId);
      if (mine) {
        const nextBal = setWalletBalance(getWalletBalance() + mine.payout);
        setWalletCoins(nextBal);
        myActiveStakeRef.current = 0;
        if (mine.net > 0) {
          showToast(`🎉 Bolão ganho! +${mine.net} moedas!`);
        } else if (mine.net === 0) {
          showToast(`🤝 Empate! ${mine.staked} moedas devolvidas.`);
        } else {
          showToast(`💀 Aposta perdida (-${mine.staked} moedas).`);
        }
      }
    }
  }, [roomState, mySeat, clientId, showToast]);

  useEffect(() => {
    if (!roomState || !mySeat) return;
    const oppSeat = mySeat === 'w' ? roomState.seats.b : roomState.seats.w;
    if (!oppSeat) return;
    const rec = getRivalRecord(oppSeat.name);
    room.shareH2h(oppSeat.name, rec.wins, rec.losses, rec.draws);
  }, [roomState?.seats.w?.name, roomState?.seats.b?.name, mySeat, h2hTick, room.shareH2h]);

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

  const handlePlayMove = useCallback(
    (from: string, to: string, promotion?: Exclude<PieceSymbol, 'p' | 'k'>) => {
      setReviewPly(null);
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

  const handleUndoPremove = useCallback(() => {
    setPremoveQueue((prev) => undoLastPremove(prev));
  }, []);

  const handleTruncatePremoveAt = useCallback((idx: number) => {
    setPremoveQueue((prev) => truncatePremovesFrom(prev, idx));
  }, []);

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
        showToast('🔒 Seta travada!');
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

  const handleTruncateArrowById = useCallback((arrowId: string) => {
    setAnnotations((prev) => truncateArrowsFromId(prev, arrowId));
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
    showToast(`🦫 Auxílio Capivara: +${CAPIVARA_AID_COINS} moedas!`);
  };

  const handleCopyCode = async () => {
    const code = formatRoomCodeDisplay(roomId);
    try {
      await navigator.clipboard.writeText(code);
      showToast(`🔑 Código ${code} copiado!`);
    } catch {
      showToast(`Código: ${code}`);
    }
  };

  const handleCopyLink = async () => {
    const url = `${window.location.origin}/m/${roomId}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast('🔗 Link da sala copiado!');
    } catch {
      showToast(url);
    }
  };

  const toggleSfx = () => {
    const next = !sfxMuted;
    setSfxMutedState(next);
    setSfxMuted(next);
  };

  const cycleOrientation = () => {
    if (mySeat) {
      setOrientation((o) => togglePlayerFlip(o));
      return;
    }
    setOrientation((o) => (o === 'side' ? 'white' : o === 'white' ? 'black' : 'side'));
  };

  const isReviewing = Boolean(
    reviewPly !== null && roomState && reviewPly < roomState.moves.length
  );
  const canSandbox = Boolean(
    roomState && (isReviewing || roomState.status === 'finished')
  );

  const historyBaseFen = useMemo(() => {
    if (!roomState) return null;
    if (isReviewing) {
      if (reviewPly === 0) return roomState.config.startFen;
      return roomState.moves[reviewPly! - 1]?.fenAfter ?? roomState.fen;
    }
    return room.displayFen ?? roomState.fen;
  }, [roomState, isReviewing, reviewPly, room.displayFen]);

  const sandbox = useSandboxMoves(canSandbox ? historyBaseFen : null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'Escape') {
        if (sandbox.isActive) {
          sandbox.exitSandbox();
          return;
        }
        setMobileSheet(null);
        setShowMoreMenu(false);
        setShowInviteModal(false);
        return;
      }
      if (!roomState || roomState.moves.length === 0) return;
      const total = roomState.moves.length;
      if (e.key === 'ArrowLeft') {
        if (!sandbox.stepSandboxBack()) {
          setReviewPly((cur) => Math.max(0, (cur ?? total) - 1));
        }
      } else if (e.key === 'ArrowRight') {
        if (!sandbox.stepSandboxForward()) {
          setReviewPly((cur) => {
            if (cur === null) return null;
            const next = cur + 1;
            return next >= total ? null : next;
          });
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    roomState?.moves.length,
    sandbox.isActive,
    sandbox.exitSandbox,
    sandbox.stepSandboxBack,
    sandbox.stepSandboxForward,
  ]);

  const boardFen = useMemo(() => {
    if (!roomState) return null;
    if (canSandbox && sandbox.isActive && sandbox.activeFen) {
      return sandbox.activeFen;
    }
    return historyBaseFen;
  }, [roomState, canSandbox, sandbox.isActive, sandbox.activeFen, historyBaseFen]);

  const boardLastMove = useMemo(() => {
    if (!roomState) return null;
    if (canSandbox && sandbox.isActive) {
      return sandbox.activeLastMove;
    }
    if (isReviewing) {
      if (reviewPly === 0) return null;
      const m = roomState.moves[reviewPly! - 1];
      return m ? { from: m.from, to: m.to } : null;
    }
    return room.displayLastMove;
  }, [roomState, canSandbox, sandbox.isActive, sandbox.activeLastMove, isReviewing, reviewPly, room.displayLastMove]);

  const material = useMemo(() => {
    if (!roomState || !boardFen) return null;
    return computeMaterialBalance(boardFen, roomState.config.startFen);
  }, [roomState?.config.startFen, boardFen]);

  const movePairs = useMemo(() => {
    if (!roomState) return [];
    const pairs: Array<{
      num: number;
      w?: { san: string; ply: number };
      b?: { san: string; ply: number };
    }> = [];
    for (let i = 0; i < roomState.moves.length; i += 2) {
      pairs.push({
        num: Math.floor(i / 2) + 1,
        w: roomState.moves[i] ? { san: roomState.moves[i].san, ply: i + 1 } : undefined,
        b: roomState.moves[i + 1] ? { san: roomState.moves[i + 1].san, ply: i + 2 } : undefined,
      });
    }
    return pairs;
  }, [roomState]);

  const displayedAnnotations: AnnotationsState = useMemo(() => {
    if (roomState?.status === 'finished') {
      const engineArrows =
        sfEnabled && sfArrows.length > 0
          ? sfArrows
          : !sandbox.isActive && reviewArrows.length > 0
            ? reviewArrows
            : [];
      if (engineArrows.length > 0) {
        return { ...annotations, arrows: [...engineArrows, ...annotations.arrows] };
      }
    }
    if (
      roomState?.status === 'playing' &&
      roomState.assistActive &&
      !isReviewing &&
      assistEval?.worstMove &&
      assistEval.worstMove.length >= 4
    ) {
      const worstArrow: BoardArrow = {
        id: 'sf-assist-worst',
        from: assistEval.worstMove.slice(0, 2),
        to: assistEval.worstMove.slice(2, 4),
        color: 'red',
        locked: true,
        order: 0,
        label: '??',
      };
      return { ...annotations, arrows: [worstArrow, ...annotations.arrows] };
    }
    return annotations;
  }, [
    roomState?.status,
    roomState?.assistActive,
    isReviewing,
    assistEval?.worstMove,
    sfEnabled,
    sfArrows,
    sandbox.isActive,
    reviewArrows,
    annotations,
  ]);

  // Live Stockfish runner ONLY when BOTH players approved 2/2 Assisted Training during an active game!
  useEffect(() => {
    const active = Boolean(roomState?.status === 'playing' && roomState.assistActive && boardFen);
    if (!active) {
      assistSfRef.current?.stop();
      setAssistEval(null);
      return;
    }
    if (!assistSfRef.current) {
      assistSfRef.current = new StockfishAnalyzer();
    }
    assistSfRef.current.analyze(boardFen!, 8, (ev) => setAssistEval(ev), true);
  }, [roomState?.status, roomState?.assistActive, boardFen]);

  useEffect(() => {
    return () => {
      assistSfRef.current?.dispose();
      assistSfRef.current = null;
    };
  }, []);

  const showLiveEvalBar = Boolean(
    (roomState?.status === 'finished' && sfEnabled) ||
      (roomState?.status === 'playing' && roomState.assistActive)
  );
  const activeEvalForBar =
    roomState?.status === 'finished' && sfEnabled ? sfEval : assistEval;
  const whitePct = activeEvalForBar ? evalToWhitePercent(activeEvalForBar) : 50;

  if (room.authPrompt) {
    return (
      <div className="loading-screen">
        <form
          className="panel-card stack-md name-gate-card"
          onSubmit={(e) => {
            e.preventDefault();
            if (!passwordInput.trim()) return;
            room.submitPassword(passwordInput);
            setPasswordInput('');
          }}
        >
          <EleitoLogo size={40} subtitle={`Mesa #${formatRoomCodeDisplay(room.authPrompt.roomId)}`} />
          <div>
            <h2 style={{ margin: '0 0 6px' }}>🔒 {room.authPrompt.roomName}</h2>
            <p className="muted-text text-sm" style={{ margin: 0 }}>
              {room.authPrompt.message}
            </p>
          </div>
          <label className="field">
            <span>Senha da mesa</span>
            <input
              type="password"
              className="text-input"
              autoFocus
              placeholder="Digite a senha..."
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              required
            />
          </label>
          <div className="row-wrap gap-sm">
            <button type="button" className="btn btn-ghost flex-1" onClick={onGoHome}>
              Voltar
            </button>
            <button type="submit" className="btn btn-primary flex-1">
              Entrar
            </button>
          </div>
        </form>
      </div>
    );
  }

  if (room.roomFullError) {
    return (
      <div className="loading-screen">
        <div className="panel-card stack-md text-center name-gate-card">
          <EleitoLogo size={42} subtitle={`Mesa #${formatRoomCodeDisplay(roomId)}`} />
          <h2 style={{ margin: 0 }}>🚫 Sala Lotada</h2>
          <p className="muted-text text-sm" style={{ margin: 0 }}>
            {room.roomFullError}
          </p>
          <button type="button" className="btn btn-primary btn-lg" onClick={onGoHome}>
            Voltar ao início
          </button>
        </div>
      </div>
    );
  }

  if (!roomState || !boardFen) {
    return (
      <div className="loading-screen">
        <div className="panel-card stack-sm text-center name-gate-card">
          <EleitoLogo size={42} showText={false} />
          <h2>Conectando #{formatRoomCodeDisplay(roomId)}...</h2>
          <p className="muted-text text-sm">
            {room.reconnecting ? 'Reconectando...' : 'Preparando tabuleiro...'}
          </p>
          {room.lastError && <p className="error-text">{room.lastError}</p>}
          <button type="button" className="btn btn-ghost btn-sm" onClick={onGoHome}>
            Voltar
          </button>
        </div>
      </div>
    );
  }

  const displayCode = formatRoomCodeDisplay(roomState.roomId);
  const modeLabel =
    roomState.config.modeId === 'custom'
      ? 'Personalizado'
      : getModePreset(roomState.config.modeId).shortLabel;
  const isTeamRelay = Boolean(roomState.config.teamRelay);
  const whiteRoster = roomState.teamSeats?.w ?? (roomState.seats.w ? [roomState.seats.w] : []);
  const blackRoster = roomState.teamSeats?.b ?? (roomState.seats.b ? [roomState.seats.b] : []);
  const mySeatObj = mySeat
    ? (mySeat === 'w' ? whiteRoster : blackRoster).find((s) => s.clientId === room.clientId) ??
      roomState.seats[mySeat]
    : null;
  const activeTurnRoster = roomState.turn === 'w' ? whiteRoster : blackRoster;
  const activeTurnPlayer =
    activeTurnRoster.find((s) => s.clientId === roomState.activeTurnClientId) ??
    roomState.seats[roomState.turn];
  const isMyRelayTurn = Boolean(
    roomState.status === 'playing' &&
      mySeat &&
      roomState.turn === mySeat &&
      (!isTeamRelay || !roomState.activeTurnClientId || roomState.activeTurnClientId === room.clientId)
  );
  const canEditConfig =
    roomState.status !== 'playing' &&
    (mySeat !== null || (whiteRoster.length === 0 && blackRoster.length === 0));

  const opponentOfferedTakeback = Boolean(
    mySeat && roomState.takebackOfferBy && roomState.takebackOfferBy !== mySeat
  );
  const opponentOfferedDraw = Boolean(
    mySeat && roomState.drawOfferBy && roomState.drawOfferBy !== mySeat
  );
  const opponentWantsAssist = Boolean(
    mySeat &&
      !roomState.assistActive &&
      roomState.assistVotes &&
      roomState.assistVotes[mySeat === 'w' ? 'b' : 'w'] &&
      !roomState.assistVotes[mySeat]
  );
  const myAssistVote = Boolean(mySeat && roomState.assistVotes?.[mySeat]);

  const renderPlayerCard = (color: Color, compact = false) => {
    const roster = color === 'w' ? whiteRoster : blackRoster;
    const seat = roomState.seats[color] ?? roster[0] ?? null;
    const isTurn = roomState.status === 'playing' && roomState.turn === color;
    const activeIdx = roomState.teamTurnIndex?.[color] ?? 0;
    const activeMember = roster.length > 0 ? roster[activeIdx % roster.length] : seat;
    const ms = color === 'w' ? displayClock.whiteMs : displayClock.blackMs;
    const isLowTime =
      !roomState.config.timeControl.unlimited &&
      ms > 0 &&
      ms < 10_000 &&
      roomState.status === 'playing';
    const isCriticalActive = isLowTime && isTurn;
    const isMine = mySeat === color;

    const capturedList =
      color === 'w' ? material?.capturedByWhite ?? [] : material?.capturedByBlack ?? [];
    const adv =
      color === 'w'
        ? Math.max(0, material?.materialDiff ?? 0)
        : Math.max(0, -(material?.materialDiff ?? 0));

    return (
      <div
        className={`player-bar ${isTurn ? 'is-active-turn' : ''} ${
          isCriticalActive ? 'is-low-time-bar' : ''
        } ${compact ? 'is-side-card' : ''}`}
      >
        <div className="player-bar-left">
          <span className={`seat-dot ${color === 'w' ? 'seat-dot-w' : 'seat-dot-b'}`} />
          {seat ? (
            <div className="player-meta">
              <div className="player-name-row">
                <strong>
                  {isTeamRelay && roster.length > 1
                    ? `${color === 'w' ? 'Time Brancas' : 'Time Pretas'} (${roster.length}/3)`
                    : `${activeMember?.name ?? seat.name}${isMine ? ' · Você' : ''}`}
                </strong>
                {(() => {
                  const targetSeat = activeMember ?? seat;
                  if (!targetSeat.connected) {
                    return (
                      <span className="conn-pill conn-offline" title="Desconectado / reconectando no 4G">
                        <BiIcon name="circle-fill" style={{ fontSize: '0.55rem' }} /> Offline
                      </span>
                    );
                  }
                  const lat = targetSeat.latencyMs ?? (isMine ? room.latencyMs : null);
                  if (lat === null || lat === undefined) {
                    return (
                      <span className="conn-pill conn-good" title="Conectado">
                        <BiIcon name="circle-fill" style={{ fontSize: '0.55rem' }} /> Online
                      </span>
                    );
                  }
                  const cls = lat <= 90 ? 'conn-good' : lat <= 220 ? 'conn-med' : 'conn-slow';
                  const quality = lat <= 90 ? 'Conexão ótima' : lat <= 220 ? 'Conexão média' : 'Conexão lenta';
                  return (
                    <span className={`conn-pill ${cls}`} title={`${quality} (${lat}ms)`}>
                      <BiIcon name="circle-fill" style={{ fontSize: '0.55rem' }} /> {lat}ms
                    </span>
                  );
                })()}
              </div>
              {isTeamRelay && roster.length > 0 && (
                <div className="relay-roster-strip">
                  {roster.map((m, idx) => {
                    const isNextUp = activeIdx % roster.length === idx;
                    const isMe = m.clientId === room.clientId;
                    return (
                      <span
                        key={m.clientId}
                        className={`relay-member-chip ${
                          isNextUp && isTurn ? 'is-live-mover' : isNextUp ? 'is-next-mover' : ''
                        }`}
                      >
                        {isNextUp && isTurn ? <BiIcon name="play" fill /> : null}
                        {m.name}
                        {isMe ? ' (Você)' : ''}
                        {roomState.status === 'lobby' ? (
                          <BiIcon name={m.ready ? 'check-circle' : 'hourglass-split'} fill={m.ready} />
                        ) : null}
                      </span>
                    );
                  })}
                </div>
              )}
              {roomState.status === 'lobby' ? (
                !isTeamRelay && (
                  <small className="muted-text">
                    <BiIcon name={seat.ready ? 'check-circle' : 'hourglass-split'} fill={seat.ready} />{' '}
                    {seat.ready ? 'Pronto' : 'Aguardando'}
                  </small>
                )
              ) : (
                <div className="captured-strip">
                  {capturedList.slice(0, 10).map((sym, i) => (
                    <ChessPieceSvg
                      key={`${sym}-${i}`}
                      type={sym}
                      color={color === 'w' ? 'b' : 'w'}
                      style={theme.pieceStyle}
                      className={`captured-mini-svg ${color === 'w' ? 'cap-dark-piece' : 'cap-light-piece'}`}
                    />
                  ))}
                  {adv > 0 && <span className="material-adv">+{adv}</span>}
                </div>
              )}
            </div>
          ) : (
            <div className="player-meta">
              {roomState.status !== 'playing' ? (
                mySeat ? (
                  <div className="row-wrap gap-xs align-center">
                    <span className="muted-text text-sm">
                      <BiIcon name="hourglass-split" /> Aguardando rival
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => room.sit(color)}
                    >
                      <BiIcon name="arrow-repeat" /> Trocar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary btn-xs"
                    onClick={() => room.sit(color)}
                  >
                    Sentar {color === 'w' ? 'Brancas' : 'Pretas'}
                  </button>
                )
              ) : (
                <strong className="muted-text">{color === 'w' ? 'Brancas' : 'Pretas'}</strong>
              )}
            </div>
          )}
        </div>

        <div className="player-bar-right">
          {isMine && roomState.status !== 'playing' && (
            <button type="button" className="btn btn-ghost btn-xs" onClick={room.stand}>
              Sair
            </button>
          )}
          <div
            className={`clock-box ${isTurn ? 'ticking' : ''} ${
              isLowTime ? 'low-time' : ''
            } ${isCriticalActive ? 'low-time-shake' : ''}`}
          >
            {roomState.config.timeControl.unlimited ? '∞' : formatClockDisplay(ms)}
          </div>
        </div>
      </div>
    );
  };

  const totalInRoom =
    whiteRoster.length + blackRoster.length + roomState.spectators.length;
  const isStrictSpectator =
    !mySeat &&
    (roomState.status === 'playing' ||
      (isTeamRelay
        ? whiteRoster.length >= 3 && blackRoster.length >= 3
        : Boolean(roomState.seats.w && roomState.seats.b)));

  const renderLayerContent = (active: LayerTab) => {
    if (active === 'emotes') {
      return <EmoteBar onSendEmote={room.sendEmote} />;
    }

    if (active === 'crowd') {
      return (
        <SpectatorPanel
          roomState={roomState}
          clientId={clientId}
          mySeat={mySeat}
          walletCoins={walletCoins}
          onClaimCapivaraAid={handleClaimCapivaraAid}
          onPlaceBet={handlePlaceBet}
          onCheer={room.cheer}
        />
      );
    }

    if (active === 'tools') {
      return (
        <div className="panel-card stack-md">
          <div className="panel-header">
            <h3>✏️ Visão, Setas & Visual</h3>
            <button type="button" className="btn btn-secondary btn-xs" onClick={onOpenThemes}>
              🎨 Temas & Peças
            </button>
          </div>

          <div className="stack-xs">
            <span className="field-label">Orientação do Tabuleiro</span>
            {mySeat ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setOrientation((o) => togglePlayerFlip(o))}
              >
                🔄 Girar 180° (100% local)
              </button>
            ) : (
              <div className="segmented segmented-full">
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

          <div className="stack-xs">
            <span className="field-label">Cor ativa (botão direito)</span>
            <div className="row-wrap gap-sm align-center">
              <div className="color-dots">
                {COLOR_OPTIONS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`color-dot-btn ${annotationColor === c.id ? 'active' : ''}`}
                    style={{ background: c.varName }}
                    title={c.label}
                    onClick={() => setAnnotationColor(c.id)}
                  />
                ))}
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-xs"
                onClick={() => setAnnotations((prev) => undoLastAnnotation(prev))}
              >
                ↶ Voltar seta
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => setAnnotations((prev) => clearTemporaryAnnotations(prev))}
              >
                Limpar temp.
              </button>
              <button
                type="button"
                className="btn btn-danger-ghost btn-xs"
                onClick={() => setAnnotations(clearAllAnnotations())}
              >
                ✕ Limpar tudo
              </button>
            </div>
          </div>

          <p className="board-tip muted-text">
            • <strong>3× direito (2s)</strong> trava casa · <strong>esquerdo após seta</strong>{' '}
            trava seta.
          </p>

          <label className="checkbox-card">
            <input
              type="checkbox"
              checked={devicePrefs.confirmMove}
              onChange={(e) => {
                const next = saveDevicePrefs({ ...devicePrefs, confirmMove: e.target.checked });
                setDevicePrefs(next);
              }}
            />
            <span>
              <BiIcon name="shield-check" fill={devicePrefs.confirmMove} /> Modo Anti-Missclick (confirmar lance)
            </span>
          </label>
        </div>
      );
    }

    return (
      <div className="panel-card stack-sm">
        {roomState.status === 'lobby' && (
          <>
            <div className="panel-header">
              <h3>
                <BiIcon name="grid-3x3-gap" fill /> Preparação
              </h3>
              <div className="row-wrap gap-xs align-center">
                <span className="capacity-pill" title="Máximo 6 pessoas na sala">
                  <BiIcon name="people" fill /> {totalInRoom}/{MAX_ROOM_CAPACITY}
                </span>
                {canEditConfig && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={() => setShowConfigModal(true)}
                  >
                    <BiIcon name="sliders" /> Modo &amp; Tempo
                  </button>
                )}
              </div>
            </div>

            {roomState.config.kingOfTable && !isTeamRelay && (
              <div className="king-table-active-pill">
                <BiIcon name="trophy" fill /> <strong>Rei da Mesa ATIVO</strong> — quem ganha fica!
              </div>
            )}

            {/* Quick 1-click Squad 3v3 Relay toggle in Lobby! */}
            {canEditConfig && (
              <button
                type="button"
                className={`btn btn-xs ${isTeamRelay ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() =>
                  room.updateConfig(
                    isTeamRelay
                      ? { teamRelay: false }
                      : {
                          teamRelay: true,
                          kingOfTable: false,
                          timeControl: { initialMs: 15_000, incrementMs: 0, unlimited: false, perMove: true },
                        }
                  )
                }
              >
                <BiIcon name="people" fill={isTeamRelay} />{' '}
                {isTeamRelay
                  ? 'Revezamento 3v3 ATIVO (voltar pra 1v1)'
                  : 'Revezamento em Times (até 3v3 · 15s/lance)'}
              </button>
            )}

            {isTeamRelay && (
              <div className="relay-lobby-card stack-xs">
                <div className="row-wrap align-center" style={{ justifyContent: 'space-between' }}>
                  <strong>
                    <BiIcon name="people" fill /> Times Revezamento (até 3v3)
                  </strong>
                  <span className="badge-subtle">Alterna a cada lance</span>
                </div>
                <div className="two-col">
                  <div className="relay-team-box stack-xs">
                    <small>
                      <BiIcon name="square" fill className="side-sq-w" /> Brancas ({whiteRoster.length}/3)
                    </small>
                    {whiteRoster.map((m, i) => (
                      <span key={m.clientId} className="relay-member-line">
                        #{i + 1} {m.name}{' '}
                        <BiIcon name={m.ready ? 'check-circle' : 'hourglass-split'} fill={m.ready} />
                      </span>
                    ))}
                    {whiteRoster.length < 3 && mySeat !== 'w' && (
                      <button
                        type="button"
                        className="btn btn-primary btn-xs"
                        onClick={() => room.sit('w')}
                      >
                        + Entrar Brancas
                      </button>
                    )}
                  </div>
                  <div className="relay-team-box stack-xs">
                    <small>
                      <BiIcon name="square" fill className="side-sq-b" /> Pretas ({blackRoster.length}/3)
                    </small>
                    {blackRoster.map((m, i) => (
                      <span key={m.clientId} className="relay-member-line">
                        #{i + 1} {m.name}{' '}
                        <BiIcon name={m.ready ? 'check-circle' : 'hourglass-split'} fill={m.ready} />
                      </span>
                    ))}
                    {blackRoster.length < 3 && mySeat !== 'b' && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-xs"
                        onClick={() => room.sit('b')}
                      >
                        + Entrar Pretas
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {!isTeamRelay && isStrictSpectator ? (
              <div className="spectator-only-banner">
                <BiIcon name="eye" fill /> <strong>Modo Espectador</strong> — As 2 cadeiras estão ocupadas.
              </div>
            ) : !isTeamRelay ? (
              <p className="muted-text text-sm" style={{ margin: 0 }}>
                {!roomState.seats.w || !roomState.seats.b
                  ? 'Sente em uma cadeira livre. A partida só inicia quando ambos estiverem prontos.'
                  : 'Ambos sentados! Clique em Pronto para iniciar.'}
              </p>
            ) : null}

            {mySeat && mySeatObj && (
              <div className="stack-xs">
                <button
                  type="button"
                  className={`btn btn-lg ${
                    mySeatObj.ready
                      ? 'btn-secondary'
                      : 'btn-primary btn-ready-urgent'
                  }`}
                  onClick={() => room.setReady(!mySeatObj.ready)}
                >
                  <BiIcon
                    name={mySeatObj.ready ? 'check-circle' : 'rocket-takeoff'}
                    fill
                  />{' '}
                  {mySeatObj.ready ? 'Pronto! (cancelar)' : 'ESTOU PRONTO!'}
                </button>
                {!mySeatObj.ready && (
                  <small className="ready-helper-text">
                    Clique em <strong>ESTOU PRONTO</strong> para iniciar a partida
                  </small>
                )}
              </div>
            )}

            {!mySeat && (
              <div className="row-wrap gap-xs">
                {!roomState.seats.w && (
                  <button
                    type="button"
                    className="btn btn-primary flex-1"
                    onClick={() => room.sit('w')}
                  >
                    Sentar Brancas
                  </button>
                )}
                {!roomState.seats.b && (
                  <button
                    type="button"
                    className="btn btn-secondary flex-1"
                    onClick={() => room.sit('b')}
                  >
                    Sentar Pretas
                  </button>
                )}
              </div>
            )}

            <div className="row-wrap gap-xs">
              <button
                type="button"
                className="btn btn-secondary btn-xs flex-1"
                onClick={handleCopyLink}
              >
                <BiIcon name="link-45deg" /> Link
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-xs flex-1"
                onClick={handleCopyCode}
              >
                <BiIcon name="key" fill /> #{displayCode}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-xs"
                onClick={() => setShowInviteModal(true)}
                title="Abrir QR Code"
              >
                <BiIcon name="qr-code" /> QR
              </button>
            </div>
          </>
        )}

        {roomState.status === 'playing' && (
          <>
            <div className="panel-header">
              <h3>
                <BiIcon
                  name="square"
                  fill
                  className={roomState.turn === 'w' ? 'side-sq-w' : 'side-sq-b'}
                />{' '}
                {roomState.turn === 'w' ? 'Vez das Brancas' : 'Vez das Pretas'}
              </h3>
              <span className="badge-subtle">
                Lance {Math.floor(roomState.moves.length / 2) + 1} · <BiIcon name="people" fill />{' '}
                {totalInRoom}/{MAX_ROOM_CAPACITY}
              </span>
            </div>

            {!mySeat && (
              <div className="spectator-only-banner">
                <BiIcon name="eye" fill /> <strong>Modo espectador</strong> — reaja ou torça na aba{' '}
                <strong>Torcida</strong>.
              </div>
            )}

            {mySeat && (
              <div className="row-wrap gap-xs">
                <button
                  type="button"
                  className={`btn flex-1 btn-xs ${
                    opponentOfferedTakeback ? 'btn-primary' : 'btn-secondary'
                  }`}
                  disabled={roomState.moves.length === 0}
                  onClick={room.requestTakeback}
                  title="Pedir ou aceitar voltar 1 lance"
                >
                  <BiIcon name="arrow-counterclockwise" />{' '}
                  {roomState.takebackOfferBy === mySeat
                    ? 'Enviado'
                    : opponentOfferedTakeback
                      ? 'Aceitar voltar'
                      : 'Voltar'}
                </button>

                <button
                  type="button"
                  className={`btn flex-1 btn-xs ${
                    opponentOfferedDraw ? 'btn-primary' : 'btn-secondary'
                  }`}
                  onClick={room.offerDraw}
                >
                  <BiIcon name="hand-thumbs-up" fill={Boolean(opponentOfferedDraw)} />{' '}
                  {roomState.drawOfferBy === mySeat
                    ? 'Enviado'
                    : opponentOfferedDraw
                      ? 'Aceitar'
                      : 'Empate'}
                </button>

                <button
                  type="button"
                  className="btn btn-danger-ghost btn-xs"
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
                  <BiIcon name={confirmResign ? 'exclamation-triangle' : 'flag'} fill={confirmResign} />{' '}
                  {confirmResign ? 'Confirmar?' : 'Desistir'}
                </button>
              </div>
            )}

            {mySeat && !roomState.config.timeControl.unlimited && (
              <button
                type="button"
                className={`btn btn-xs ${confirmGiveTime ? 'btn-primary' : 'btn-secondary'}`}
                disabled={(roomState.timeGiftsRemaining?.[mySeat] ?? 0) <= 0}
                onClick={() => {
                  if (!confirmGiveTime) {
                    setConfirmGiveTime(true);
                    window.setTimeout(() => setConfirmGiveTime(false), 3500);
                    return;
                  }
                  room.giveTime();
                  setConfirmGiveTime(false);
                  showToast('+15 segundos adicionados ao relógio do oponente!');
                }}
                title="Doar +15 segundos para o oponente (com trava de segurança)"
              >
                <BiIcon name={confirmGiveTime ? 'lock' : 'clock'} fill={confirmGiveTime} />{' '}
                {confirmGiveTime
                  ? 'Confirmar +15s pro rival?'
                  : `+15s pro rival (${roomState.timeGiftsRemaining?.[mySeat] ?? 0} rest.)`}
              </button>
            )}

            {mySeat && (
              <button
                type="button"
                className={`btn btn-xs ${
                  roomState.assistActive || opponentWantsAssist ? 'btn-primary' : 'btn-secondary'
                }`}
                onClick={() => room.toggleAssist(!roomState.assistActive && !myAssistVote)}
                title="Mostra Barra de Avaliação + Seta Vermelha do Pior Lance em tempo real — só ativa se os DOIS aprovarem!"
              >
                <BiIcon
                  name="bar-chart"
                  fill={Boolean(roomState.assistActive || opponentWantsAssist || myAssistVote)}
                />{' '}
                {roomState.assistActive
                  ? 'Eval + Pior Lance: ATIVO'
                  : opponentWantsAssist
                    ? 'Aceitar Eval + Pior Lance (1/2)'
                    : myAssistVote
                      ? 'Aguardando rival (1/2)'
                      : 'Propor Eval + Pior Lance (0/2)'}
              </button>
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
                <div className="muted-text text-sm">{END_REASON_PT[roomState.result.reason]}</div>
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
                    ? '⏳ Aguardando oponente...'
                    : `🔁 Revanche (${
                        (roomState.rematchVotes.w ? 1 : 0) + (roomState.rematchVotes.b ? 1 : 0)
                      }/2)`}
                </button>
              </div>
            )}

            {roomState.moves.length > 0 && (
              <div className="row-wrap gap-xs">
                <button type="button" className="btn btn-secondary btn-xs" onClick={() => setReviewPly(0)}>
                  ⏮
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-xs flex-1"
                  onClick={() =>
                    setReviewPly((cur) => Math.max(0, (cur ?? roomState.moves.length) - 1))
                  }
                >
                  ◀ Voltar lance
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-xs flex-1"
                  onClick={() =>
                    setReviewPly((cur) => {
                      if (cur === null) return null;
                      const next = cur + 1;
                      return next >= roomState.moves.length ? null : next;
                    })
                  }
                >
                  Avançar ▶
                </button>
                <button type="button" className="btn btn-secondary btn-xs" onClick={() => setReviewPly(null)}>
                  ⏭
                </button>
              </div>
            )}

            <StockfishPanel
              fen={boardFen}
              enabled={sfEnabled}
              onToggleEnabled={() => setSfEnabled((v) => !v)}
              onEvalChange={(ev, arrows) => {
                setSfEval(ev);
                setSfArrows(arrows);
              }}
            />

            <div ref={reviewAnchorRef}>
              <MatchReviewPanel
                startFen={roomState.config.startFen}
                moves={roomState.moves}
                currentPly={reviewPly ?? roomState.moves.length}
                whiteName={roomState.seats.w?.name ?? 'Brancas'}
                blackName={roomState.seats.b?.name ?? 'Pretas'}
                onJumpToPly={(ply) => {
                  sandbox.exitSandbox();
                  setReviewPly(ply === roomState.moves.length ? null : ply);
                }}
                onReviewArrowsChange={setReviewArrows}
              />
            </div>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                const lastM = roomState.moves[roomState.moves.length - 1];
                setMatchCardUrl(
                  generateMatchCardDataUrl({
                    roomId: roomState.roomId,
                    whiteName: roomState.seats.w?.name ?? 'Brancas',
                    blackName: roomState.seats.b?.name ?? 'Pretas',
                    winner: roomState.result!.winner,
                    reason: roomState.result!.reason,
                    modeId: roomState.config.modeId,
                    timeLabel: formatTimeControlLabel(roomState.config.timeControl),
                    totalMoves: roomState.moves.length,
                    finalFen: roomState.fen,
                    lastMove: lastM ? { from: lastM.from, to: lastM.to } : null,
                    h2h: h2hBanner
                      ? {
                          wWins: h2hBanner.wWins,
                          bWins: h2hBanner.bWins,
                          draws: h2hBanner.draws,
                        }
                      : null,
                  })
                );
              }}
            >
              📸 Gerar Card da Partida
            </button>

            {canEditConfig && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowConfigModal(true)}
              >
                ⚙️ Jogar de Novo (Mudar Modo / Tempo)
              </button>
            )}

            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => onOpenHistory(`${roomState.roomId}-${roomState.result!.finishedAt}`)}
            >
              📜 Abrir no Histórico & PGN
            </button>
          </div>
        )}

        {movePairs.length > 0 && (
          <div className="stack-xs">
            <div className="moves-scrubber-bar">
              <span className="muted-text text-sm">Lances ({roomState.moves.length})</span>
              <div className="row-wrap gap-xs align-center">
                {!hideMoves && (
                  <>
                    <button type="button" className="btn btn-ghost btn-xs" onClick={() => setReviewPly(0)}>
                      ⏮
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() =>
                        setReviewPly((cur) => Math.max(0, (cur ?? roomState.moves.length) - 1))
                      }
                    >
                      ◀
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() =>
                        setReviewPly((cur) => {
                          if (cur === null) return null;
                          const next = cur + 1;
                          return next >= roomState.moves.length ? null : next;
                        })
                      }
                    >
                      ▶
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => setReviewPly(null)}
                    >
                      ⏭
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  onClick={() => setHideMoves((v) => !v)}
                  title={hideMoves ? 'Mostrar lista de lances' : 'Esconder lista de lances'}
                >
                  {hideMoves ? '👁️ Mostrar' : '🙈 Esconder'}
                </button>
              </div>
            </div>
            {!hideMoves && (
              <div className="moves-list">
                {movePairs.map((pair) => (
                  <div key={pair.num} className="move-row">
                    <span className="move-num">{pair.num}.</span>
                    {pair.w ? (
                      <button
                        type="button"
                        className={`move-san-btn ${
                          (reviewPly ?? roomState.moves.length) === pair.w.ply ? 'active' : ''
                        }`}
                        onClick={() =>
                          setReviewPly(pair.w!.ply === roomState.moves.length ? null : pair.w!.ply)
                        }
                      >
                        {pair.w.san}
                      </button>
                    ) : (
                      <span />
                    )}
                    {pair.b ? (
                      <button
                        type="button"
                        className={`move-san-btn ${
                          (reviewPly ?? roomState.moves.length) === pair.b.ply ? 'active' : ''
                        }`}
                        onClick={() =>
                          setReviewPly(pair.b!.ply === roomState.moves.length ? null : pair.b!.ply)
                        }
                      >
                        {pair.b.san}
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const topColor: Color = orientation === 'black' ? 'w' : 'b';
  const bottomColor: Color = orientation === 'black' ? 'b' : 'w';

  return (
    <div className={`table-shell ${sandbox.isActive ? 'sandbox-table-tint' : ''}`}>
      <header className="topbar topbar-compact">
        <div className="topbar-left-tight">
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            onClick={onGoHome}
            title="Voltar ao início"
            aria-label="Início"
          >
            <BiIcon name="arrow-left" />
          </button>
          <button
            type="button"
            className="room-code-pill mono"
            onClick={handleCopyCode}
            title="Copiar código de 5 caracteres"
          >
            {roomState.hasPassword ? <BiIcon name="lock" fill /> : '#'}
            {displayCode}
          </button>
          <span className="room-meta-inline hide-xs">
            {formatTimeControlLabel(roomState.config.timeControl)} · {modeLabel}
          </span>
          {room.connected && room.latencyMs !== null && (
            <span className="ping-pill" title="Latência WebSocket">
              <BiIcon name="circle-fill" style={{ fontSize: '0.5rem' }} /> {room.latencyMs}ms
            </span>
          )}
          {!room.connected && <span className="tag-offline">Reconectando...</span>}
        </div>

        {h2hBanner && (
          <div className="h2h-header-banner hide-mobile" title="Confronto direto local">
            <span>{h2hBanner.white}</span>
            <strong>
              {h2hBanner.wWins} × {h2hBanner.bWins}
            </strong>
            <span>{h2hBanner.black}</span>
          </div>
        )}

        <div className="topbar-actions" style={{ position: 'relative' }}>
          <button
            type="button"
            className="btn btn-secondary btn-xs hide-xs"
            onClick={handleCopyLink}
            title="Copiar link direto da sala"
          >
            <BiIcon name="link-45deg" /> Link
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-xs"
            onClick={() => setShowInviteModal(true)}
            title="QR Code, Código e Link de Convite"
          >
            <BiIcon name="qr-code" /> <span>Convidar</span>
          </button>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            onClick={() => setShowMoreMenu((v) => !v)}
            title="Mais opções"
            aria-label="Menu"
          >
            <BiIcon name="three-dots-vertical" />
          </button>

          {showMoreMenu && (
            <>
              <div className="menu-clickaway" onClick={() => setShowMoreMenu(false)} />
              <div className="dropdown-menu">
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    onOpenThemes();
                  }}
                >
                  <BiIcon name="palette" /> Temas, Peças &amp; Sons
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    onOpenHistory();
                  }}
                >
                  <BiIcon name="clock-history" /> Histórico &amp; Stockfish
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    onOpenStats();
                  }}
                >
                  <BiIcon name="trophy" /> Placar Head-to-Head
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    onOpenHelp();
                  }}
                >
                  <BiIcon name="question-circle" /> Guia Rápido / Ajuda
                </button>
                <button
                  type="button"
                  onClick={() => {
                    toggleSfx();
                    setShowMoreMenu(false);
                  }}
                >
                  <BiIcon name={sfxMuted ? 'volume-up' : 'volume-mute'} fill={!sfxMuted} />{' '}
                  {sfxMuted ? 'Ativar sons' : 'Mutar sons'}
                </button>
                {canEditConfig && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      setShowConfigModal(true);
                    }}
                  >
                    <BiIcon name="sliders" /> Modo &amp; Tempo
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </header>

      {(room.lastError || toast) && (
        <div className="toast-stack">
          {room.lastError && <div className="toast toast-error">⚠️ {room.lastError}</div>}
          {toast && <div className="toast toast-info">{toast}</div>}
        </div>
      )}

      <div className="floating-emotes-anchor" aria-live="polite">
        {room.floatingEmotes.map((em) => (
          <div key={em.id} className="emote-bubble">
            <span className="emote-bubble-emoji">{em.emoji}</span>
            <div>
              <small className="emote-bubble-author">{em.fromName}</small>
              {em.text && <div className="emote-bubble-text">{em.text}</div>}
            </div>
          </div>
        ))}
      </div>

      <main className="arena-layout-clean">
        <section className="board-column">
          {/* Inline urgent prompt when opponent asks for Takeback, Draw, or 2/2 Eval+Worst Training */}
          {(opponentOfferedTakeback || opponentOfferedDraw || opponentWantsAssist) && (
            <div className="review-banner">
              <span>
                {opponentOfferedTakeback
                  ? '↩️ Oponente pediu para voltar o último lance'
                  : opponentOfferedDraw
                    ? '🤝 Oponente propôs empate'
                    : '🧪 Oponente propôs ativar Eval Bar + Pior Lance (2/2)'}
              </span>
              <button
                type="button"
                className="btn btn-primary btn-xs"
                onClick={
                  opponentOfferedTakeback
                    ? room.requestTakeback
                    : opponentOfferedDraw
                      ? room.offerDraw
                      : () => room.toggleAssist(true)
                }
              >
                Aceitar
              </button>
            </div>
          )}

          {roomState.status === 'playing' && roomState.assistActive && (
            <div className="assist-active-banner">
              <span>
                🧪 <strong>Modo Treino (2/2)</strong> · Barra de vantagem + seta vermelha (
                <code>??</code>) ativas
              </span>
              {mySeat && (
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={() => room.toggleAssist(false)}
                >
                  Desligar
                </button>
              )}
            </div>
          )}

          {roomState.status === 'lobby' && mySeat && mySeatObj && (
            <div
              className={`quick-lobby-strip ${
                !mySeatObj.ready ? 'ready-callout-banner' : 'ready-waiting-banner'
              }`}
            >
              {!mySeatObj.ready ? (
                <>
                  <div className="ready-callout-copy">
                    <strong>
                      {roomState.seats.w && roomState.seats.b
                        ? 'Os dois sentaram! Falta você confirmar:'
                        : 'Você sentou na cadeira!'}
                    </strong>
                    <small>Aperte o botão ao lado para começar o jogo</small>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm btn-ready-urgent"
                    onClick={() => room.setReady(true)}
                  >
                    <BiIcon name="rocket-takeoff" fill /> ESTOU PRONTO!
                  </button>
                </>
              ) : (
                <div className="row-wrap gap-xs align-center" style={{ width: '100%', justifyContent: 'space-between' }}>
                  <span className="text-sm">
                    <BiIcon name="check-circle" fill /> <strong>Você está pronto!</strong> Aguardando o oponente...
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    onClick={() => room.setReady(false)}
                  >
                    Cancelar
                  </button>
                </div>
              )}
              {canEditConfig && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setShowConfigModal(true)}
                  title="Alterar Modo & Tempo"
                >
                  <BiIcon name="gear" />
                </button>
              )}
            </div>
          )}

          {sandbox.isActive && (
            <SandboxBanner
              sandboxMoves={sandbox.sandboxMoves}
              sandboxIndex={sandbox.sandboxIndex}
              onJumpTo={sandbox.jumpToSandboxIndex}
              onUndo={sandbox.undoSandboxMove}
              onExit={sandbox.exitSandbox}
            />
          )}

          {isReviewing && !sandbox.isActive && (
            <div className="review-banner">
              <span>
                🔍 Lance {reviewPly}/{roomState.moves.length} ·{' '}
                <small className="muted-text">mova peças para testar (não salva)</small>
              </span>
              <button
                type="button"
                className="btn btn-primary btn-xs"
                onClick={() => {
                  sandbox.exitSandbox();
                  setReviewPly(null);
                }}
              >
                Ao vivo
              </button>
            </div>
          )}

          {orientation === 'side' ? (
            <div className="side-view-bars">
              {renderPlayerCard('w', true)}
              {renderPlayerCard('b', true)}
            </div>
          ) : (
            renderPlayerCard(topColor)
          )}

          {roomState.status === 'playing' && isTeamRelay && (
            <div
              className={`relay-turn-banner ${
                isMyRelayTurn
                  ? 'is-my-turn'
                  : mySeat && roomState.turn === mySeat
                    ? 'is-teammate-turn'
                    : 'is-enemy-turn'
              }`}
            >
              {isMyRelayTurn ? (
                <span>
                  <BiIcon name="bullseye" /> <strong>É A SUA VEZ NO REVEZAMENTO!</strong> Faça o
                  lance do time agora!
                </span>
              ) : mySeat && roomState.turn === mySeat ? (
                <span>
                  <BiIcon name="eye" fill /> Vez do seu colega{' '}
                  <strong>{activeTurnPlayer?.name ?? '...'}</strong> — desenhe setas para ajudar!
                </span>
              ) : (
                <span>
                  <BiIcon name="hourglass-split" /> Vez de{' '}
                  <strong>{activeTurnPlayer?.name ?? '...'}</strong> (
                  {roomState.turn === 'w' ? 'Time Brancas' : 'Time Pretas'})
                </span>
              )}
            </div>
          )}

          {roomState.status === 'playing' && roomState.config.modeId === 'fog-of-war' && (
            <div className="fog-active-banner">
              <span>
                <BiIcon name="cloud-fog2" fill /> <strong>Xadrez Neblina</strong> —{' '}
                {mySeat
                  ? 'você só vê casas alcançáveis pelas suas peças!'
                  : 'visão de espectador (sem neblina).'}
              </span>
            </div>
          )}

          {roomState.status === 'playing' && mySeat && (
            <div className="mobile-lock-bar">
              <span>
                <BiIcon
                  name={devicePrefs.boardScrollLock && !mobileLockPaused ? 'lock' : 'unlock'}
                  fill={devicePrefs.boardScrollLock && !mobileLockPaused}
                />{' '}
                {devicePrefs.boardScrollLock && !mobileLockPaused
                  ? 'Tela travada (zero missclick)'
                  : 'Tela livre para rolar'}
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-xs"
                onClick={() => {
                  if (!devicePrefs.boardScrollLock) {
                    const next = saveDevicePrefs({ ...devicePrefs, boardScrollLock: true });
                    setDevicePrefs(next);
                    setMobileLockPaused(false);
                  } else {
                    setMobileLockPaused((p) => !p);
                  }
                }}
              >
                <BiIcon
                  name={devicePrefs.boardScrollLock && !mobileLockPaused ? 'unlock' : 'lock'}
                  fill={!(devicePrefs.boardScrollLock && !mobileLockPaused)}
                />{' '}
                {devicePrefs.boardScrollLock && !mobileLockPaused ? 'Destravar' : 'Travar'}
              </button>
            </div>
          )}

          <div ref={boardStageRef} className="board-stage-eval-row">
            {showLiveEvalBar && (
              <div className="eval-bar-vertical">
                <div className="eval-bar-black" style={{ height: `${100 - whitePct}%` }} />
                <div className="eval-bar-white" style={{ height: `${whitePct}%` }} />
                <span className="eval-bar-score">
                  {activeEvalForBar ? formatEvalScore(activeEvalForBar.cp, activeEvalForBar.mate) : '...'}
                </span>
              </div>
            )}

            <div className="board-frame flex-1" style={{ position: 'relative' }}>
              <ChessBoard
                fen={boardFen}
                turn={getTurnFromFen(boardFen)}
                orientation={orientation}
                mySeat={
                  canSandbox
                    ? getTurnFromFen(boardFen)
                    : isTeamRelay &&
                        roomState.status === 'playing' &&
                        mySeat &&
                        roomState.turn === mySeat &&
                        !isMyRelayTurn
                      ? null
                      : mySeat
                }
                isPlaying={canSandbox ? true : roomState.status === 'playing'}
                viewOnly={false}
                drawMode={drawMode}
                drawLockAll={drawLockAll}
                sandboxMode={sandbox.isActive}
                confirmMove={devicePrefs.confirmMove}
                fogOfWarViewer={
                  roomState.status === 'playing' &&
                  roomState.config.modeId === 'fog-of-war' &&
                  !isReviewing &&
                  !sandbox.isActive
                    ? mySeat
                    : null
                }
                checkmatedKingSquare={
                  roomState.status === 'finished' &&
                  roomState.result?.reason === 'checkmate' &&
                  !isReviewing &&
                  !sandbox.isActive
                    ? getKingSquareInCheck(boardFen)
                    : null
                }
                lastMove={boardLastMove}
                pieceStyle={theme.pieceStyle}
                showCoords={theme.showCoords}
                showLegalGuides={theme.showLegalGuides}
                annotations={displayedAnnotations}
                selectedAnnotationColor={annotationColor}
                premoveQueue={canSandbox ? [] : premoveQueue}
                onPlayMove={(from, to, promo) => {
                  if (canSandbox) {
                    sandbox.playSandboxMove(from, to, promo);
                    return;
                  }
                  handlePlayMove(from, to, promo);
                }}
                onEnqueuePremove={handleEnqueuePremove}
                onClearPremoves={handleClearPremoves}
                onRightSquareClick={handleRightSquareClick}
                onDrawArrow={handleDrawArrow}
                onLeftBoardClick={handleLeftBoardClick}
                onToggleArrowLock={handleToggleArrowLock}
                onTruncateArrow={handleTruncateArrowById}
              />

              {roomState.status === 'finished' && roomState.result && showEndOverlay && (
                <GameEndOverlay
                  winner={roomState.result.winner}
                  reason={roomState.result.reason}
                  whiteName={roomState.seats.w?.name ?? 'Brancas'}
                  blackName={roomState.seats.b?.name ?? 'Pretas'}
                  onDismiss={() => setShowEndOverlay(false)}
                  onAnalyze={() => {
                    setShowEndOverlay(false);
                    setDesktopTab('match');
                    if (window.innerWidth <= 920) {
                      setMobileSheet('match');
                    } else {
                      window.setTimeout(
                        () => reviewAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
                        80
                      );
                    }
                  }}
                />
              )}
            </div>
          </div>

          {orientation !== 'side' && renderPlayerCard(bottomColor)}

          {/* Prominent Arrow / Marker Control Bar (Undo + Sequence Cut Chips + Big X Clear!) */}
          <AnnotationControlBar
            annotations={annotations}
            drawMode={drawMode}
            drawLockAll={drawLockAll}
            annotationColor={annotationColor}
            onSelectColor={setAnnotationColor}
            onToggleDrawLockAll={() => setDrawLockAll((v) => !v)}
            onExitDrawMode={() => setDrawMode(false)}
            onUndoAnnotation={() => setAnnotations((prev) => undoLastAnnotation(prev))}
            onTruncateArrowAt={(idx) =>
              setAnnotations((prev) => truncateArrowsFromIndex(prev, idx))
            }
            onClearAll={() => setAnnotations(clearAllAnnotations())}
          />

          {premoveQueue.length > 0 && !canSandbox && (
            <div className="premove-bar-inline stack-xs">
              <div className="row-wrap gap-xs align-center" style={{ justifyContent: 'space-between', width: '100%' }}>
                <span className="premove-pill">
                  ⚡ Pre-moves: {premoveQueue.length}/{MAX_PREMOVES}
                </span>
                <div className="row-wrap gap-xs">
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={handleUndoPremove}
                    title="Voltar último pre-move"
                  >
                    ↶ Voltar
                  </button>
                  <button
                    type="button"
                    className="btn-clear-annotations-big btn-clear-compact"
                    onClick={handleClearPremoves}
                    title="Cancelar todos os pre-moves"
                  >
                    <span className="big-x-glyph">✕</span>
                    <span>Cancelar</span>
                  </button>
                </div>
              </div>
              <div className="annotation-chips-row">
                {premoveQueue.map((pm, idx) => (
                  <button
                    key={`${pm.from}-${pm.to}-${idx}`}
                    type="button"
                    className="annotation-seq-chip premove-seq-chip"
                    onClick={() => handleTruncatePremoveAt(idx)}
                    title={`Remover pre-move ${idx + 1}' e todos acima (${idx + 1}' em diante)`}
                  >
                    <strong>{idx + 1}&apos;</strong>
                    <span>
                      {pm.from}→{pm.to}
                    </span>
                    <span className="annotation-chip-x">✕</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {roomState.status === 'finished' && roomState.result && (
            <div className="mobile-postgame-bar">
              <span>
                <BiIcon name={roomState.result.reason === 'checkmate' ? 'trophy' : 'flag'} fill />{' '}
                {roomState.result.reason === 'checkmate' ? 'XEQUE-MATE!' : 'Fim de jogo'}
              </span>
              <div className="row-wrap gap-xs">
                <button
                  type="button"
                  className="btn btn-primary btn-xs"
                  onClick={() => {
                    setDesktopTab('match');
                    if (window.innerWidth <= 920) setMobileSheet('match');
                    else reviewAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }}
                >
                  <BiIcon name="mortarboard" fill /> Análise
                </button>
                {mySeat && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={() => room.requestRematch(swapRematch)}
                  >
                    <BiIcon name="arrow-repeat" /> Revanche
                  </button>
                )}
              </div>
            </div>
          )}

          <nav className="mobile-action-dock" aria-label="Ações da mesa">
            <button
              type="button"
              className={`dock-btn ${mobileSheet === 'match' ? 'active' : ''}`}
              onClick={() => setMobileSheet((s) => (s === 'match' ? null : 'match'))}
            >
              <BiIcon name="grid-3x3-gap" fill={mobileSheet === 'match'} />
              <small>Mesa</small>
            </button>
            <button
              type="button"
              className={`dock-btn ${mobileSheet === 'emotes' ? 'active' : ''}`}
              onClick={() => setMobileSheet((s) => (s === 'emotes' ? null : 'emotes'))}
            >
              <BiIcon name="emoji-smile" fill={mobileSheet === 'emotes'} />
              <small>Memes</small>
            </button>
            <button
              type="button"
              className={`dock-btn ${mobileSheet === 'crowd' ? 'active' : ''}`}
              onClick={() => setMobileSheet((s) => (s === 'crowd' ? null : 'crowd'))}
            >
              <BiIcon name="megaphone" fill={mobileSheet === 'crowd'} />
              <small>Torcida ({roomState.spectators.length}/{MAX_SPECTATORS})</small>
            </button>
            <button
              type="button"
              className={`dock-btn ${drawMode ? 'active' : ''}`}
              onClick={() => setDrawMode((v) => !v)}
            >
              <BiIcon name="pencil" fill={drawMode} />
              <small>{drawMode ? 'Pronto' : 'Setas'}</small>
            </button>
            <button type="button" className="dock-btn" onClick={cycleOrientation}>
              <BiIcon name="arrow-repeat" />
              <small>{orientation === 'side' ? '90°' : 'Girar'}</small>
            </button>
          </nav>
        </section>

        <aside className="desktop-layered-sidebar stack-sm">
          <div className="sidebar-tabs">
            <button
              type="button"
              className={desktopTab === 'match' ? 'active' : ''}
              onClick={() => setDesktopTab('match')}
            >
              <BiIcon name="grid-3x3-gap" fill={desktopTab === 'match'} /> Mesa
            </button>
            <button
              type="button"
              className={desktopTab === 'emotes' ? 'active' : ''}
              onClick={() => setDesktopTab('emotes')}
            >
              <BiIcon name="emoji-smile" fill={desktopTab === 'emotes'} /> Memes
            </button>
            <button
              type="button"
              className={desktopTab === 'crowd' ? 'active' : ''}
              onClick={() => setDesktopTab('crowd')}
            >
              <BiIcon name="megaphone" fill={desktopTab === 'crowd'} /> ({roomState.spectators.length}/{MAX_SPECTATORS})
            </button>
            <button
              type="button"
              className={desktopTab === 'tools' ? 'active' : ''}
              onClick={() => setDesktopTab('tools')}
            >
              <BiIcon name="pencil" fill={desktopTab === 'tools'} /> Setas
            </button>
          </div>

          {renderLayerContent(desktopTab)}
        </aside>
      </main>

      {mobileSheet && (
        <div className="sheet-backdrop" onClick={() => setMobileSheet(null)}>
          <div className="bottom-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle-row">
              <div className="sheet-handle" />
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                onClick={() => setMobileSheet(null)}
                aria-label="Fechar painel"
              >
                ✕
              </button>
            </div>
            <div className="sheet-content">{renderLayerContent(mobileSheet)}</div>
          </div>
        </div>
      )}

      {showInviteModal && (
        <InviteModal
          roomId={roomState.roomId}
          roomName={roomState.roomName}
          hasPassword={roomState.hasPassword}
          onClose={() => setShowInviteModal(false)}
        />
      )}

      {showConfigModal && (
        <TimeConfigModal
          config={roomState.config}
          pieceStyle={theme.pieceStyle}
          onApply={(patch) => room.updateConfig(patch)}
          onClose={() => setShowConfigModal(false)}
        />
      )}

      {matchCardUrl && (
        <ShareCardModal
          title="Card da Partida"
          filename={`eleitochess-mesa-${roomState.roomId}.png`}
          dataUrl={matchCardUrl}
          onClose={() => setMatchCardUrl(null)}
        />
      )}
    </div>
  );
};
