import React, { useEffect, useMemo, useState } from 'react';
import {
  createEmptyAnnotations,
  formatRoomCodeDisplay,
  getTurnFromFen,
  type AnnotationsState,
  type BoardArrow,
  type BoardOrientation,
  type GameEndReason,
} from '@eleitochess/shared';
import { ChessBoard } from '../board/ChessBoard.tsx';
import {
  clearMatchHistory,
  deleteMatchFromHistory,
  formatMatchPgn,
  loadMatchHistory,
  type StoredMatch,
} from '../lib/matchHistory.ts';
import {
  evalToWhitePercent,
  formatEvalScore,
  type StockfishEvaluation,
} from '../lib/stockfish.ts';
import type { EleitoTheme } from '../lib/themes.ts';
import { StockfishPanel } from './StockfishPanel.tsx';

interface HistoryModalProps {
  theme: EleitoTheme;
  initialMatchId?: string | null;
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

const EMPTY_ANNOTATIONS = createEmptyAnnotations();
const NOOP = () => undefined;
const NOOP_FALSE = () => false;

export const HistoryModal: React.FC<HistoryModalProps> = ({
  theme,
  initialMatchId,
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

  const [sfEnabled, setSfEnabled] = useState(false);
  const [sfEval, setSfEval] = useState<StockfishEvaluation | null>(null);
  const [sfArrows, setSfArrows] = useState<BoardArrow[]>([]);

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

  useEffect(() => {
    if (!playing || !selected) return;
    if (plyIdx >= selected.moves.length) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(
      () => setPlyIdx((p) => Math.min(selected.moves.length, p + 1)),
      750
    );
    return () => window.clearTimeout(id);
  }, [playing, plyIdx, selected]);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        setPlaying(false);
        setPlyIdx((p) => Math.max(0, p - 1));
      } else if (e.key === 'ArrowRight') {
        setPlaying(false);
        setPlyIdx((p) => Math.min(selected.moves.length, p + 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected]);

  const currentFen = selected
    ? plyIdx === 0
      ? selected.startFen
      : selected.moves[plyIdx - 1]?.fenAfter ?? selected.startFen
    : null;

  const boardAnnotations: AnnotationsState = useMemo(() => {
    if (!sfEnabled || sfArrows.length === 0) return EMPTY_ANNOTATIONS;
    return { ...EMPTY_ANNOTATIONS, arrows: sfArrows };
  }, [sfEnabled, sfArrows]);

  const currentLastMove =
    selected && plyIdx > 0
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

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-xl" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>📜 Histórico, Replay & Stockfish ({matches.length})</h2>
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
                {confirmClear ? 'Confirmar limpar tudo?' : '🗑️ Limpar histórico'}
              </button>
            )}
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
              ✕
            </button>
          </div>
        </div>

        <div className="modal-body">
          {matches.length === 0 ? (
            <div className="empty-state stack-sm">
              <span className="empty-icon">♟️</span>
              <strong>Nenhuma partida concluída neste navegador ainda.</strong>
              <p className="muted-text text-sm">
                Assim que uma partida terminar, ela aparecerá aqui com replay lance a lance e
                análise profunda do Stockfish (melhor lance + resposta + pior lance e punição).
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
                        turn={getTurnFromFen(currentFen)}
                        orientation={orientation}
                        mySeat={null}
                        isPlaying={false}
                        viewOnly
                        lastMove={currentLastMove}
                        pieceStyle={theme.pieceStyle}
                        showCoords={theme.showCoords}
                        showLegalGuides={false}
                        annotations={boardAnnotations}
                        selectedAnnotationColor="green"
                        premoveQueue={[]}
                        onPlayMove={NOOP}
                        onEnqueuePremove={NOOP}
                        onClearPremoves={NOOP}
                        onRightSquareClick={NOOP}
                        onDrawArrow={NOOP}
                        onLeftBoardClick={NOOP_FALSE}
                        onToggleArrowLock={NOOP}
                      />
                    </div>
                  </div>

                  <StockfishPanel
                    fen={currentFen}
                    enabled={sfEnabled}
                    onToggleEnabled={() => setSfEnabled((v) => !v)}
                    onEvalChange={(ev, arrows) => {
                      setSfEval(ev);
                      setSfArrows(arrows);
                    }}
                  />

                  <div className="replay-controls">
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      onClick={() => {
                        setPlaying(false);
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
                        setPlyIdx((p) => Math.max(0, p - 1));
                      }}
                    >
                      ◀
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-xs"
                      onClick={() => {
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
                        setPlyIdx((p) => Math.min(selected.moves.length, p + 1));
                      }}
                    >
                      ▶
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      onClick={() => {
                        setPlaying(false);
                        setPlyIdx(selected.moves.length);
                      }}
                    >
                      ⏭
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
                    </span>
                  </div>

                  <div className="replay-moves-strip">
                    {selected.moves.map((m, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className={`move-chip ${plyIdx === idx + 1 ? 'active' : ''}`}
                        onClick={() => {
                          setPlaying(false);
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
    </div>
  );
};
