import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clearAllAnnotations,
  clearTemporaryAnnotations,
  computeMaterialBalance,
  createEmptyAnnotations,
  formatClockDisplay,
  formatTimeControlLabel,
  getKingSquareInCheck,
  getModePreset,
  getTurnFromFen,
  handleArrowDraw,
  handleMarkerClick,
  KOTH_CENTER_SQUARES,
  lockPendingArrow,
  resolveStartFenForMode,
  toggleArrowLockById,
  togglePlayerFlip,
  truncateArrowsFromId,
  truncateArrowsFromIndex,
  tryApplyMove,
  undoLastAnnotation,
  type AnnotationColor,
  type AnnotationsState,
  type BoardArrow,
  type BoardOrientation,
  type Color,
  type GameEndReason,
  type GameModeId,
  type MoveRecord,
  type PieceSymbol,
  type RoomConfig,
  type TimeControlConfig,
} from '@eleitochess/shared';
import { ChessBoard } from '../board/ChessBoard.tsx';
import { ChessPieceSvg } from '../board/pieces.tsx';
import { AnnotationControlBar } from '../components/AnnotationControlBar.tsx';
import { BiIcon } from '../components/BiIcon.tsx';
import { GameEndOverlay } from '../components/GameEndOverlay.tsx';
import { SandboxBanner } from '../components/SandboxBanner.tsx';
import { ShareCardModal } from '../components/ShareCardModal.tsx';
import { useSandboxMoves } from '../hooks/useSandboxMoves.ts';
import {
  loadDevicePrefs,
  saveDevicePrefs,
  subscribeDevicePrefs,
  useMobileBoardScrollLock,
  useScreenWakeLock,
  type DevicePrefs,
} from '../lib/deviceUX.ts';
import { saveMatchToHistory } from '../lib/matchHistory.ts';
import { explainChessMove } from '../lib/moveExplainer.ts';
import { generateMatchCardDataUrl } from '../lib/shareCards.ts';
import { isSfxMuted, playChessSfx, setSfxMuted } from '../lib/sound.ts';
import {
  BOT_LEVELS,
  evalToWhitePercent,
  formatEvalScore,
  StockfishAnalyzer,
  type BotDifficulty,
  type StockfishEvaluation,
} from '../lib/stockfish.ts';
import type { EleitoTheme } from '../lib/themes.ts';
import { MatchReviewPanel } from './MatchReviewPanel.tsx';
import { StockfishPanel } from './StockfishPanel.tsx';
import { TimeConfigModal } from './TimeConfigModal.tsx';

export type OfflineKind = 'vs-bot' | 'pass-and-play';

interface LocalGameViewProps {
  kind: OfflineKind;
  playerName: string;
  initialConfig: RoomConfig;
  initialHumanColor?: Color;
  customTitle?: string;
  theme: EleitoTheme;
  onGoHome: () => void;
  onOpenThemes: () => void;
  onOpenHistory: (matchId?: string) => void;
  onOpenHelp: () => void;
}

const END_REASON_PT: Record<GameEndReason, string> = {
  checkmate: 'Xeque-mate',
  'king-of-the-hill': 'Rei da Colina!',
  timeout: 'Tempo esgotado',
  resign: 'Desistência',
  stalemate: 'Afogamento (empate)',
  threefold: 'Repetição tripla (empate)',
  insufficient: 'Material insuficiente (empate)',
  'fifty-move': 'Regra dos 50 lances',
  'draw-agreement': 'Empate por acordo',
};

function positionKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}

export const LocalGameView: React.FC<LocalGameViewProps> = ({
  kind,
  playerName,
  initialConfig,
  initialHumanColor = 'w',
  customTitle,
  theme,
  onGoHome,
  onOpenThemes,
  onOpenHistory,
  onOpenHelp,
}) => {
  const [config, setConfig] = useState<RoomConfig>(() => ({
    ...initialConfig,
    startFen: resolveStartFenForMode(initialConfig.modeId, initialConfig.startFen),
  }));

  // Bot & Pass-and-Play preferences
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('casual');
  const [humanColor, setHumanColor] = useState<Color>(initialHumanColor);
  const [showBotCoach, setShowBotCoach] = useState(true);
  const [botThinking, setBotThinking] = useState(false);
  const [lastBotExplanation, setLastBotExplanation] = useState<string | null>(null);
  const [autoFlipSolo, setAutoFlipSolo] = useState(false);
  const [faceToFacePieces, setFaceToFacePieces] = useState(false);

  // Match state
  const [fen, setFen] = useState<string>(config.startFen);
  const [moves, setMoves] = useState<MoveRecord[]>([]);
  const [result, setResult] = useState<{ winner: Color | 'draw'; reason: GameEndReason } | null>(
    null
  );
  const [whiteMs, setWhiteMs] = useState<number>(config.timeControl.initialMs);
  const [blackMs, setBlackMs] = useState<number>(config.timeControl.initialMs);
  const [orientation, setOrientation] = useState<BoardOrientation>(
    kind === 'vs-bot' && initialHumanColor === 'b' ? 'black' : 'white'
  );
  const [reviewPly, setReviewPly] = useState<number | null>(null);
  const [confirmResign, setConfirmResign] = useState(false);

  // Mobile ergonomic Draw Mode + annotations
  const [drawMode, setDrawMode] = useState(false);
  const [drawLockAll, setDrawLockAll] = useState(false);
  const [annotations, setAnnotations] = useState<AnnotationsState>(() => createEmptyAnnotations());
  const [annotationColor, setAnnotationColor] = useState<AnnotationColor>('red');
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [hideMoves, setHideMoves] = useState(false);
  const [showEndOverlay, setShowEndOverlay] = useState(false);
  const [matchCardUrl, setMatchCardUrl] = useState<string | null>(null);
  const reviewAnchorRef = useRef<HTMLDivElement | null>(null);
  const [devicePrefs, setDevicePrefs] = useState<DevicePrefs>(() => loadDevicePrefs());
  const [sfxMuted, setSfxMutedState] = useState(() => isSfxMuted());

  useEffect(() => subscribeDevicePrefs(setDevicePrefs), []);

  // Post-game Stockfish review directly on board
  const [sfEnabled, setSfEnabled] = useState(false);
  const [sfEval, setSfEval] = useState<StockfishEvaluation | null>(null);
  const [sfArrows, setSfArrows] = useState<BoardArrow[]>([]);
  const [reviewArrows, setReviewArrows] = useState<BoardArrow[]>([]);

  const botWorkerRef = useRef<StockfishAnalyzer | null>(null);
  const lastAlertSecRef = useRef<number | null>(null);
  const turn = getTurnFromFen(fen);
  const isPlaying = result === null;
  const botColor: Color = humanColor === 'w' ? 'b' : 'w';
  const [mobileLockPaused, setMobileLockPaused] = useState(false);
  const boardStageRef = useRef<HTMLDivElement | null>(null);

  useScreenWakeLock(isPlaying);
  useMobileBoardScrollLock(
    Boolean(
      isPlaying &&
        devicePrefs.boardScrollLock &&
        !mobileLockPaused &&
        !showConfigModal &&
        !showMoreMenu
    ),
    boardStageRef
  );

  useEffect(() => {
    return () => {
      botWorkerRef.current?.dispose();
      botWorkerRef.current = null;
    };
  }, []);

  const resetGame = useCallback(
    (nextCfg: RoomConfig = config, nextHumanColor: Color = humanColor) => {
      const startFen =
        nextCfg.modeId === 'chess960'
          ? resolveStartFenForMode('chess960')
          : nextCfg.modeId === 'custom'
            ? nextCfg.startFen
            : resolveStartFenForMode(nextCfg.modeId);
      const updated = { ...nextCfg, startFen };
      setConfig(updated);
      setFen(startFen);
      setMoves([]);
      setResult(null);
      setShowEndOverlay(false);
      setReviewPly(null);
      setSfEnabled(false);
      setSfEval(null);
      setSfArrows([]);
      setReviewArrows([]);
      setWhiteMs(updated.timeControl.initialMs);
      setBlackMs(updated.timeControl.initialMs);
      setLastBotExplanation(null);
      setBotThinking(false);
      setOrientation(kind === 'vs-bot' ? (nextHumanColor === 'b' ? 'black' : 'white') : 'white');
      playChessSfx('start');
    },
    [config, humanColor, kind]
  );

  // Local clock ticking (only after 1st move or during active play)
  useEffect(() => {
    if (!isPlaying || config.timeControl.unlimited || moves.length === 0) return;
    let lastTick = Date.now();
    const id = window.setInterval(() => {
      const now = Date.now();
      const delta = now - lastTick;
      lastTick = now;

      if (turn === 'w') {
        setWhiteMs((prev) => {
          const next = Math.max(0, prev - delta);
          if (next > 0 && next < 10_000) {
            const sec = Math.ceil(next / 1000);
            if (lastAlertSecRef.current !== sec && (sec === 10 || sec === 5 || sec <= 3)) {
              lastAlertSecRef.current = sec;
              playChessSfx('lowTime');
            }
          }
          if (next === 0) {
            setResult({ winner: 'b', reason: 'timeout' });
            playChessSfx('end');
          }
          return next;
        });
      } else {
        setBlackMs((prev) => {
          const next = Math.max(0, prev - delta);
          if (next > 0 && next < 10_000) {
            const sec = Math.ceil(next / 1000);
            if (lastAlertSecRef.current !== sec && (sec === 10 || sec === 5 || sec <= 3)) {
              lastAlertSecRef.current = sec;
              playChessSfx('lowTime');
            }
          }
          if (next === 0) {
            setResult({ winner: 'w', reason: 'timeout' });
            playChessSfx('end');
          }
          return next;
        });
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [isPlaying, config.timeControl.unlimited, moves.length, turn]);

  const executeMove = useCallback(
    (from: string, to: string, promotion?: Exclude<PieceSymbol, 'p' | 'k'>) => {
      if (!isPlaying) return null;
      const applied = tryApplyMove(fen, from, to, promotion);
      if (!applied) return null;

      if (!config.timeControl.unlimited && moves.length > 0) {
        if (applied.color === 'w') setWhiteMs((v) => v + config.timeControl.incrementMs);
        else setBlackMs((v) => v + config.timeControl.incrementMs);
      }

      const rec: MoveRecord = {
        ply: moves.length + 1,
        from: applied.from,
        to: applied.to,
        san: applied.san,
        color: applied.color,
        piece: applied.piece,
        captured: applied.captured,
        promotion: applied.promotion,
        fenAfter: applied.fenAfter,
        timestamp: Date.now(),
      };
      const nextMoves = [...moves, rec];
      setMoves(nextMoves);
      setFen(applied.fenAfter);
      setReviewPly(null);
      setAnnotations((prev) => clearTemporaryAnnotations(prev));
      lastAlertSecRef.current = null;

      // Audio feedback
      if (applied.san.includes('+') || applied.san.includes('#')) playChessSfx('check');
      else if (applied.san.startsWith('O-O')) playChessSfx('castle');
      else if (applied.captured) playChessSfx('capture');
      else playChessSfx('move');

      // Check end conditions: KOTH, Checkmate/Stalemate/50-move/Insuff, Threefold
      let end: { winner: Color | 'draw'; reason: GameEndReason } | null = null;
      if (
        config.modeId === 'king-of-the-hill' &&
        applied.piece === 'k' &&
        KOTH_CENTER_SQUARES.has(applied.to)
      ) {
        end = { winner: applied.color, reason: 'king-of-the-hill' };
      } else if (applied.gameEnd) {
        end = applied.gameEnd;
      } else if (nextMoves.length >= 4) {
        const latestKey = positionKey(applied.fenAfter);
        let count = positionKey(config.startFen) === latestKey ? 1 : 0;
        for (const m of nextMoves) {
          if (positionKey(m.fenAfter) === latestKey) count++;
        }
        if (count >= 3) end = { winner: 'draw', reason: 'threefold' };
      }

      if (end) {
        setResult(end);
        setShowEndOverlay(true);
        const iWon = kind === 'vs-bot' && end.winner === humanColor;
        const iLost = kind === 'vs-bot' && end.winner !== 'draw' && end.winner !== humanColor;
        if (end.reason === 'checkmate') {
          playChessSfx('checkmate');
          window.setTimeout(() => {
            playChessSfx(iWon ? 'victory' : iLost ? 'defeat' : 'victory');
          }, 230);
        } else {
          playChessSfx(iWon ? 'victory' : iLost ? 'defeat' : 'end');
        }

        const botInfo = BOT_LEVELS.find((b) => b.id === botDifficulty)!;
        const wName =
          kind === 'vs-bot'
            ? humanColor === 'w'
              ? playerName
              : `Bot ${botInfo.label}`
            : `${playerName} (Brancas)`;
        const bName =
          kind === 'vs-bot'
            ? humanColor === 'b'
              ? playerName
              : `Bot ${botInfo.label}`
            : 'Amigo (Pretas)';

        saveMatchToHistory({
          id: `local-${Date.now()}`,
          roomId: kind === 'vs-bot' ? 'BOT00' : 'SOLO0',
          roomName: kind === 'vs-bot' ? `vs Bot (${botInfo.label})` : '2 no Mesmo Celular',
          playedAt: Date.now(),
          whiteName: wName,
          blackName: bName,
          myColor: kind === 'vs-bot' ? humanColor : null,
          winner: end.winner,
          reason: end.reason,
          modeId: config.modeId,
          timeLabel: formatTimeControlLabel(config.timeControl),
          startFen: config.startFen,
          moves: nextMoves,
        });
      } else if (kind === 'pass-and-play' && autoFlipSolo && orientation !== 'side') {
        const nextTurn = getTurnFromFen(applied.fenAfter);
        setOrientation(nextTurn === 'w' ? 'white' : 'black');
      }

      return applied;
    },
    [isPlaying, fen, moves, config, kind, humanColor, botDifficulty, playerName, autoFlipSolo, orientation]
  );

  // Trigger Stockfish Bot when it's Bot's turn
  useEffect(() => {
    if (kind !== 'vs-bot' || !isPlaying || turn !== botColor) return;

    setBotThinking(true);
    const snapshotFen = fen;
    const delayTimer = window.setTimeout(() => {
      if (!botWorkerRef.current) {
        botWorkerRef.current = new StockfishAnalyzer();
      }
      botWorkerRef.current.computeBotMove(snapshotFen, botDifficulty, (res) => {
        setBotThinking(false);
        if (!res) return;
        const explanation = explainChessMove(snapshotFen, res.from, res.to, res.promotion, res.pv);
        setLastBotExplanation(explanation);
        executeMove(res.from, res.to, res.promotion);
      });
    }, 320);

    return () => window.clearTimeout(delayTimer);
  }, [kind, isPlaying, turn, botColor, fen, botDifficulty, executeMove]);

  const handleUndo = () => {
    if (moves.length === 0 || botThinking) return;
    // In vs-bot, undo 2 plies (bot's move + human's move) when possible so it's human's turn again!
    const stepsBack = kind === 'vs-bot' && turn === humanColor && moves.length >= 2 ? 2 : 1;
    const nextMoves = moves.slice(0, Math.max(0, moves.length - stepsBack));
    const prevFen =
      nextMoves.length > 0 ? nextMoves[nextMoves.length - 1].fenAfter : config.startFen;
    setMoves(nextMoves);
    setFen(prevFen);
    setResult(null);
    setReviewPly(null);
    setLastBotExplanation(null);
    if (kind === 'pass-and-play' && autoFlipSolo && orientation !== 'side') {
      setOrientation(getTurnFromFen(prevFen) === 'w' ? 'white' : 'black');
    }
  };

  const handleResignLocal = () => {
    if (!isPlaying) return;
    if (!confirmResign) {
      setConfirmResign(true);
      window.setTimeout(() => setConfirmResign(false), 3500);
      return;
    }
    setConfirmResign(false);
    const resigningSide: Color = kind === 'vs-bot' ? humanColor : turn;
    const winner: Color = resigningSide === 'w' ? 'b' : 'w';
    const end = { winner, reason: 'resign' as GameEndReason };
    setResult(end);
    setShowEndOverlay(true);
    playChessSfx(kind === 'vs-bot' ? 'defeat' : 'end');

    const botInfo = BOT_LEVELS.find((b) => b.id === botDifficulty)!;
    const wName =
      kind === 'vs-bot'
        ? humanColor === 'w'
          ? playerName
          : `Bot ${botInfo.label}`
        : `${playerName} (Brancas)`;
    const bName =
      kind === 'vs-bot'
        ? humanColor === 'b'
          ? playerName
          : `Bot ${botInfo.label}`
        : 'Amigo (Pretas)';

    if (moves.length > 0) {
      saveMatchToHistory({
        id: `local-${Date.now()}`,
        roomId: kind === 'vs-bot' ? 'BOT00' : 'SOLO0',
        roomName:
          customTitle ??
          (kind === 'vs-bot' ? `vs Bot (${botInfo.label})` : '2 no Mesmo Celular'),
        playedAt: Date.now(),
        whiteName: wName,
        blackName: bName,
        myColor: kind === 'vs-bot' ? humanColor : null,
        winner: end.winner,
        reason: end.reason,
        modeId: config.modeId,
        timeLabel: formatTimeControlLabel(config.timeControl),
        startFen: config.startFen,
        moves,
      });
    }
  };

  const isReviewing = reviewPly !== null && reviewPly < moves.length;
  const canSandbox = Boolean(isReviewing || !isPlaying);
  const historyBaseFen = isReviewing
    ? reviewPly === 0
      ? config.startFen
      : moves[reviewPly! - 1]?.fenAfter ?? fen
    : fen;

  const sandbox = useSandboxMoves(canSandbox ? historyBaseFen : null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'Escape' && sandbox.isActive) {
        sandbox.exitSandbox();
        return;
      }
      if (moves.length === 0) return;
      if (e.key === 'ArrowLeft') {
        if (!sandbox.stepSandboxBack()) {
          setReviewPly((cur) => Math.max(0, (cur ?? moves.length) - 1));
        }
      } else if (e.key === 'ArrowRight') {
        if (!sandbox.stepSandboxForward()) {
          setReviewPly((cur) => {
            if (cur === null) return null;
            return cur + 1 >= moves.length ? null : cur + 1;
          });
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    moves.length,
    sandbox.isActive,
    sandbox.exitSandbox,
    sandbox.stepSandboxBack,
    sandbox.stepSandboxForward,
  ]);

  const activeFen =
    canSandbox && sandbox.isActive && sandbox.activeFen
      ? sandbox.activeFen
      : historyBaseFen;

  const activeLastMove =
    canSandbox && sandbox.isActive
      ? sandbox.activeLastMove
      : isReviewing
        ? reviewPly === 0
          ? null
          : moves[reviewPly! - 1]
            ? { from: moves[reviewPly! - 1].from, to: moves[reviewPly! - 1].to }
            : null
        : moves.length > 0
          ? { from: moves[moves.length - 1].from, to: moves[moves.length - 1].to }
          : null;

  const material = useMemo(
    () => computeMaterialBalance(activeFen, config.startFen),
    [activeFen, config.startFen]
  );

  const displayedAnnotations: AnnotationsState = useMemo(() => {
    const engineArrows =
      sfEnabled && sfArrows.length > 0
        ? sfArrows
        : !isPlaying && !sandbox.isActive && reviewArrows.length > 0
          ? reviewArrows
          : [];
    if (engineArrows.length > 0) {
      return { ...annotations, arrows: [...engineArrows, ...annotations.arrows] };
    }
    return annotations;
  }, [annotations, sfEnabled, sfArrows, isPlaying, sandbox.isActive, reviewArrows]);

  const botLabel = BOT_LEVELS.find((b) => b.id === botDifficulty)!;
  const whiteLabel =
    kind === 'vs-bot'
      ? humanColor === 'w'
        ? `${playerName} (Você)`
        : `Bot ${botLabel.label}`
      : 'Jogador Brancas';
  const blackLabel =
    kind === 'vs-bot'
      ? humanColor === 'b'
        ? `${playerName} (Você)`
        : `Bot ${botLabel.label}`
      : 'Jogador Pretas';

  const topColor: Color = orientation === 'black' ? 'w' : 'b';
  const bottomColor: Color = orientation === 'black' ? 'b' : 'w';
  const mySeatForBoard: Color | null = canSandbox
    ? getTurnFromFen(activeFen)
    : kind === 'pass-and-play'
      ? turn
      : humanColor;

  const renderLocalPlayerCard = (color: Color) => {
    const isTurn = isPlaying && turn === color;
    const ms = color === 'w' ? whiteMs : blackMs;
    const isLow = !config.timeControl.unlimited && ms > 0 && ms < 10_000 && isPlaying;
    const isCrit = isLow && isTurn;
    const cap = color === 'w' ? material.capturedByWhite : material.capturedByBlack;
    const adv = color === 'w' ? Math.max(0, material.materialDiff) : Math.max(0, -material.materialDiff);

    return (
      <div className={`player-bar ${isTurn ? 'is-active-turn' : ''} ${isCrit ? 'is-low-time-bar' : ''}`}>
        <div className="player-bar-left">
          <span className={`seat-dot ${color === 'w' ? 'seat-dot-w' : 'seat-dot-b'}`} />
          <div className="player-meta">
            <strong>
              {color === 'w' ? whiteLabel : blackLabel}
              {kind === 'vs-bot' && color === botColor && botThinking ? ' · pensando...' : ''}
            </strong>
            <div className="captured-strip">
              {cap.slice(0, 10).map((sym, i) => (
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
          </div>
        </div>
        <div
          className={`clock-box ${isTurn ? 'ticking' : ''} ${isLow ? 'low-time' : ''} ${
            isCrit ? 'low-time-shake' : ''
          }`}
        >
          {config.timeControl.unlimited ? '∞' : formatClockDisplay(ms)}
        </div>
      </div>
    );
  };

  const whitePct = sfEval ? evalToWhitePercent(sfEval) : 50;

  return (
    <div className={`table-shell ${sandbox.isActive ? 'sandbox-table-tint' : ''}`}>
      <header className="topbar topbar-compact">
        <div className="topbar-left-tight">
          <button type="button" className="icon-btn icon-btn-sm" onClick={onGoHome} aria-label="Início">
            ←
          </button>
          <span className="room-code-pill">
            {customTitle
              ? `🏁 ${customTitle}`
              : kind === 'vs-bot'
                ? `🤖 ${botLabel.label}`
                : '📱 2 no Celular'}
          </span>
          <span className="room-meta-inline hide-xs">
            {formatTimeControlLabel(config.timeControl)} ·{' '}
            {config.modeId === 'custom' ? 'Personalizado' : getModePreset(config.modeId).shortLabel}
          </span>
        </div>

        <div className="topbar-actions" style={{ position: 'relative' }}>
          <button
            type="button"
            className="btn btn-secondary btn-xs"
            onClick={() => setShowConfigModal(true)}
          >
            <BiIcon name="sliders" /> <span className="hide-xs">Modo &amp; Tempo</span>
          </button>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            onClick={() => setShowMoreMenu((v) => !v)}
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
                  <BiIcon name="clock-history" /> Histórico &amp; Replay
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    onOpenHelp();
                  }}
                >
                  <BiIcon name="question-circle" /> Guia Rápido
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !sfxMuted;
                    setSfxMutedState(next);
                    setSfxMuted(next);
                    setShowMoreMenu(false);
                  }}
                >
                  <BiIcon name={sfxMuted ? 'volume-up' : 'volume-mute'} fill={!sfxMuted} />{' '}
                  {sfxMuted ? 'Ativar sons' : 'Mutar sons'}
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      <main className="arena-layout-clean">
        <section className="board-column">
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
                🔍 Lance {reviewPly}/{moves.length} ·{' '}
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
                Voltar ao atual
              </button>
            </div>
          )}

          {orientation === 'side' ? (
            <div className="side-view-bars">
              {renderLocalPlayerCard('w')}
              {renderLocalPlayerCard('b')}
            </div>
          ) : (
            renderLocalPlayerCard(topColor)
          )}

          {isPlaying && config.modeId === 'fog-of-war' && (
            <div className="fog-active-banner">
              <span>
                <BiIcon name="cloud-fog2" fill /> <strong>Xadrez Neblina</strong> — você só vê casas
                alcançáveis pelas suas peças!
              </span>
            </div>
          )}

          {isPlaying && (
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
            {sfEnabled && !isPlaying && (
              <div className="eval-bar-vertical">
                <div className="eval-bar-black" style={{ height: `${100 - whitePct}%` }} />
                <div className="eval-bar-white" style={{ height: `${whitePct}%` }} />
                <span className="eval-bar-score">
                  {sfEval ? formatEvalScore(sfEval.cp, sfEval.mate) : '...'}
                </span>
              </div>
            )}

            <div className="board-frame flex-1" style={{ position: 'relative' }}>
              <ChessBoard
                fen={activeFen}
                turn={getTurnFromFen(activeFen)}
                orientation={orientation}
                mySeat={mySeatForBoard}
                isPlaying={canSandbox ? true : isPlaying}
                viewOnly={false}
                drawMode={drawMode}
                drawLockAll={drawLockAll}
                sandboxMode={sandbox.isActive}
                flipTopPieces={
                  kind === 'pass-and-play' &&
                  orientation !== 'side' &&
                  (autoFlipSolo || faceToFacePieces)
                }
                confirmMove={devicePrefs.confirmMove}
                fogOfWarViewer={
                  isPlaying &&
                  config.modeId === 'fog-of-war' &&
                  !isReviewing &&
                  !sandbox.isActive
                    ? kind === 'vs-bot'
                      ? humanColor
                      : turn
                    : null
                }
                checkmatedKingSquare={
                  result?.reason === 'checkmate' && !isReviewing && !sandbox.isActive
                    ? getKingSquareInCheck(activeFen)
                    : null
                }
                lastMove={activeLastMove}
                pieceStyle={theme.pieceStyle}
                showCoords={theme.showCoords}
                showLegalGuides={theme.showLegalGuides}
                annotations={displayedAnnotations}
                selectedAnnotationColor={annotationColor}
                premoveQueue={[]}
                onPlayMove={(from, to, promo) => {
                  if (canSandbox) {
                    sandbox.playSandboxMove(from, to, promo);
                    return;
                  }
                  executeMove(from, to, promo);
                }}
                onEnqueuePremove={() => undefined}
                onClearPremoves={() => undefined}
                onRightSquareClick={(sq, col) =>
                  setAnnotations((prev) => handleMarkerClick(prev, sq, col, Date.now()).state)
                }
                onDrawArrow={(from, to, col, lock) =>
                  setAnnotations((prev) =>
                    handleArrowDraw(prev, from, to, col, Date.now(), lock).state
                  )
                }
                onLeftBoardClick={() => {
                  let locked = false;
                  setAnnotations((prev) => {
                    const attempt = lockPendingArrow(prev);
                    if (attempt.locked) {
                      locked = true;
                      return attempt.state;
                    }
                    return clearTemporaryAnnotations(prev);
                  });
                  return locked;
                }}
                onToggleArrowLock={(id) =>
                  setAnnotations((prev) => toggleArrowLockById(prev, id))
                }
                onTruncateArrow={(id) =>
                  setAnnotations((prev) => truncateArrowsFromId(prev, id))
                }
              />

              {result && showEndOverlay && (
                <GameEndOverlay
                  winner={result.winner}
                  reason={result.reason}
                  whiteName={whiteLabel}
                  blackName={blackLabel}
                  onDismiss={() => setShowEndOverlay(false)}
                  onAnalyze={() => {
                    setShowEndOverlay(false);
                    window.setTimeout(
                      () => reviewAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
                      80
                    );
                  }}
                />
              )}
            </div>
          </div>

          {orientation !== 'side' && renderLocalPlayerCard(bottomColor)}

          {/* Prominent Arrow / Marker Control Bar (Undo + Cut-Upwards Chips + Big Red X!) */}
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

          {/* Compact Bottom Bar for Offline Play */}
          <div className="board-toolbar panel-card">
            <button
              type="button"
              className="btn btn-secondary btn-xs"
              disabled={moves.length === 0 || botThinking}
              onClick={handleUndo}
            >
              <BiIcon name="arrow-counterclockwise" /> Voltar
            </button>
            <button
              type="button"
              className={`btn btn-xs ${drawMode ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setDrawMode((v) => !v)}
            >
              <BiIcon name="pencil" fill={drawMode} /> {drawMode ? 'Desenhando' : 'Setas'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-xs"
              onClick={() =>
                setOrientation((o) =>
                  kind === 'pass-and-play'
                    ? o === 'white'
                      ? 'black'
                      : o === 'black'
                        ? 'side'
                        : 'white'
                    : togglePlayerFlip(o)
                )
              }
            >
              <BiIcon name="arrow-repeat" /> {orientation === 'side' ? '90°' : 'Girar'}
            </button>
            {isPlaying && (
              <button
                type="button"
                className="btn btn-danger-ghost btn-xs"
                onClick={handleResignLocal}
                title="Desistir da partida e liberar a Análise Completa"
              >
                <BiIcon name={confirmResign ? 'exclamation-triangle' : 'flag'} fill={confirmResign} />{' '}
                {confirmResign ? 'Confirmar?' : 'Desistir'}
              </button>
            )}
            <button type="button" className="btn btn-primary btn-xs" onClick={() => resetGame()}>
              🔁 Nova
            </button>
          </div>
        </section>

        {/* Side Controls & Post-Game Stockfish Review */}
        <aside className="stack-sm">
          {kind === 'vs-bot' && (
            <div className="panel-card stack-sm">
              <h3>🤖 Nível do Bot Stockfish</h3>
              <div className="mode-grid">
                {BOT_LEVELS.map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    className={`chip-btn chip-xs ${botDifficulty === lvl.id ? 'active' : ''}`}
                    onClick={() => setBotDifficulty(lvl.id)}
                  >
                    <strong>{lvl.label}</strong>
                    <small>{lvl.elo}</small>
                  </button>
                ))}
              </div>
              <div className="row-wrap gap-xs align-center">
                <button
                  type="button"
                  className={`chip-btn chip-xs flex-1 ${humanColor === 'w' ? 'active' : ''}`}
                  onClick={() => {
                    setHumanColor('w');
                    resetGame(config, 'w');
                  }}
                >
                  ⬜ Jogar Brancas
                </button>
                <button
                  type="button"
                  className={`chip-btn chip-xs flex-1 ${humanColor === 'b' ? 'active' : ''}`}
                  onClick={() => {
                    setHumanColor('b');
                    resetGame(config, 'b');
                  }}
                >
                  ⬛ Jogar Pretas
                </button>
              </div>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={showBotCoach}
                  onChange={(e) => setShowBotCoach(e.target.checked)}
                />
                <span>💬 Bot explica o porquê de cada lance</span>
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={devicePrefs.confirmMove}
                  onChange={(e) =>
                    setDevicePrefs(saveDevicePrefs({ ...devicePrefs, confirmMove: e.target.checked }))
                  }
                />
                <span>🛡️ Modo Anti-Missclick (confirmar lance)</span>
              </label>
            </div>
          )}

          {kind === 'pass-and-play' && (
            <div className="panel-card stack-sm">
              <h3>📱 2 Jogadores no Mesmo Celular</h3>
              <label className="checkbox-card">
                <input
                  type="checkbox"
                  checked={autoFlipSolo}
                  onChange={(e) => setAutoFlipSolo(e.target.checked)}
                />
                <span>🔄 Rodar tela a cada lance (peças do rival de cabeça p/ baixo)</span>
              </label>
              <label className="checkbox-card">
                <input
                  type="checkbox"
                  checked={autoFlipSolo || faceToFacePieces}
                  disabled={autoFlipSolo}
                  onChange={(e) => setFaceToFacePieces(e.target.checked)}
                />
                <span>🙃 Peças do adversário 180° (mesa cara a cara sem girar tela)</span>
              </label>
              <label className="checkbox-card">
                <input
                  type="checkbox"
                  checked={devicePrefs.confirmMove}
                  onChange={(e) =>
                    setDevicePrefs(saveDevicePrefs({ ...devicePrefs, confirmMove: e.target.checked }))
                  }
                />
                <span>🛡️ Modo Anti-Missclick (confirmar lance)</span>
              </label>
              <button
                type="button"
                className="btn btn-secondary btn-xs"
                onClick={() => setOrientation((o) => (o === 'side' ? 'white' : 'side'))}
              >
                {orientation === 'side' ? '📐 Voltar para vista normal' : '📐 Modo Mesa Lateral 90° (lado a lado)'}
              </button>
            </div>
          )}

          {result && (
            <div className="panel-card finish-banner stack-sm">
              <div className="finish-headline">
                <span className="finish-trophy">{result.winner === 'draw' ? '🤝' : '👑'}</span>
                <div>
                  <strong>
                    {result.winner === 'draw'
                      ? 'Empate!'
                      : result.winner === 'w'
                        ? 'Brancas venceram!'
                        : 'Pretas venceram!'}
                  </strong>
                  <div className="muted-text text-sm">{END_REASON_PT[result.reason]}</div>
                </div>
              </div>

              {/* Direct Post-Game Step Controls + Deep Stockfish right on board! */}
              <div className="row-wrap gap-xs">
                <button type="button" className="btn btn-secondary btn-xs" onClick={() => setReviewPly(0)}>
                  ⏮
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-xs flex-1"
                  onClick={() => setReviewPly((c) => Math.max(0, (c ?? moves.length) - 1))}
                >
                  ◀ Voltar lance
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-xs flex-1"
                  onClick={() =>
                    setReviewPly((c) => {
                      if (c === null) return null;
                      return c + 1 >= moves.length ? null : c + 1;
                    })
                  }
                >
                  Avançar ▶
                </button>
                <button type="button" className="btn btn-secondary btn-xs" onClick={() => setReviewPly(null)}>
                  ⏭
                </button>
              </div>

              <StockfishPanel
                fen={activeFen}
                enabled={sfEnabled}
                onToggleEnabled={() => setSfEnabled((v) => !v)}
                onEvalChange={(ev, arrows) => {
                  setSfEval(ev);
                  setSfArrows(arrows);
                }}
              />

              <div ref={reviewAnchorRef}>
                <MatchReviewPanel
                  startFen={config.startFen}
                  moves={moves}
                  currentPly={reviewPly ?? moves.length}
                  whiteName={whiteLabel}
                  blackName={blackLabel}
                  onJumpToPly={(ply) => {
                    sandbox.exitSandbox();
                    setReviewPly(ply === moves.length ? null : ply);
                  }}
                  onReviewArrowsChange={setReviewArrows}
                />
              </div>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  const lastM = moves[moves.length - 1];
                  setMatchCardUrl(
                    generateMatchCardDataUrl({
                      roomId: kind === 'vs-bot' ? 'BOT00' : 'SOLO0',
                      whiteName: whiteLabel,
                      blackName: blackLabel,
                      winner: result.winner,
                      reason: result.reason,
                      modeId: config.modeId,
                      timeLabel: formatTimeControlLabel(config.timeControl),
                      totalMoves: moves.length,
                      finalFen: fen,
                      lastMove: lastM ? { from: lastM.from, to: lastM.to } : null,
                    })
                  );
                }}
              >
                📸 Gerar Card da Partida
              </button>

              <div className="row-wrap gap-xs">
                <button type="button" className="btn btn-primary btn-sm flex-1" onClick={() => resetGame()}>
                  🔁 Jogar de Novo
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm flex-1"
                  onClick={() => setShowConfigModal(true)}
                >
                  ⚙️ Mudar Modo
                </button>
              </div>
            </div>
          )}

          {moves.length > 0 && (
            <div className="panel-card stack-xs">
              <div className="moves-scrubber-bar">
                <span className="muted-text text-sm">Lances ({moves.length})</span>
                <div className="row-wrap gap-xs align-center">
                  {!hideMoves && (
                    <>
                      <button type="button" className="btn btn-ghost btn-xs" onClick={() => setReviewPly(0)}>
                        ⏮
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() => setReviewPly((c) => Math.max(0, (c ?? moves.length) - 1))}
                      >
                        ◀
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() =>
                          setReviewPly((c) => (c === null ? null : c + 1 >= moves.length ? null : c + 1))
                        }
                      >
                        ▶
                      </button>
                      <button type="button" className="btn btn-ghost btn-xs" onClick={() => setReviewPly(null)}>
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
                <div className="replay-moves-strip">
                  {moves.map((m, i) => (
                    <button
                      key={m.ply}
                      type="button"
                      className={`move-chip ${(reviewPly ?? moves.length) === i + 1 ? 'active' : ''}`}
                      onClick={() => setReviewPly(i + 1 === moves.length ? null : i + 1)}
                    >
                      {i % 2 === 0 ? `${Math.floor(i / 2) + 1}. ` : ''}
                      {m.san}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Bot Coach Explanation placed below moves so the board never shifts */}
          {kind === 'vs-bot' && showBotCoach && lastBotExplanation && (
            <div className="bot-coach-bubble">
              <span className="bot-coach-icon">🧠</span>
              <div>
                <small className="muted-text">Por que o Bot jogou isso:</small>
                <div className="bot-coach-text">{lastBotExplanation}</div>
              </div>
            </div>
          )}
        </aside>
      </main>

      {showConfigModal && (
        <TimeConfigModal
          config={config}
          pieceStyle={theme.pieceStyle}
          showAntiErrorNotice={false}
          showKingOfTableOption={false}
          onApply={(patch: {
            timeControl: TimeControlConfig;
            modeId: GameModeId;
            customFen?: string;
          }) => {
            const nextCfg: RoomConfig = {
              timeControl: patch.timeControl,
              modeId: patch.modeId,
              startFen: patch.customFen ?? resolveStartFenForMode(patch.modeId),
            };
            resetGame(nextCfg);
          }}
          onClose={() => setShowConfigModal(false)}
        />
      )}

      {matchCardUrl && (
        <ShareCardModal
          title="Card da Partida"
          filename={`eleitochess-${kind}.png`}
          dataUrl={matchCardUrl}
          onClose={() => setMatchCardUrl(null)}
        />
      )}
    </div>
  );
};
