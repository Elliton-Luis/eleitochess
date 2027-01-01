import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CLASSIC_FEN,
  createEmptyAnnotations,
  getKingSquareInCheck,
  getTurnFromFen,
  tryApplyMove,
  type AnnotationsState,
  type BoardArrow,
  type Color,
  type PieceSymbol,
} from '@eleitochess/shared';
import { ChessBoard } from '../board/ChessBoard.tsx';
import { BiIcon } from '../components/BiIcon.tsx';
import { loadAiOpenings, loadAiPuzzles } from '../lib/aiTrainingPacks.ts';
import { playChessSfx } from '../lib/sound.ts';
import type { EleitoTheme } from '../lib/themes.ts';
import {
  ALL_THERES_MATE_PUZZLES,
  ENDGAME_SCENARIOS,
  fetchDailyLichessPuzzle,
  HARD_DAILY_FALLBACK,
  MATE_IN_1_PUZZLES,
  OPENING_LESSONS,
  PATTERN_FINISH_PUZZLES,
  type ChessPuzzle,
  type OpeningLesson,
} from '../lib/trainingData.ts';
import {
  AiTrainingPackModal,
  BoardVisionPanel,
  PuzzleRushPanel,
} from './TrainingRushAndVision.tsx';

export type TrainingTab =
  | 'daily'
  | 'rush'
  | 'vision'
  | 'mate1'
  | 'theres-mate'
  | 'patterns'
  | 'openings'
  | 'endgames';

interface TrainingViewProps {
  theme: EleitoTheme;
  onGoHome: () => void;
  onOpenThemes: () => void;
  onOpenHelp: () => void;
  /** Launches an offline match vs Stockfish starting directly from any FEN (endgame, opening, or puzzle)! */
  onPlayPositionVsBot: (fen: string, humanColor: Color, title: string) => void;
}

const NOOP = () => undefined;
const NOOP_FALSE = () => false;

const STREAK_KEY = 'eleitochess_puzzle_streak_v1';

function loadStreak(): number {
  try {
    const n = Number(localStorage.getItem(STREAK_KEY) || '0');
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

function saveStreak(n: number): number {
  const safe = Math.max(0, Math.floor(n));
  try {
    localStorage.setItem(STREAK_KEY, String(safe));
  } catch {}
  return safe;
}

export const TrainingView: React.FC<TrainingViewProps> = ({
  theme,
  onGoHome,
  onOpenThemes,
  onOpenHelp,
  onPlayPositionVsBot,
}) => {
  const [tab, setTab] = useState<TrainingTab>('daily');
  const [streak, setStreak] = useState<number>(() => loadStreak());

  // Daily puzzle state (Lichess Public API)
  const [dailyPuzzle, setDailyPuzzle] = useState<ChessPuzzle>(HARD_DAILY_FALLBACK);
  const [dailySource, setDailySource] = useState<'loading' | 'lichess' | 'offline'>('loading');

  // AI-generated custom puzzles & openings saved in localStorage
  const [aiPuzzles, setAiPuzzles] = useState<ChessPuzzle[]>(() => loadAiPuzzles());
  const [aiOpenings, setAiOpenings] = useState<OpeningLesson[]>(() => loadAiOpenings());
  const [showAiPackModal, setShowAiPackModal] = useState(false);

  // Active selection indices per puzzle category
  const [mate1Idx, setMate1Idx] = useState(0);
  const [theresIdx, setTheresIdx] = useState(0);
  const [patternIdx, setPatternIdx] = useState(0);
  const [openingIdx, setOpeningIdx] = useState(0);

  // Puzzle play state
  const [fen, setFen] = useState<string>(HARD_DAILY_FALLBACK.fen);
  const [stepIdx, setStepIdx] = useState(0);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [status, setStatus] = useState<'playing' | 'wrong' | 'solved'>('playing');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showHintArrow, setShowHintArrow] = useState(false);

  // Opening trainer state
  const [openingFen, setOpeningFen] = useState<string>(CLASSIC_FEN);
  const [openingStep, setOpeningStep] = useState<number>(0);
  const [openingLastMove, setOpeningLastMove] = useState<{ from: string; to: string } | null>(null);
  const [openingNote, setOpeningNote] = useState<string>('');
  const [openingWrong, setOpeningWrong] = useState(false);
  const [openingShowArrow, setOpeningShowArrow] = useState(true);
  const [openingDone, setOpeningDone] = useState(false);

  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    setDailySource('loading');
    void fetchDailyLichessPuzzle().then((res) => {
      if (!active) return;
      setDailyPuzzle(res.puzzle);
      setDailySource(res.source);
    });
    return () => {
      active = false;
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const combinedPatterns = useMemo(
    () => [...aiPuzzles, ...PATTERN_FINISH_PUZZLES],
    [aiPuzzles]
  );

  const combinedOpenings = useMemo(
    () => [...aiOpenings, ...OPENING_LESSONS],
    [aiOpenings]
  );

  const rushPool = useMemo(() => {
    const map = new Map<string, ChessPuzzle>();
    for (const p of [...aiPuzzles, ...MATE_IN_1_PUZZLES, ...PATTERN_FINISH_PUZZLES, ...ALL_THERES_MATE_PUZZLES]) {
      if (!map.has(p.id)) map.set(p.id, p);
    }
    return Array.from(map.values());
  }, [aiPuzzles]);

  const activePuzzle: ChessPuzzle | null = useMemo(() => {
    if (tab === 'daily') return dailyPuzzle;
    if (tab === 'mate1') return MATE_IN_1_PUZZLES[mate1Idx % MATE_IN_1_PUZZLES.length];
    if (tab === 'theres-mate') return ALL_THERES_MATE_PUZZLES[theresIdx % ALL_THERES_MATE_PUZZLES.length];
    if (tab === 'patterns') return combinedPatterns[patternIdx % combinedPatterns.length];
    return null;
  }, [tab, dailyPuzzle, mate1Idx, theresIdx, patternIdx, combinedPatterns]);

  const activeOpening: OpeningLesson = combinedOpenings[openingIdx % combinedOpenings.length];

  const resetPuzzleBoard = useCallback((p: ChessPuzzle) => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    setFen(p.fen);
    setStepIdx(0);
    setLastMove(null);
    setStatus('playing');
    setFeedback(null);
    setShowHintArrow(false);
  }, []);

  useEffect(() => {
    if (activePuzzle) {
      resetPuzzleBoard(activePuzzle);
    }
  }, [activePuzzle?.id, activePuzzle?.fen, resetPuzzleBoard]);

  // Opening reset & auto-play opponent move if opening is played as Black!
  const resetOpening = useCallback((op: OpeningLesson) => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    setOpeningFen(CLASSIC_FEN);
    setOpeningStep(0);
    setOpeningLastMove(null);
    setOpeningWrong(false);
    setOpeningDone(false);
    setOpeningNote(op.goal);

    // If player plays Black, auto-play White's first move (step 0)
    if (op.playerColor === 'b' && op.steps.length > 0) {
      timerRef.current = window.setTimeout(() => {
        const uci = op.steps[0].uci;
        const applied = tryApplyMove(CLASSIC_FEN, uci.slice(0, 2), uci.slice(2, 4));
        if (applied) {
          playChessSfx('move');
          setOpeningFen(applied.fenAfter);
          setOpeningLastMove({ from: applied.from, to: applied.to });
          setOpeningStep(1);
          setOpeningNote(op.steps[0].note);
        }
      }, 360);
    }
  }, []);

  useEffect(() => {
    if (tab === 'openings') {
      resetOpening(activeOpening);
    }
  }, [tab, activeOpening.id, resetOpening]);

  // Handle player move in Puzzle modes
  const handlePuzzleMove = (
    from: string,
    to: string,
    promotion?: Exclude<PieceSymbol, 'p' | 'k'>
  ) => {
    if (!activePuzzle || status === 'solved') return;
    const expectedUci = activePuzzle.solution[stepIdx];
    if (!expectedUci) return;

    const applied = tryApplyMove(fen, from, to, promotion);
    if (!applied) return;

    const playedUci = `${from}${to}${promotion ?? ''}`;
    const matchesExpected =
      playedUci === expectedUci ||
      (expectedUci.length === 4 && `${from}${to}` === expectedUci);

    // Also accept ANY genuine instant checkmate on mate puzzles!
    const isInstantMate = applied.gameEnd?.reason === 'checkmate';

    if (!matchesExpected && !isInstantMate) {
      playChessSfx('defeat');
      setStatus('wrong');
      setFeedback(
        `❌ ${applied.san} não é a sequência vencedora. Tente de novo ou clique em 💡 Dica!`
      );
      setStreak(saveStreak(0));
      return;
    }

    // Correct move!
    setFen(applied.fenAfter);
    setLastMove({ from: applied.from, to: applied.to });
    setShowHintArrow(false);
    setStatus('playing');

    const nextStep = stepIdx + 1;
    if (isInstantMate || nextStep >= activePuzzle.solution.length) {
      // Puzzle SOLVED!
      setStepIdx(activePuzzle.solution.length);
      setStatus('solved');
      setFeedback(activePuzzle.explanation);
      setStreak((s) => saveStreak(s + 1));
      if (isInstantMate) {
        playChessSfx('checkmate');
        window.setTimeout(() => playChessSfx('victory'), 220);
      } else {
        playChessSfx('victory');
      }
      return;
    }

    // Play correct move SFX & auto-play opponent's forced reply
    if (applied.inCheck) playChessSfx('check');
    else if (applied.captured) playChessSfx('capture');
    else playChessSfx('move');
    setFeedback(`✅ ${applied.san} — Boa! Continue a sequência...`);
    setStepIdx(nextStep);

    const oppUci = activePuzzle.solution[nextStep];
    timerRef.current = window.setTimeout(() => {
      const oppApplied = tryApplyMove(
        applied.fenAfter,
        oppUci.slice(0, 2),
        oppUci.slice(2, 4),
        oppUci[4] as Exclude<PieceSymbol, 'p' | 'k'> | undefined
      );
      if (oppApplied) {
        if (oppApplied.captured) playChessSfx('capture');
        else playChessSfx('move');
        setFen(oppApplied.fenAfter);
        setLastMove({ from: oppApplied.from, to: oppApplied.to });
        setStepIdx(nextStep + 1);
      }
    }, 380);
  };

  // Handle player move in Opening Trainer
  const handleOpeningMove = (
    from: string,
    to: string,
    promotion?: Exclude<PieceSymbol, 'p' | 'k'>
  ) => {
    if (openingDone) return;
    const expected = activeOpening.steps[openingStep];
    if (!expected) return;

    const playedUci = `${from}${to}`;
    if (playedUci !== expected.uci.slice(0, 4)) {
      playChessSfx('defeat');
      setOpeningWrong(true);
      setOpeningNote(
        `❌ Essa não é a linha da ${activeOpening.name}. Siga a seta verde (${expected.uci.slice(0, 2)}→${expected.uci.slice(2, 4)})!`
      );
      setOpeningShowArrow(true);
      return;
    }

    const applied = tryApplyMove(openingFen, from, to, promotion);
    if (!applied) return;

    setOpeningWrong(false);
    setOpeningFen(applied.fenAfter);
    setOpeningLastMove({ from: applied.from, to: applied.to });
    setOpeningNote(`✅ ${expected.note}`);

    if (applied.inCheck) playChessSfx('check');
    else if (applied.captured) playChessSfx('capture');
    else playChessSfx('move');

    const nextIdx = openingStep + 1;
    if (nextIdx >= activeOpening.steps.length) {
      setOpeningStep(nextIdx);
      setOpeningDone(true);
      playChessSfx('victory');
      return;
    }

    setOpeningStep(nextIdx);
    // Auto-play opponent's book response
    const oppStep = activeOpening.steps[nextIdx];
    timerRef.current = window.setTimeout(() => {
      const oppApplied = tryApplyMove(
        applied.fenAfter,
        oppStep.uci.slice(0, 2),
        oppStep.uci.slice(2, 4)
      );
      if (oppApplied) {
        if (oppApplied.captured) playChessSfx('capture');
        else playChessSfx('move');
        setOpeningFen(oppApplied.fenAfter);
        setOpeningLastMove({ from: oppApplied.from, to: oppApplied.to });
        const afterOppIdx = nextIdx + 1;
        setOpeningStep(afterOppIdx);
        setOpeningNote(oppStep.note);
        if (afterOppIdx >= activeOpening.steps.length) {
          setOpeningDone(true);
          playChessSfx('victory');
        }
      }
    }, 420);
  };

  const puzzleAnnotations: AnnotationsState = useMemo(() => {
    const base = createEmptyAnnotations();
    if (!activePuzzle || !showHintArrow || status === 'solved') return base;
    const expected = activePuzzle.solution[stepIdx];
    if (!expected || expected.length < 4) return base;
    const hintArrow: BoardArrow = {
      id: 'sf-hint-1',
      from: expected.slice(0, 2),
      to: expected.slice(2, 4),
      color: 'green',
      locked: true,
      order: 1,
      label: '💡',
    };
    return { ...base, arrows: [hintArrow] };
  }, [activePuzzle, showHintArrow, status, stepIdx]);

  const openingAnnotations: AnnotationsState = useMemo(() => {
    const base = createEmptyAnnotations();
    if (!openingShowArrow || openingDone) return base;
    const expected = activeOpening.steps[openingStep];
    if (!expected) return base;
    // Only show guide arrow on player's turn
    const turn = getTurnFromFen(openingFen);
    if (turn !== activeOpening.playerColor) return base;
    return {
      ...base,
      arrows: [
        {
          id: 'sf-open-guide',
          from: expected.uci.slice(0, 2),
          to: expected.uci.slice(2, 4),
          color: 'green',
          locked: true,
          order: 1,
          label: '★',
        },
      ],
    };
  }, [openingShowArrow, openingDone, activeOpening, openingStep, openingFen]);

  const nextPuzzleInTab = () => {
    if (tab === 'mate1') setMate1Idx((i) => (i + 1) % MATE_IN_1_PUZZLES.length);
    else if (tab === 'theres-mate') setTheresIdx((i) => (i + 1) % ALL_THERES_MATE_PUZZLES.length);
    else if (tab === 'patterns') setPatternIdx((i) => (i + 1) % combinedPatterns.length);
  };

  const mateKingSq =
    status === 'solved' && activePuzzle ? getKingSquareInCheck(fen) : null;

  return (
    <div className="table-shell">
      <header className="topbar topbar-compact">
        <div className="topbar-left-tight">
          <button type="button" className="icon-btn icon-btn-sm" onClick={onGoHome} aria-label="Início">
            <BiIcon name="arrow-left" />
          </button>
          <span className="room-code-pill nowrap-pill">
            <BiIcon name="puzzle" fill /> Treino
          </span>
          <span className="badge-accent nowrap-pill">
            <BiIcon name="fire" /> {streak}
          </span>
        </div>
        <div className="topbar-actions">
          <button
            type="button"
            className="btn btn-primary btn-xs"
            onClick={() => setShowAiPackModal(true)}
            title="Copie um prompt pra IA gerar pacotes de puzzles ou aberturas personalizadas!"
          >
            <BiIcon name="robot" /> <span className="hide-xs">Criar com IA</span>
          </button>
          <button type="button" className="btn btn-secondary btn-xs" onClick={onOpenThemes}>
            <BiIcon name="palette" /> <span className="hide-xs">Visual</span>
          </button>
          <button type="button" className="btn btn-secondary btn-xs" onClick={onOpenHelp}>
            <BiIcon name="question-circle" /> <span className="hide-xs">Ajuda</span>
          </button>
        </div>
      </header>

      <div className="training-tabs-bar">
        {(
          [
            ['daily', 'calendar-event', 'Dia'],
            ['rush', 'lightning-charge', 'Rush 3m'],
            ['vision', 'eye', 'Visão'],
            ['mate1', 'lightning', 'Mate 1'],
            ['theres-mate', 'fire', 'Há Mate'],
            ['patterns', 'bullseye', 'Padrões'],
            ['openings', 'book', 'Aberturas'],
            ['endgames', 'flag', 'Finais'],
          ] as Array<[TrainingTab, string, string]>
        ).map(([id, icon, label]) => (
          <button
            key={id}
            type="button"
            className={`training-tab-btn ${tab === id ? 'active' : ''}`}
            onClick={() => setTab(id)}
          >
            <BiIcon name={icon} fill={tab === id} /> {label}
          </button>
        ))}
      </div>

      {tab === 'rush' ? (
        <PuzzleRushPanel theme={theme} pool={rushPool} />
      ) : tab === 'vision' ? (
        <BoardVisionPanel theme={theme} />
      ) : tab === 'endgames' ? (
        <main className="endgames-catalog-shell stack-md">
          <div className="panel-card stack-xs">
            <h2 style={{ margin: 0 }}>
              <BiIcon name="flag" fill /> Só Finais &amp; Conversões (sem abertura!)
            </h2>
            <p className="muted-text text-sm" style={{ margin: 0 }}>
              Comece direto no final ou meio-jogo decisivo e treine converter a vitória até o
              xeque-mate contra o Stockfish!
            </p>
          </div>

          <div className="endgames-grid">
            {ENDGAME_SCENARIOS.map((eg) => (
              <div key={eg.id} className="panel-card endgame-card stack-sm">
                <div className="row-wrap align-center" style={{ justifyContent: 'space-between' }}>
                  <strong>{eg.name}</strong>
                  <span className="badge-subtle">{eg.difficulty}</span>
                </div>
                <p className="muted-text text-sm" style={{ margin: 0 }}>
                  {eg.description}
                </p>
                <div className="endgame-tip-box">
                  <BiIcon name="lightbulb" fill /> <strong>Dica:</strong> {eg.tip}
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onPlayPositionVsBot(eg.fen, eg.playerColor, eg.name)}
                >
                  <BiIcon name="play" fill /> Jogar este Final vs Stockfish
                </button>
              </div>
            ))}
          </div>
        </main>
      ) : tab === 'openings' ? (
        <main className="arena-layout-clean">
          <section className="board-column">
            <div className="training-header-strip">
              <div>
                <strong>{activeOpening.name}</strong>
                <div className="muted-text text-sm">{activeOpening.tag}</div>
              </div>
              <span className="badge-accent">
                Passo {Math.min(openingStep, activeOpening.steps.length)}/{activeOpening.steps.length}
              </span>
            </div>

            <div className="board-frame">
              <ChessBoard
                fen={openingFen}
                turn={getTurnFromFen(openingFen)}
                orientation={activeOpening.playerColor === 'b' ? 'black' : 'white'}
                mySeat={openingDone ? null : activeOpening.playerColor}
                isPlaying={!openingDone}
                viewOnly={openingDone}
                lastMove={openingLastMove}
                pieceStyle={theme.pieceStyle}
                showCoords={theme.showCoords}
                showLegalGuides={theme.showLegalGuides}
                annotations={openingAnnotations}
                selectedAnnotationColor="green"
                premoveQueue={[]}
                onPlayMove={handleOpeningMove}
                onEnqueuePremove={NOOP}
                onClearPremoves={NOOP}
                onRightSquareClick={NOOP}
                onDrawArrow={NOOP}
                onLeftBoardClick={NOOP_FALSE}
                onToggleArrowLock={NOOP}
              />
            </div>

            <div
              className={`training-coach-box ${
                openingDone ? 'is-solved' : openingWrong ? 'is-wrong' : ''
              }`}
            >
              <strong>
                {openingDone ? (
                  <>
                    <BiIcon name="trophy" fill /> Abertura dominada!
                  </>
                ) : (
                  <>
                    <BiIcon name="mortarboard" fill /> Professor de Abertura:
                  </>
                )}
              </strong>
              <p style={{ margin: '4px 0 0' }}>{openingNote}</p>
            </div>

            <div className="row-wrap gap-xs">
              <button
                type="button"
                className="btn btn-secondary btn-sm flex-1"
                onClick={() => setOpeningShowArrow((v) => !v)}
              >
                <BiIcon name={openingShowArrow ? 'eye-slash' : 'lightbulb'} fill={!openingShowArrow} />{' '}
                {openingShowArrow ? 'Esconder seta' : 'Mostrar seta'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => resetOpening(activeOpening)}
              >
                <BiIcon name="arrow-repeat" /> Repetir
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm flex-1"
                onClick={() =>
                  onPlayPositionVsBot(openingFen, activeOpening.playerColor, activeOpening.name)
                }
              >
                <BiIcon name="robot" /> Jogar daqui vs Bot
              </button>
            </div>
          </section>

          <aside className="stack-sm">
            <div className="panel-card stack-sm">
              <div className="row-wrap align-center" style={{ justifyContent: 'space-between' }}>
                <h3>
                  <BiIcon name="book" fill /> Aberturas ({combinedOpenings.length})
                </h3>
                <button
                  type="button"
                  className="chip-btn chip-xs"
                  onClick={() => setShowAiPackModal(true)}
                >
                  <BiIcon name="stars" /> Criar IA
                </button>
              </div>
              <div className="stack-xs">
                {combinedOpenings.map((op, i) => (
                  <button
                    key={op.id}
                    type="button"
                    className={`mode-card ${openingIdx === i ? 'active' : ''}`}
                    onClick={() => setOpeningIdx(i)}
                  >
                    <strong>{op.name}</strong>
                    <span>{op.description}</span>
                  </button>
                ))}
              </div>
            </div>
          </aside>
        </main>
      ) : (
        activePuzzle && (
          <main className="arena-layout-clean">
            <section className="board-column">
              <div className="training-header-strip">
                <div>
                  <strong>{activePuzzle.title}</strong>
                  <div className="muted-text text-sm">{activePuzzle.subtitle}</div>
                </div>
                <div className="row-wrap gap-xs align-center">
                  <span className="badge-subtle">{activePuzzle.difficulty}</span>
                  {tab === 'daily' && (
                    <span className="badge-accent">
                      {dailySource === 'loading' ? (
                        <>
                          <BiIcon name="hourglass-split" /> Lichess...
                        </>
                      ) : dailySource === 'lichess' ? (
                        <>
                          <BiIcon name="globe2" /> Lichess Ao Vivo
                        </>
                      ) : (
                        <>
                          <BiIcon name="lightning-charge" fill /> Offline Mestre
                        </>
                      )}
                    </span>
                  )}
                </div>
              </div>

              <div className="board-frame">
                <ChessBoard
                  fen={fen}
                  turn={getTurnFromFen(fen)}
                  orientation={activePuzzle.playerColor === 'b' ? 'black' : 'white'}
                  mySeat={status === 'solved' ? null : activePuzzle.playerColor}
                  isPlaying={status !== 'solved'}
                  viewOnly={status === 'solved'}
                  checkmatedKingSquare={mateKingSq}
                  lastMove={lastMove}
                  pieceStyle={theme.pieceStyle}
                  showCoords={theme.showCoords}
                  showLegalGuides={theme.showLegalGuides}
                  annotations={puzzleAnnotations}
                  selectedAnnotationColor="green"
                  premoveQueue={[]}
                  onPlayMove={handlePuzzleMove}
                  onEnqueuePremove={NOOP}
                  onClearPremoves={NOOP}
                  onRightSquareClick={NOOP}
                  onDrawArrow={NOOP}
                  onLeftBoardClick={NOOP_FALSE}
                  onToggleArrowLock={NOOP}
                />
              </div>

              <div
                className={`training-coach-box ${
                  status === 'solved' ? 'is-solved' : status === 'wrong' ? 'is-wrong' : ''
                }`}
              >
                <strong>
                  {status === 'solved' ? (
                    <>
                      <BiIcon name="trophy" fill /> Resolvido com maestria!
                    </>
                  ) : activePuzzle.hideMoveCount ? (
                    <>
                      <BiIcon name="fire" /> Há Mate! Sua vez de{' '}
                      {activePuzzle.playerColor === 'w' ? 'Brancas' : 'Pretas'}:
                    </>
                  ) : (
                    <>
                      <BiIcon name="bullseye" /> Sua vez de{' '}
                      {activePuzzle.playerColor === 'w' ? 'Brancas' : 'Pretas'}:
                    </>
                  )}
                </strong>
                <p style={{ margin: '4px 0 0' }}>
                  {feedback ??
                    (showHintArrow
                      ? `Dica: ${activePuzzle.hint}`
                      : 'Calcule com atenção e faça o lance vencedor no tabuleiro!')}
                </p>
              </div>

              <div className="row-wrap gap-xs">
                {status !== 'solved' && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm flex-1"
                    onClick={() => setShowHintArrow(true)}
                  >
                    <BiIcon name="lightbulb" fill={showHintArrow} /> Dica
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => resetPuzzleBoard(activePuzzle)}
                >
                  <BiIcon name="arrow-repeat" /> Recomeçar
                </button>
                {tab !== 'daily' && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm flex-1"
                    onClick={nextPuzzleInTab}
                  >
                    Próximo <BiIcon name="chevron-right" />
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    onPlayPositionVsBot(fen, activePuzzle.playerColor, activePuzzle.title)
                  }
                >
                  <BiIcon name="robot" /> vs Bot
                </button>
              </div>
            </section>

            <aside className="stack-sm">
              {tab === 'daily' ? (
                <div className="panel-card stack-sm">
                  <h3>
                    <BiIcon name="calendar-event" fill /> Desafio Difícil do Dia
                  </h3>
                  <p className="muted-text text-sm" style={{ margin: 0 }}>
                    Todo dia puxamos o desafio oficial de alto nível direto da API aberta do{' '}
                    <strong>Lichess</strong> (geralmente rating 1900–2400+). Se estiver sem
                    internet, carrega um desafio nível Mestre offline!
                  </p>
                  {activePuzzle.themes && activePuzzle.themes.length > 0 && (
                    <div className="row-wrap gap-xs">
                      {activePuzzle.themes.map((t) => (
                        <span key={t} className="badge-subtle">
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setTab('patterns')}
                  >
                    <BiIcon name="bullseye" /> Ver mais Finalizações
                  </button>
                </div>
              ) : (
                <div className="panel-card stack-sm">
                  <h3>
                    {tab === 'mate1' ? (
                      <>
                        <BiIcon name="lightning" fill /> Mates em 1 ({mate1Idx + 1}/
                        {MATE_IN_1_PUZZLES.length})
                      </>
                    ) : tab === 'theres-mate' ? (
                      <>
                        <BiIcon name="fire" /> Há Mate! ({theresIdx + 1}/
                        {ALL_THERES_MATE_PUZZLES.length})
                      </>
                    ) : (
                      <>
                        <BiIcon name="bullseye" /> Finalizações &amp; IA ({patternIdx + 1}/
                        {combinedPatterns.length})
                      </>
                    )}
                  </h3>
                  <div className="stack-xs">
                    {(tab === 'mate1'
                      ? MATE_IN_1_PUZZLES
                      : tab === 'theres-mate'
                        ? ALL_THERES_MATE_PUZZLES
                        : combinedPatterns
                    ).map((p, i) => {
                      const active =
                        (tab === 'mate1' && mate1Idx === i) ||
                        (tab === 'theres-mate' && theresIdx === i) ||
                        (tab === 'patterns' && patternIdx === i);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          className={`mode-card ${active ? 'active' : ''}`}
                          onClick={() => {
                            if (tab === 'mate1') setMate1Idx(i);
                            else if (tab === 'theres-mate') setTheresIdx(i);
                            else setPatternIdx(i);
                          }}
                        >
                          <strong>{p.title}</strong>
                          <span>
                            {p.difficulty} · {p.subtitle}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </aside>
          </main>
        )
      )}

      {showAiPackModal && (
        <AiTrainingPackModal
          aiPuzzles={aiPuzzles}
          aiOpenings={aiOpenings}
          onPuzzlesChanged={setAiPuzzles}
          onOpeningsChanged={setAiOpenings}
          onClose={() => setShowAiPackModal(false)}
        />
      )}
    </div>
  );
};
