import React, { useEffect, useMemo, useState } from 'react';
import {
  clearAllAnnotations,
  clearTemporaryAnnotations,
  createEmptyAnnotations,
  formatRoomCodeDisplay,
  getKingSquareInCheck,
  getTurnFromFen,
  handleArrowDraw,
  handleMarkerClick,
  lockPendingArrow,
  toggleArrowLockById,
  truncateArrowsFromId,
  truncateArrowsFromIndex,
  undoLastAnnotation,
  type AnnotationColor,
  type AnnotationsState,
  type BoardArrow,
  type BoardOrientation,
  type GameEndReason,
} from '@eleitochess/shared';
import { ChessBoard } from '../board/ChessBoard.tsx';
import { AnnotationControlBar } from '../components/AnnotationControlBar.tsx';
import { BiIcon } from '../components/BiIcon.tsx';
import { SandboxBanner } from '../components/SandboxBanner.tsx';
import { ShareCardModal } from '../components/ShareCardModal.tsx';
import { useSandboxMoves } from '../hooks/useSandboxMoves.ts';
import {
  clearMatchHistory,
  deleteMatchFromHistory,
  formatMatchPgn,
  loadMatchHistory,
  type StoredMatch,
} from '../lib/matchHistory.ts';
import { generateMatchCardDataUrl } from '../lib/shareCards.ts';
import {
  evalToWhitePercent,
  formatEvalScore,
  type StockfishEvaluation,
} from '../lib/stockfish.ts';
import type { EleitoTheme } from '../lib/themes.ts';
import { MatchReviewPanel } from './MatchReviewPanel.tsx';
import { StockfishPanel } from './StockfishPanel.tsx';

interface HistoryModalProps {
  theme: EleitoTheme;
  initialMatchId?: string | null;
  onPlayFromFenVsBot?: (fen: string, color: 'w' | 'b', title: string) => void;
  onClose: () => void;
}

const REASON_LABEL: Record<GameEndReason, string> = {
  checkmate: 'Xeque-mate',
  'king-of-the-hill': 'Rei da Colina',
  timeout: 'Tempo',
  resign: 'Desistência',
  stalemate: 'Afogamento',
  threefold: 'Repetição 3×',
  insufficient: 'Material insuf.',
  'fifty-move': '50 lances',
  'draw-agreement': 'Acordo',
};

const NOOP = () => undefined;

export const HistoryModal: React.FC<HistoryModalProps> = ({
  theme,
  initialMatchId,
  onPlayFromFenVsBot,
  onClose,
}) => {
  const [matches, setMatches] = useState<StoredMatch[]>(() => loadMatchHistory());
  const [selectedId, setSelectedId] = useState<string | null>(
    () => initialMatchId ?? loadMatchHistory()[0]?.id ?? null
  );
  const [plyIdx, setPlyIdx] = useState<number>(0);
  const [orientation, setOrientation] = useState<BoardOrientation>('white');
  const [playing, setPlaying] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  // User annotations inside History/Replay too!
  const [annotations, setAnnotations] = useState<AnnotationsState>(() => createEmptyAnnotations());
  const [annotationColor, setAnnotationColor] = useState<AnnotationColor>('red');
  const [drawMode, setDrawMode] = useState(false);
  const [drawLockAll, setDrawLockAll] = useState(false);

  const [sfEnabled, setSfEnabled] = useState(false);
  const [sfEval, setSfEval] = useState<StockfishEvaluation | null>(null);
  const [sfArrows, setSfArrows] = useState<BoardArrow[]>([]);
  const [reviewArrows, setReviewArrows] = useState<BoardArrow[]>([]);
  const [shareCardUrl, setShareCardUrl] = useState<string | null>(null);

  const selected = useMemo(
    () => matches.find((m) => m.id === selectedId) ?? matches[0] ?? null,
    [matches, selectedId]
  );

  useEffect(() => {
    if (!selected) return;
    setPlyIdx(selected.moves.length);
    setOrientation(selected.myColor === 'b' ? 'black' : 'white');
    setPlaying(false);
  }, [selected?.id]);

  const baseFen = selected
    ? plyIdx === 0
      ? selected.startFen
      : selected.moves[plyIdx - 1]?.fenAfter ?? selected.startFen
    : null;

  const sandbox = useSandboxMoves(baseFen);
  const currentFen = sandbox.activeFen ?? baseFen;

  useEffect(() => {
    if (!playing || !selected || sandbox.isActive) return;
    if (plyIdx >= selected.moves.length) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(
      () => setPlyIdx((p) => Math.min(selected.moves.length, p + 1)),
      750
    );
    return () => window.clearTimeout(id);
  }, [playing, plyIdx, selected, sandbox.isActive]);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        setPlaying(false);
        if (!sandbox.stepSandboxBack()) {
          setPlyIdx((p) => Math.max(0, p - 1));
        }
      } else if (e.key === 'ArrowRight') {
        setPlaying(false);
        if (!sandbox.stepSandboxForward()) {
          setPlyIdx((p) => Math.min(selected.moves.length, p + 1));
        }
      } else if (e.key === 'Escape' && sandbox.isActive) {
        sandbox.exitSandbox();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, sandbox.stepSandboxBack, sandbox.stepSandboxForward, sandbox.isActive, sandbox.exitSandbox]);

  const boardAnnotations: AnnotationsState = useMemo(() => {
    const engineArrows =
      sfEnabled && sfArrows.length > 0
        ? sfArrows
        : !sandbox.isActive && reviewArrows.length > 0
          ? reviewArrows
          : [];
    if (engineArrows.length === 0) return annotations;
    return {
      ...annotations,
      arrows: [...engineArrows, ...annotations.arrows],
    };
  }, [sfEnabled, sfArrows, sandbox.isActive, reviewArrows, annotations]);

  const currentLastMove = sandbox.isActive
    ? sandbox.activeLastMove
    : selected && plyIdx > 0
      ? { from: selected.moves[plyIdx - 1].from, to: selected.moves[plyIdx - 1].to }
      : null;

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsg(label);
      window.setTimeout(() => setCopiedMsg(null), 2200);
    } catch {
      setCopiedMsg('Não foi possível copiar.');
    }
  };

  const getBadge = (m: StoredMatch) => {
    if (m.winner === 'draw') return { text: 'Empate', cls: 'res-draw' };
    if (!m.myColor) return { text: m.winner === 'w' ? 'Brancas' : 'Pretas', cls: 'res-spec' };
    return m.winner === m.myColor
      ? { text: 'Vitória', cls: 'res-win' }
      : { text: 'Derrota', cls: 'res-loss' };
  };

  const whitePct = sfEval ? evalToWhitePercent(sfEval) : 50;
  const currentTurn = currentFen ? getTurnFromFen(currentFen) : 'w';

  return (
    <div
      className={`modal-backdrop ${sandbox.isActive ? 'sandbox-backdrop-tint' : ''}`}
      onClick={onClose}
    >
      <div
        className={`modal-card modal-xl ${sandbox.isActive ? 'sandbox-mode-surface' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2>
            {sandbox.isActive ? (
              <>
                <BiIcon name="compass" fill /> Modo Teste no Histórico (Simulação)
              </>
            ) : (
              <>
                <BiIcon name="clock-history" /> Histórico, Replay &amp; Stockfish ({matches.length})
              </>
            )}
          </h2>
          <div className="row-wrap gap-xs">
            {matches.length > 0 && (
              <button
                type="button"
                className="btn btn-danger-ghost btn-xs"
                onClick={() => {
                  if (!confirmClear) {
                    setConfirmClear(true);
                    return;
                  }
                  clearMatchHistory();
                  setMatches([]);
                  setSelectedId(null);
                  setConfirmClear(false);
                }}
              >
                <BiIcon name="trash" fill={confirmClear} />{' '}
                {confirmClear ? 'Confirmar limpar tudo?' : 'Limpar histórico'}
              </button>
            )}
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
              <BiIcon name="x-lg" />
            </button>
          </div>
        </div>

        <div className="modal-body">
          {matches.length === 0 ? (
            <div className="empty-state stack-sm">
              <span className="empty-icon">
                <BiIcon name="clock-history" />
              </span>
              <strong>Nenhuma partida concluída neste navegador ainda.</strong>
              <p className="muted-text text-sm">
                Assim que uma partida terminar, ela aparecerá aqui com replay lance a lance, modo
                teste livre (sem salvar) e análise do Stockfish (1→2→3 + pior lance em vermelho).
              </p>
            </div>
          ) : (
            <div className="history-split">
              <div className="history-list">
                {matches.map((m) => {
                  const badge = getBadge(m);
                  const active = selected?.id === m.id;
                  return (
                    <div
                      key={m.id}
                      className={`history-item ${active ? 'active' : ''}`}
                      onClick={() => setSelectedId(m.id)}
                    >
                      <div className="history-item-top">
                        <span className={`res-badge ${badge.cls}`}>{badge.text}</span>
                        <span className="mono code-mini">#{formatRoomCodeDisplay(m.roomId)}</span>
                        <small className="muted-text">
                          {new Date(m.playedAt).toLocaleDateString('pt-BR', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </small>
                      </div>
                      <div className="history-players">
                        ⬜ <strong>{m.whiteName}</strong> vs ⬛ <strong>{m.blackName}</strong>
                      </div>
                      <div className="history-meta muted-text">
                        <span>
                          {REASON_LABEL[m.reason]} · {m.timeLabel} · {m.moves.length} lances
                        </span>
                        <button
                          type="button"
                          className="btn-inline-del"
                          title="Remover do histórico"
                          onClick={(e) => {
                            e.stopPropagation();
                            const next = deleteMatchFromHistory(m.id);
                            setMatches(next);
                            if (selectedId === m.id) setSelectedId(next[0]?.id ?? null);
                          }}
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {selected && currentFen && (
                <div className="history-replay stack-sm">
                  {sandbox.isActive ? (
                    <SandboxBanner
                      sandboxMoves={sandbox.sandboxMoves}
                      sandboxIndex={sandbox.sandboxIndex}
                      onJumpTo={sandbox.jumpToSandboxIndex}
                      onUndo={sandbox.undoSandboxMove}
                      onExit={sandbox.exitSandbox}
                    />
                  ) : (
                    <div className="sandbox-hint-strip">
                      <span>
                        🧪 <strong>Dica:</strong> mova qualquer peça no tabuleiro para simular
                        jogadas (<strong>Modo Teste</strong> — nada fica salvo).
                      </span>
                    </div>
                  )}

                  <div className="replay-stage-with-eval">
                    {sfEnabled && (
                      <div className="eval-bar-vertical">
                        <div className="eval-bar-black" style={{ height: `${100 - whitePct}%` }} />
                        <div className="eval-bar-white" style={{ height: `${whitePct}%` }} />
                        <span className="eval-bar-score">
                          {sfEval ? formatEvalScore(sfEval.cp, sfEval.mate) : '...'}
                        </span>
                      </div>
                    )}

                    <div className="replay-board-wrap">
                      <ChessBoard
                        fen={currentFen}
                        turn={currentTurn}
                        orientation={orientation}
                        mySeat={currentTurn}
                        isPlaying={true}
                        viewOnly={false}
                        drawMode={drawMode}
                        drawLockAll={drawLockAll}
                        sandboxMode={sandbox.isActive}
                        checkmatedKingSquare={
                          selected.reason === 'checkmate' &&
                          !sandbox.isActive &&
                          plyIdx === selected.moves.length
                            ? getKingSquareInCheck(currentFen)
                            : null
                        }
                        lastMove={currentLastMove}
                        pieceStyle={theme.pieceStyle}
                        showCoords={theme.showCoords}
                        showLegalGuides={theme.showLegalGuides}
                        annotations={boardAnnotations}
                        selectedAnnotationColor={annotationColor}
                        premoveQueue={[]}
                        onPlayMove={(from, to, promo) => {
                          setPlaying(false);
                          sandbox.playSandboxMove(from, to, promo);
                        }}
                        onEnqueuePremove={NOOP}
                        onClearPremoves={NOOP}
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
                    </div>
                  </div>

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

                  <StockfishPanel
                    fen={currentFen}
                    enabled={sfEnabled}
                    onToggleEnabled={() => setSfEnabled((v) => !v)}
                    onEvalChange={(ev, arrows) => {
                      setSfEval(ev);
                      setSfArrows(arrows);
                    }}
                  />

                  <MatchReviewPanel
                    startFen={selected.startFen}
                    moves={selected.moves}
                    currentPly={plyIdx}
                    whiteName={selected.whiteName}
                    blackName={selected.blackName}
                    onJumpToPly={(ply) => {
                      setPlaying(false);
                      sandbox.exitSandbox();
                      setPlyIdx(ply);
                    }}
                    onReviewArrowsChange={setReviewArrows}
                  />

                  <div className="replay-controls">
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      onClick={() => {
                        setPlaying(false);
                        sandbox.exitSandbox();
                        setPlyIdx(0);
                      }}
                    >
                      ⏮
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      onClick={() => {
                        setPlaying(false);
                        if (!sandbox.stepSandboxBack()) {
                          setPlyIdx((p) => Math.max(0, p - 1));
                        }
                      }}
                    >
                      ◀
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-xs"
                      onClick={() => {
                        sandbox.exitSandbox();
                        if (plyIdx >= selected.moves.length) setPlyIdx(0);
                        setPlaying((v) => !v);
                      }}
                    >
                      {playing ? '⏸ Pausar' : '▶ Replay'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      onClick={() => {
                        setPlaying(false);
                        if (!sandbox.stepSandboxForward()) {
                          setPlyIdx((p) => Math.min(selected.moves.length, p + 1));
                        }
                      }}
                    >
                      ▶
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      onClick={() => {
                        setPlaying(false);
                        sandbox.exitSandbox();
                        setPlyIdx(selected.moves.length);
                      }}
                    >
                      ⏭
                    </button>
                    <button
                      type="button"
                      className={`btn btn-xs ${drawMode ? 'btn-primary' : 'btn-ghost'}`}
                      onClick={() => setDrawMode((v) => !v)}
                    >
                      ✏️ Setas
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() =>
                        setOrientation((o) => (o === 'white' ? 'black' : 'white'))
                      }
                    >
                      🔄 Girar
                    </button>
                    <span className="muted-text text-sm">
                      {plyIdx}/{selected.moves.length}
                      {sandbox.isActive ? ` (+${sandbox.sandboxIndex} teste)` : ''}
                    </span>
                  </div>

                  <div className="replay-moves-strip">
                    {selected.moves.map((m, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className={`move-chip ${!sandbox.isActive && plyIdx === idx + 1 ? 'active' : ''}`}
                        onClick={() => {
                          setPlaying(false);
                          sandbox.exitSandbox();
                          setPlyIdx(idx + 1);
                        }}
                      >
                        {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : ''}
                        {m.san}
                      </button>
                    ))}
                  </div>

                  <div className="row-wrap gap-xs align-center">
                    <button
                      type="button"
                      className="btn btn-primary btn-xs"
                      onClick={() => {
                        const lastM = selected.moves[selected.moves.length - 1];
                        const finalFen = lastM ? lastM.fenAfter : selected.startFen;
                        setShareCardUrl(
                          generateMatchCardDataUrl({
                            roomId: selected.roomId,
                            whiteName: selected.whiteName,
                            blackName: selected.blackName,
                            winner: selected.winner,
                            reason: selected.reason,
                            modeId: selected.modeId,
                            timeLabel: selected.timeLabel,
                            totalMoves: selected.moves.length,
                            finalFen,
                            lastMove: lastM ? { from: lastM.from, to: lastM.to } : null,
                          })
                        );
                      }}
                    >
                      📸 Card da Partida
                    </button>
                    {onPlayFromFenVsBot && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-xs"
                        onClick={() =>
                          onPlayFromFenVsBot(
                            currentFen,
                            currentTurn,
                            `Treino: ${selected.whiteName} × ${selected.blackName}`
                          )
                        }
                        title="Continuar jogando a partir desta exata posição contra o Bot Stockfish"
                      >
                        🤖 Jogar daqui vs Bot
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      onClick={() => copyText(formatMatchPgn(selected), 'PGN copiado!')}
                    >
                      📋 Copiar PGN
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      onClick={() => copyText(currentFen, 'FEN atual copiada!')}
                    >
                      📋 Copiar FEN
                    </button>
                    {copiedMsg && <span className="badge-accent">{copiedMsg}</span>}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {shareCardUrl && selected && (
        <ShareCardModal
          title="Card da Partida"
          filename={`eleitochess-partida-${selected.roomId}.png`}
          dataUrl={shareCardUrl}
          onClose={() => setShareCardUrl(null)}
        />
      )}
    </div>
  );
};
