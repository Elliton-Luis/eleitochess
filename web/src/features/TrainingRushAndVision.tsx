import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CLASSIC_FEN,
  createEmptyAnnotations,
  getBoardPieces,
  getOrderedSquares,
  getTurnFromFen,
  isLightSquare,
  tryApplyMove,
  type Color,
  type PieceSymbol,
} from '@eleitochess/shared';
import { ChessBoard } from '../board/ChessBoard.tsx';
import { ChessPieceSvg } from '../board/pieces.tsx';
import { BiIcon } from '../components/BiIcon.tsx';
import {
  AI_OPENING_IDEA_CHIPS,
  AI_PUZZLE_IDEA_CHIPS,
  buildAiOpeningPackPrompt,
  buildAiPuzzlePackPrompt,
  deleteAiOpening,
  deleteAiPuzzle,
  downloadRushRecordCardPng,
  HANGING_RADAR_PUZZLES,
  loadRushRecords,
  loadVisionRecords,
  parseAndValidateAiOpeningPack,
  parseAndValidateAiPuzzlePack,
  SAMPLE_AI_OPENING_PACK_JSON,
  SAMPLE_AI_PUZZLE_PACK_JSON,
  saveAiOpening,
  saveAiPuzzles,
  saveRushRecord,
  saveVisionRecord,
} from '../lib/aiTrainingPacks.ts';
import { triggerHaptic } from '../lib/deviceUX.ts';
import { getSavedPlayerName } from '../lib/localStats.ts';
import { playChessSfx } from '../lib/sound.ts';
import type { EleitoTheme } from '../lib/themes.ts';
import type { ChessPuzzle, OpeningLesson } from '../lib/trainingData.ts';

const NOOP = () => undefined;
const NOOP_FALSE = () => false;

function shufflePool<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// =========================================================================
// 1. ⚡ PUZZLE RUSH (3-Min Sprint OR Survival — 3 Lives ❤️❤️❤️ + Record PNG)
// =========================================================================

interface PuzzleRushPanelProps {
  theme: EleitoTheme;
  pool: ChessPuzzle[];
}

export const PuzzleRushPanel: React.FC<PuzzleRushPanelProps> = ({ theme, pool }) => {
  const [mode, setMode] = useState<'3min' | 'survival'>('3min');
  const [phase, setPhase] = useState<'idle' | 'running' | 'finished'>('idle');
  const [timeLeftSec, setTimeLeftSec] = useState(180);
  const [lives, setLives] = useState(3);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [records, setRecords] = useState(() => loadRushRecords());
  const [queue, setQueue] = useState<ChessPuzzle[]>([]);
  const [qIdx, setQIdx] = useState(0);

  const [fen, setFen] = useState(CLASSIC_FEN);
  const [stepIdx, setStepIdx] = useState(0);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [flash, setFlash] = useState<'ok' | 'bad' | null>(null);

  const replyTimerRef = useRef<number | null>(null);
  const activePuzzle = queue[qIdx % Math.max(1, queue.length)] ?? pool[0];

  const loadPuzzleAt = useCallback((p: ChessPuzzle) => {
    if (replyTimerRef.current !== null) window.clearTimeout(replyTimerRef.current);
    setFen(p.fen);
    setStepIdx(0);
    setLastMove(null);
  }, []);

  const finishRun = useCallback(
    (finalScore: number, runMode: '3min' | 'survival') => {
      if (replyTimerRef.current !== null) window.clearTimeout(replyTimerRef.current);
      setPhase('finished');
      const nextRec = saveRushRecord(runMode, finalScore);
      setRecords(nextRec);
      playChessSfx(finalScore > 0 ? 'victory' : 'defeat');
      triggerHaptic('end');
    },
    []
  );

  const startRun = (selectedMode: '3min' | 'survival') => {
    const shuffled = shufflePool(pool);
    setMode(selectedMode);
    setQueue(shuffled);
    setQIdx(0);
    setTimeLeftSec(180);
    setLives(3);
    setScore(0);
    setCombo(0);
    setMaxCombo(0);
    setFlash(null);
    setPhase('running');
    if (shuffled[0]) loadPuzzleAt(shuffled[0]);
  };

  useEffect(() => {
    if (phase !== 'running' || mode !== '3min') return;
    const id = window.setInterval(() => {
      setTimeLeftSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        if (prev <= 11) playChessSfx('lowTime');
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, mode]);

  useEffect(() => {
    if (phase === 'running' && mode === '3min' && timeLeftSec === 0) {
      finishRun(score, mode);
    }
  }, [phase, mode, timeLeftSec, score, finishRun]);

  useEffect(() => {
    return () => {
      if (replyTimerRef.current !== null) window.clearTimeout(replyTimerRef.current);
    };
  }, []);

  const advanceNextPuzzle = useCallback(
    (nextIndex: number) => {
      const nextList =
        nextIndex >= queue.length ? shufflePool(pool) : queue;
      if (nextIndex >= queue.length) {
        setQueue(nextList);
        setQIdx(0);
        if (nextList[0]) loadPuzzleAt(nextList[0]);
      } else {
        setQIdx(nextIndex);
        if (nextList[nextIndex]) loadPuzzleAt(nextList[nextIndex]);
      }
    },
    [queue, pool, loadPuzzleAt]
  );

  const handleRushMove = (
    from: string,
    to: string,
    promotion?: Exclude<PieceSymbol, 'p' | 'k'>
  ) => {
    if (phase !== 'running' || !activePuzzle) return;
    const expected = activePuzzle.solution[stepIdx];
    const applied = tryApplyMove(fen, from, to, promotion);
    if (!applied) return;

    const uci = `${applied.from}${applied.to}${applied.promotion ?? ''}`;
    const isInstantMate = applied.gameEnd?.reason === 'checkmate';
    const isCorrect =
      uci === expected ||
      uci.slice(0, 4) === expected?.slice(0, 4) ||
      (isInstantMate && stepIdx === activePuzzle.solution.length - 1);

    if (!isCorrect) {
      playChessSfx('defeat');
      triggerHaptic('check');
      setFlash('bad');
      setCombo(0);
      window.setTimeout(() => setFlash(null), 420);
      const nextLives = lives - 1;
      setLives(nextLives);
      if (nextLives <= 0) {
        finishRun(score, mode);
      } else {
        advanceNextPuzzle(qIdx + 1);
      }
      return;
    }

    setFen(applied.fenAfter);
    setLastMove({ from: applied.from, to: applied.to });

    if (stepIdx + 1 >= activePuzzle.solution.length || isInstantMate) {
      playChessSfx(isInstantMate ? 'checkmate' : 'capture');
      triggerHaptic('capture');
      const nextScore = score + 1;
      const nextCombo = combo + 1;
      setScore(nextScore);
      setCombo(nextCombo);
      setMaxCombo((m) => Math.max(m, nextCombo));
      setFlash('ok');
      replyTimerRef.current = window.setTimeout(() => {
        setFlash(null);
        advanceNextPuzzle(qIdx + 1);
      }, 320);
      return;
    }

    playChessSfx(applied.captured ? 'capture' : 'move');
    const oppUci = activePuzzle.solution[stepIdx + 1];
    replyTimerRef.current = window.setTimeout(() => {
      const rep = tryApplyMove(
        applied.fenAfter,
        oppUci.slice(0, 2),
        oppUci.slice(2, 4),
        oppUci[4] as Exclude<PieceSymbol, 'p' | 'k'> | undefined
      );
      if (rep) {
        setFen(rep.fenAfter);
        setLastMove({ from: rep.from, to: rep.to });
        setStepIdx(stepIdx + 2);
      }
    }, 240);
  };

  const mm = Math.floor(timeLeftSec / 60);
  const ss = String(timeLeftSec % 60).padStart(2, '0');
  const bestForMode = mode === '3min' ? records.best3Min : records.bestSurvival;

  return (
    <main className="arena-layout-clean">
      <section className="board-column">
        <div className={`rush-hud-bar ${flash === 'ok' ? 'flash-ok' : flash === 'bad' ? 'flash-bad' : ''}`}>
          <div className="rush-stat-pill">
            <span>
              <BiIcon name="lightning-charge" fill={score > 0} /> Pontos
            </span>
            <strong className="mono">{score}</strong>
          </div>
          <div className="rush-stat-pill">
            <span>Vidas</span>
            <strong style={{ display: 'inline-flex', gap: 3 }}>
              {[0, 1, 2].map((idx) => (
                <BiIcon
                  key={idx}
                  name="heart"
                  fill={idx < lives}
                  style={{ color: idx < lives ? '#ef4444' : 'rgba(255,255,255,0.28)' }}
                />
              ))}
            </strong>
          </div>
          {mode === '3min' ? (
            <div className={`rush-stat-pill ${phase === 'running' && timeLeftSec <= 15 ? 'urgent-clock' : ''}`}>
              <span>
                <BiIcon name="clock" fill={phase === 'running'} /> Tempo
              </span>
              <strong className="mono">{mm}:{ss}</strong>
            </div>
          ) : (
            <div className="rush-stat-pill">
              <span>
                <BiIcon name="infinity" /> Modo
              </span>
              <strong>Sobrevivência</strong>
            </div>
          )}
          <div className="rush-stat-pill">
            <span>
              <BiIcon name="fire" /> Combo
            </span>
            <strong className="mono">{combo}x</strong>
          </div>
        </div>

        <div className="board-frame" style={{ position: 'relative' }}>
          <ChessBoard
            fen={fen}
            turn={getTurnFromFen(fen)}
            orientation={activePuzzle?.playerColor === 'b' ? 'black' : 'white'}
            mySeat={activePuzzle?.playerColor ?? 'w'}
            isPlaying={phase === 'running'}
            viewOnly={phase !== 'running'}
            lastMove={lastMove}
            pieceStyle={theme.pieceStyle}
            showCoords={theme.showCoords}
            showLegalGuides={theme.showLegalGuides}
            annotations={createEmptyAnnotations()}
            selectedAnnotationColor="green"
            premoveQueue={[]}
            onPlayMove={handleRushMove}
            onEnqueuePremove={NOOP}
            onClearPremoves={NOOP}
            onRightSquareClick={NOOP}
            onDrawArrow={NOOP}
            onLeftBoardClick={NOOP_FALSE}
            onToggleArrowLock={NOOP}
          />

          {phase !== 'running' && (
            <div className="rush-board-overlay">
              <div className="rush-overlay-card stack-sm">
                {phase === 'idle' ? (
                  <>
                    <h2>
                      <BiIcon name="lightning-charge" fill /> Puzzle Rush
                    </h2>
                    <p className="muted-text text-sm">
                      Resolva o máximo de mates e golpes táticos seguidos com <strong>3 vidas</strong>!
                    </p>
                    <div className="row-wrap gap-xs" style={{ justifyContent: 'center' }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => startRun('3min')}
                      >
                        <BiIcon name="clock" fill /> Corrida 3 Minutos
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => startRun('survival')}
                      >
                        <BiIcon name="infinity" /> Sobrevivência
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <h2>
                      <BiIcon name="flag" fill /> Fim da Corrida!
                    </h2>
                    <div className="rush-final-score mono">{score}</div>
                    <small className="muted-text">
                      <BiIcon name="trophy" fill /> Recorde ({mode === '3min' ? '3 min' : 'Sobrevivência'}):{' '}
                      <strong>{bestForMode}</strong> · <BiIcon name="fire" /> Maior combo:{' '}
                      <strong>{maxCombo}x</strong>
                    </small>
                    <div className="row-wrap gap-xs" style={{ justifyContent: 'center' }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => startRun(mode)}
                      >
                        <BiIcon name="arrow-repeat" /> Jogar de Novo
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          downloadRushRecordCardPng({
                            mode,
                            score,
                            best: bestForMode,
                            maxCombo,
                            playerName: getSavedPlayerName() || 'Jogador',
                          })
                        }
                      >
                        <BiIcon name="camera" fill /> Baixar Card PNG
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      <aside className="stack-sm">
        <div className="panel-card stack-md">
          <h3>
            <BiIcon name="trophy" fill /> Seus Recordes no Rush
          </h3>
          <div className="review-acc-grid">
            <div className="review-acc-box">
              <small className="muted-text">
                <BiIcon name="clock" /> Corrida 3 Min
              </small>
              <strong style={{ fontSize: '1.35rem' }}>{records.best3Min}</strong>
            </div>
            <div className="review-acc-box">
              <small className="muted-text">
                <BiIcon name="infinity" /> Sobrevivência
              </small>
              <strong style={{ fontSize: '1.35rem' }}>{records.bestSurvival}</strong>
            </div>
          </div>
          <p className="muted-text text-sm">
            Pool ativo: <strong>{pool.length} puzzles verificados</strong> (inclui seus puzzles criados por IA!).
          </p>
          {phase === 'running' && (
            <button
              type="button"
              className="btn btn-danger-ghost btn-sm"
              onClick={() => finishRun(score, mode)}
            >
              <BiIcon name="stop-circle" fill /> Encerrar corrida
            </button>
          )}
        </div>
      </aside>
    </main>
  );
};

// =========================================================================
// 2. 👁️ BOARD VISION 30s (Coordinates Aim Trainer + Hanging Piece Radar!)
// =========================================================================

interface BoardVisionPanelProps {
  theme: EleitoTheme;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'];

function randomSquare(exclude?: string): string {
  let sq = 'e4';
  for (let tries = 0; tries < 8; tries++) {
    sq = `${FILES[Math.floor(Math.random() * 8)]}${RANKS[Math.floor(Math.random() * 8)]}`;
    if (sq !== exclude) break;
  }
  return sq;
}

export const BoardVisionPanel: React.FC<BoardVisionPanelProps> = ({ theme }) => {
  const [subMode, setSubMode] = useState<'coords' | 'hanging'>('coords');
  const [perspective, setPerspective] = useState<'white' | 'black'>('white');
  const [hideCoords, setHideCoords] = useState(true);
  const [phase, setPhase] = useState<'idle' | 'running' | 'finished'>('idle');
  const [timeLeft, setTimeLeft] = useState(30);
  const [score, setScore] = useState(0);
  const [misses, setMisses] = useState(0);
  const [records, setRecords] = useState(() => loadVisionRecords());

  // Coords target
  const [targetSq, setTargetSq] = useState('f7');
  // Hanging spot index
  const [hangingQueue, setHangingQueue] = useState(() => shufflePool(HANGING_RADAR_PUZZLES));
  const [hangingIdx, setHangingIdx] = useState(0);
  const [feedbackSq, setFeedbackSq] = useState<{ sq: string; ok: boolean } | null>(null);

  const activeHanging = hangingQueue[hangingIdx % hangingQueue.length];

  const startVision = (m: 'coords' | 'hanging') => {
    setSubMode(m);
    setScore(0);
    setMisses(0);
    setTimeLeft(30);
    setFeedbackSq(null);
    setTargetSq(randomSquare());
    setHangingQueue(shufflePool(HANGING_RADAR_PUZZLES));
    setHangingIdx(0);
    setPhase('running');
  };

  useEffect(() => {
    if (phase !== 'running') return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        if (prev <= 6) playChessSfx('lowTime');
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (phase === 'running' && timeLeft === 0) {
      setPhase('finished');
      setRecords(saveVisionRecord(subMode, score));
      playChessSfx('victory');
      triggerHaptic('end');
    }
  }, [phase, timeLeft, subMode, score]);

  const boardOrientation =
    subMode === 'hanging'
      ? activeHanging.viewerColor === 'b'
        ? 'black'
        : 'white'
      : perspective;

  const orderedSquares = useMemo(
    () => getOrderedSquares(boardOrientation),
    [boardOrientation]
  );

  const hangingPieceMap = useMemo(() => {
    if (subMode !== 'hanging') return new Map();
    const map = new Map<string, { type: PieceSymbol; color: Color }>();
    for (const p of getBoardPieces(activeHanging.fen)) {
      map.set(p.square, { type: p.type, color: p.color });
    }
    return map;
  }, [subMode, activeHanging.fen]);

  const handleSquareTap = (sq: string) => {
    if (phase !== 'running') return;
    const expected = subMode === 'coords' ? targetSq : activeHanging.targetSquare;
    const ok = sq === expected;
    setFeedbackSq({ sq, ok });
    window.setTimeout(() => setFeedbackSq(null), 260);

    if (ok) {
      playChessSfx('move');
      triggerHaptic('move');
      setScore((s) => s + 1);
      if (subMode === 'coords') {
        setTargetSq(randomSquare(sq));
      } else {
        setHangingIdx((i) => i + 1);
      }
    } else {
      playChessSfx('defeat');
      triggerHaptic('check');
      setMisses((m) => m + 1);
    }
  };

  const accuracy = score + misses > 0 ? Math.round((score / (score + misses)) * 100) : 100;

  return (
    <main className="arena-layout-clean">
      <section className="board-column">
        <div className="rush-hud-bar">
          <div className="rush-stat-pill">
            <span>
              <BiIcon name="bullseye" /> Acertos
            </span>
            <strong className="mono">{score}</strong>
          </div>
          <div className={`rush-stat-pill ${phase === 'running' && timeLeft <= 5 ? 'urgent-clock' : ''}`}>
            <span>
              <BiIcon name="clock" fill={phase === 'running'} /> Restante
            </span>
            <strong className="mono">{timeLeft}s</strong>
          </div>
          <div className="rush-stat-pill">
            <span>
              <BiIcon name="bar-chart" fill /> Precisão
            </span>
            <strong className="mono">{accuracy}%</strong>
          </div>
        </div>

        {/* Giant target banner */}
        <div className="vision-target-banner">
          {phase === 'running' ? (
            subMode === 'coords' ? (
              <div className="row-wrap gap-sm align-center" style={{ justifyContent: 'center' }}>
                <span className="muted-text">Clique rápido em:</span>
                <span className="vision-coord-huge mono">{targetSq}</span>
              </div>
            ) : (
              <div className="stack-xs" style={{ textAlign: 'center' }}>
                <strong>
                  <BiIcon name="eye" fill /> {activeHanging.prompt}
                </strong>
                <small className="muted-text">
                  Jogando de {activeHanging.viewerColor === 'w' ? 'Brancas' : 'Pretas'}
                </small>
              </div>
            )
          ) : (
            <strong>
              {phase === 'idle' ? (
                <>
                  <BiIcon name="eye" /> Treino de Visão 30s — escolha o modo e comece!
                </>
              ) : (
                <>
                  <BiIcon name="flag" fill /> Tempo esgotado! {score} acertos ({accuracy}% precisão)
                </>
              )}
            </strong>
          )}
        </div>

        {/* Interactive Aim-Trainer Board */}
        <div className="board-frame" style={{ position: 'relative' }}>
          <div className="chess-board-root">
            <div className="chess-grid">
              {orderedSquares.map((sq, idx) => {
                const row = Math.floor(idx / 8);
                const col = idx % 8;
                const light = isLightSquare(sq);
                const p = hangingPieceMap.get(sq);
                const fb = feedbackSq?.sq === sq ? feedbackSq : null;
                const showLetters = subMode === 'hanging' || !hideCoords;
                return (
                  <button
                    key={sq}
                    type="button"
                    className={`chess-square vision-sq-btn ${light ? 'sq-light' : 'sq-dark'} ${
                      fb ? (fb.ok ? 'vision-hit-ok' : 'vision-hit-bad') : ''
                    }`}
                    onClick={() => handleSquareTap(sq)}
                    aria-label={sq}
                  >
                    {showLetters && col === 0 && (
                      <span className="coord-label coord-tl">{sq[1]}</span>
                    )}
                    {showLetters && row === 7 && (
                      <span className="coord-label coord-br">{sq[0]}</span>
                    )}
                    {p && (
                      <ChessPieceSvg
                        type={p.type}
                        color={p.color}
                        style={theme.pieceStyle}
                        className="piece-svg"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {phase !== 'running' && (
            <div className="rush-board-overlay">
              <div className="rush-overlay-card stack-sm">
                <h2>
                  <BiIcon name={phase === 'idle' ? 'eye' : 'flag'} fill />{' '}
                  {phase === 'idle' ? 'Visão de Tabuleiro 30s' : 'Resultado (30s)'}
                </h2>
                {phase === 'finished' && (
                  <div className="rush-final-score mono">{score}</div>
                )}
                <p className="muted-text text-sm">
                  {phase === 'idle'
                    ? 'Treine memória de casas (Aim Trainer) ou radar de peças soltas em 30 segundos!'
                    : `Precisão: ${accuracy}% · Recorde: ${
                        subMode === 'coords' ? records.bestCoords : records.bestHanging
                      }`}
                </p>
                <div className="row-wrap gap-xs" style={{ justifyContent: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => startVision('coords')}
                  >
                    <BiIcon name="bullseye" /> Coordenadas (30s)
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => startVision('hanging')}
                  >
                    <BiIcon name="eye" /> Peça Solta (30s)
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      <aside className="stack-sm">
        <div className="panel-card stack-md">
          <h3>
            <BiIcon name="sliders" /> Opções de Visão
          </h3>
          <div className="review-acc-grid">
            <div className="review-acc-box">
              <small className="muted-text">
                <BiIcon name="bullseye" /> Recorde Coords
              </small>
              <strong style={{ fontSize: '1.35rem' }}>{records.bestCoords}</strong>
            </div>
            <div className="review-acc-box">
              <small className="muted-text">
                <BiIcon name="eye" /> Recorde Radar
              </small>
              <strong style={{ fontSize: '1.35rem' }}>{records.bestHanging}</strong>
            </div>
          </div>

          <div className="stack-xs">
            <span className="field-label">Perspectiva (Coordenadas)</span>
            <div className="row-wrap gap-xs">
              <button
                type="button"
                className={`chip-btn chip-xs ${perspective === 'white' ? 'active' : ''}`}
                onClick={() => setPerspective('white')}
              >
                <BiIcon name="square" fill className="side-sq-w" /> Brancas
              </button>
              <button
                type="button"
                className={`chip-btn chip-xs ${perspective === 'black' ? 'active' : ''}`}
                onClick={() => setPerspective('black')}
              >
                <BiIcon name="square" fill className="side-sq-b" /> Pretas
              </button>
            </div>
          </div>

          <label className="checkbox-card">
            <input
              type="checkbox"
              checked={hideCoords}
              onChange={(e) => setHideCoords(e.target.checked)}
            />
            <span>Esconder letras/números nas bordas (modo hardcore)</span>
          </label>
        </div>
      </aside>
    </main>
  );
};

// =========================================================================
// 3. 🤖 AI PUZZLE & OPENING PACK IMPORTER MODAL (Validated via chess.js!)
// =========================================================================

interface AiTrainingPackModalProps {
  aiPuzzles: ChessPuzzle[];
  aiOpenings: OpeningLesson[];
  onPuzzlesChanged: (next: ChessPuzzle[]) => void;
  onOpeningsChanged: (next: OpeningLesson[]) => void;
  onClose: () => void;
}

export const AiTrainingPackModal: React.FC<AiTrainingPackModalProps> = ({
  aiPuzzles,
  aiOpenings,
  onPuzzlesChanged,
  onOpeningsChanged,
  onClose,
}) => {
  const [kind, setKind] = useState<'puzzles' | 'opening'>('puzzles');
  const [idea, setIdea] = useState('');
  const [showPrompt, setShowPrompt] = useState(false);
  const [rawJson, setRawJson] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const promptText = useMemo(
    () => (kind === 'puzzles' ? buildAiPuzzlePackPrompt(idea) : buildAiOpeningPackPrompt(idea)),
    [kind, idea]
  );

  const parsedPuzzles = useMemo(
    () => (kind === 'puzzles' && rawJson.trim() ? parseAndValidateAiPuzzlePack(rawJson) : null),
    [kind, rawJson]
  );

  const parsedOpening = useMemo(
    () => (kind === 'opening' && rawJson.trim() ? parseAndValidateAiOpeningPack(rawJson) : null),
    [kind, rawJson]
  );

  const flashMsg = (text: string) => {
    setMsg(text);
    window.setTimeout(() => setMsg(null), 3200);
  };

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(promptText);
      flashMsg('🤖 Prompt copiado! Cole no ChatGPT, Gemini ou Claude e traga o JSON de volta.');
    } catch {
      setShowPrompt(true);
      flashMsg('Selecione e copie o prompt abaixo.');
    }
  };

  const importNow = () => {
    if (kind === 'puzzles') {
      const res = parseAndValidateAiPuzzlePack(rawJson);
      if (!res.ok) {
        flashMsg(`⚠️ ${res.error}`);
        return;
      }
      const next = saveAiPuzzles(res.puzzles);
      onPuzzlesChanged(next);
      setRawJson('');
      flashMsg(
        `✅ ${res.puzzles.length} puzzle(s) validados no chess.js e salvos! Já aparecem nas abas e no Rush!`
      );
    } else {
      const res = parseAndValidateAiOpeningPack(rawJson);
      if (!res.ok) {
        flashMsg(`⚠️ ${res.error}`);
        return;
      }
      const next = saveAiOpening(res.opening);
      onOpeningsChanged(next);
      setRawJson('');
      flashMsg(`✅ Abertura "${res.opening.name}" validada e salva na aba 📖 Aberturas!`);
    }
  };

  const chips = kind === 'puzzles' ? AI_PUZZLE_IDEA_CHIPS : AI_OPENING_IDEA_CHIPS;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <BiIcon name="robot" /> Criar Puzzles &amp; Aberturas com IA
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            <BiIcon name="x-lg" />
          </button>
        </div>

        <div className="modal-tabs">
          <button
            type="button"
            className={kind === 'puzzles' ? 'active' : ''}
            onClick={() => {
              setKind('puzzles');
              setIdea('');
              setRawJson('');
            }}
          >
            <BiIcon name="puzzle" fill={kind === 'puzzles'} /> Pacote de Puzzles ({aiPuzzles.length})
          </button>
          <button
            type="button"
            className={kind === 'opening' ? 'active' : ''}
            onClick={() => {
              setKind('opening');
              setIdea('');
              setRawJson('');
            }}
          >
            <BiIcon name="book" fill={kind === 'opening'} /> Abertura Personalizada ({aiOpenings.length})
          </button>
        </div>

        <div className="modal-body stack-md">
          {msg && <div className="info-banner">{msg}</div>}

          <div className="section-block ai-step-card stack-sm">
            <h3>1. Copie o Prompt Mestre pra sua IA</h3>
            <small className="muted-text">
              Cada FEN e lance retornado pela IA é <strong>validado automaticamente no motor chess.js</strong> antes de entrar no seu treino!
            </small>

            <input
              type="text"
              className="text-input"
              placeholder={
                kind === 'puzzles'
                  ? 'Ex: 5 mates com sacrifício de Torre, garfos de Cavalo...'
                  : 'Ex: Gambito Stafford, Defesa Siciliana Dragão, Defesa Francesa...'
              }
              value={idea}
              maxLength={90}
              onChange={(e) => setIdea(e.target.value)}
            />

            <div className="row-wrap gap-xs">
              {chips.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  className={`chip-btn chip-xs ${idea === c.idea ? 'active' : ''}`}
                  onClick={() => setIdea(c.idea)}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="row-wrap gap-xs">
              <button
                type="button"
                className="btn btn-primary btn-sm flex-1"
                onClick={() => void copyPrompt()}
              >
                <BiIcon name="clipboard-check" fill /> Copiar Prompt Mestre pra IA
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowPrompt((v) => !v)}
              >
                <BiIcon name={showPrompt ? 'eye-slash' : 'eye'} />{' '}
                {showPrompt ? 'Esconder' : 'Ver Prompt'}
              </button>
            </div>

            {showPrompt && <pre className="ai-prompt-preview mono">{promptText}</pre>}
          </div>

          <div className="section-block ai-step-card stack-sm">
            <div className="row-wrap align-center" style={{ justifyContent: 'space-between' }}>
              <h3>2. Cole o JSON da IA e valide</h3>
              <button
                type="button"
                className="chip-btn chip-xs"
                onClick={() =>
                  setRawJson(
                    kind === 'puzzles' ? SAMPLE_AI_PUZZLE_PACK_JSON : SAMPLE_AI_OPENING_PACK_JSON
                  )
                }
              >
                <BiIcon name="dice-5" />{' '}
                {kind === 'puzzles' ? 'Exemplo: 3 Mates de Torre' : 'Exemplo: Gambito Stafford'}
              </button>
            </div>

            <textarea
              className="ai-json-textarea mono"
              rows={5}
              placeholder="Cole aqui a resposta inteira da IA (JSON)..."
              value={rawJson}
              onChange={(e) => setRawJson(e.target.value)}
            />

            {kind === 'puzzles' && parsedPuzzles && !parsedPuzzles.ok && (
              <div className="error-banner">{parsedPuzzles.error}</div>
            )}

            {kind === 'puzzles' && parsedPuzzles && parsedPuzzles.ok && (
              <div className="ai-import-preview stack-xs">
                <strong>
                  <BiIcon name="check-circle" fill /> {parsedPuzzles.puzzles.length} puzzle(s) 100%
                  válidos no motor de xadrez!
                </strong>
                <div className="row-wrap gap-xs">
                  {parsedPuzzles.puzzles.map((p) => (
                    <span key={p.id} className="badge-subtle">
                      {p.title}
                    </span>
                  ))}
                </div>
                {parsedPuzzles.rejected.length > 0 && (
                  <small style={{ color: '#fbbf24' }}>
                    <BiIcon name="exclamation-triangle" fill /> Ignorados por lance ilegal:{' '}
                    {parsedPuzzles.rejected.join(' · ')}
                  </small>
                )}
                <button type="button" className="btn btn-primary btn-sm" onClick={importNow}>
                  <BiIcon name="download" /> Salvar {parsedPuzzles.puzzles.length} Puzzle(s)
                </button>
              </div>
            )}

            {kind === 'opening' && parsedOpening && !parsedOpening.ok && (
              <div className="error-banner">{parsedOpening.error}</div>
            )}

            {kind === 'opening' && parsedOpening && parsedOpening.ok && (
              <div className="ai-import-preview stack-xs">
                <strong>
                  <BiIcon name="check-circle" fill /> Abertura válida: {parsedOpening.opening.name}{' '}
                  ({parsedOpening.opening.steps.length} lances verificados!)
                </strong>
                <small className="muted-text">{parsedOpening.opening.description}</small>
                <button type="button" className="btn btn-primary btn-sm" onClick={importNow}>
                  <BiIcon name="download" /> Salvar Abertura
                </button>
              </div>
            )}
          </div>

          {/* Saved custom library */}
          {kind === 'puzzles' && aiPuzzles.length > 0 && (
            <div className="section-block stack-xs">
              <h3>
                <BiIcon name="layers" fill /> Meus Puzzles IA Salvos ({aiPuzzles.length})
              </h3>
              <div className="stack-xs">
                {aiPuzzles.map((p) => (
                  <div key={p.id} className="history-item-row" style={{ cursor: 'default' }}>
                    <div className="stack-xs">
                      <strong>{p.title}</strong>
                      <small className="muted-text">{p.subtitle}</small>
                    </div>
                    <button
                      type="button"
                      className="icon-mini-btn danger"
                      title="Remover"
                      onClick={() => onPuzzlesChanged(deleteAiPuzzle(p.id))}
                    >
                      <BiIcon name="trash" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {kind === 'opening' && aiOpenings.length > 0 && (
            <div className="section-block stack-xs">
              <h3>
                <BiIcon name="layers" fill /> Minhas Aberturas IA Salvas ({aiOpenings.length})
              </h3>
              <div className="stack-xs">
                {aiOpenings.map((op) => (
                  <div key={op.id} className="history-item-row" style={{ cursor: 'default' }}>
                    <div className="stack-xs">
                      <strong>{op.name}</strong>
                      <small className="muted-text">
                        {op.tag} · {op.steps.length} lances
                      </small>
                    </div>
                    <button
                      type="button"
                      className="icon-mini-btn danger"
                      title="Remover"
                      onClick={() => onOpeningsChanged(deleteAiOpening(op.id))}
                    >
                      <BiIcon name="trash" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
