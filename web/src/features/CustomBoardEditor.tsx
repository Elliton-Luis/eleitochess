import React, { useEffect, useMemo, useState } from 'react';
import {
  CLASSIC_FEN,
  FILES,
  getBoardPieces,
  isLightSquare,
  KOTH_CENTER_SQUARES,
  validateCustomFen,
  type Color,
  type GameModeId,
  type PieceSymbol,
} from '@eleitochess/shared';
import { ChessPieceSvg } from '../board/pieces.tsx';
import type { PieceStyle } from '../lib/themes.ts';

interface CustomBoardEditorProps {
  fen: string;
  modeId: GameModeId;
  editable: boolean;
  pieceStyle: PieceStyle;
  onRequestEdit: () => void;
  onReroll960?: () => void;
  onChangeFen: (fen: string, valid: boolean) => void;
}

type CellPiece = { color: Color; type: PieceSymbol } | null;

/** K + N + P vs K + N + P: balanced, playable, tactical minimal endgame! */
const MINIMAL_DUEL_FEN = '3nk3/4p3/8/8/8/8/4P3/3NK3 w - - 0 1';

const PALETTE: Array<{ color: Color; type: PieceSymbol; label: string }> = [
  { color: 'w', type: 'k', label: 'Rei B' },
  { color: 'w', type: 'q', label: 'Dama B' },
  { color: 'w', type: 'r', label: 'Torre B' },
  { color: 'w', type: 'b', label: 'Bispo B' },
  { color: 'w', type: 'n', label: 'Cavalo B' },
  { color: 'w', type: 'p', label: 'Peão B' },
  { color: 'b', type: 'k', label: 'Rei P' },
  { color: 'b', type: 'q', label: 'Dama P' },
  { color: 'b', type: 'r', label: 'Torre P' },
  { color: 'b', type: 'b', label: 'Bispo P' },
  { color: 'b', type: 'n', label: 'Cavalo P' },
  { color: 'b', type: 'p', label: 'Peão P' },
];

function fenToGrid(fen: string): Map<string, CellPiece> {
  const map = new Map<string, CellPiece>();
  try {
    for (const p of getBoardPieces(fen)) {
      map.set(p.square, { color: p.color, type: p.type });
    }
  } catch {
    for (const p of getBoardPieces(CLASSIC_FEN)) {
      map.set(p.square, { color: p.color, type: p.type });
    }
  }
  return map;
}

function gridToFen(map: Map<string, CellPiece>, turn: Color): string {
  const ranks: string[] = [];
  for (let r = 8; r >= 1; r--) {
    let rowStr = '';
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const sq = `${FILES[f]}${r}`;
      const cell = map.get(sq);
      if (!cell) {
        empty++;
      } else {
        if (empty > 0) {
          rowStr += String(empty);
          empty = 0;
        }
        rowStr += cell.color === 'w' ? cell.type.toUpperCase() : cell.type;
      }
    }
    if (empty > 0) rowStr += String(empty);
    ranks.push(rowStr);
  }
  return `${ranks.join('/')} ${turn} - - 0 1`;
}

export const CustomBoardEditor: React.FC<CustomBoardEditorProps> = ({
  fen,
  modeId,
  editable,
  pieceStyle,
  onRequestEdit,
  onReroll960,
  onChangeFen,
}) => {
  const [boardMap, setBoardMap] = useState<Map<string, CellPiece>>(() => fenToGrid(fen));
  const [turn, setTurn] = useState<Color>(() => (fen.split(' ')[1] === 'b' ? 'b' : 'w'));
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [brush, setBrush] = useState<CellPiece | 'pick'>('pick');
  const [fenInput, setFenInput] = useState<string>(fen);

  // Sync visual board whenever user selects a different mode (Classic, All Queens, Horde, 960, etc.)!
  useEffect(() => {
    setBoardMap(fenToGrid(fen));
    setTurn(fen.split(' ')[1] === 'b' ? 'b' : 'w');
    setFenInput(fen);
    setSelectedSquare(null);
  }, [fen, modeId]);

  const currentFen = useMemo(
    () => (editable ? gridToFen(boardMap, turn) : fen),
    [editable, boardMap, turn, fen]
  );
  const validation = useMemo(() => validateCustomFen(currentFen), [currentFen]);

  const commitGrid = (nextMap: Map<string, CellPiece>, nextTurn = turn) => {
    setBoardMap(nextMap);
    const nextFen = gridToFen(nextMap, nextTurn);
    setFenInput(nextFen);
    const check = validateCustomFen(nextFen);
    onChangeFen(check.normalizedFen ?? nextFen, check.valid);
  };

  const placeOnSquare = (sq: string, piece: CellPiece) => {
    const rankNum = Number(sq[1]);
    if (piece?.type === 'p' && (rankNum === 1 || rankNum === 8)) {
      return;
    }
    const next = new Map(boardMap);
    if (piece === null) {
      next.delete(sq);
    } else {
      if (piece.type === 'k') {
        for (const [kSq, existing] of next.entries()) {
          if (existing?.type === 'k' && existing.color === piece.color) {
            next.delete(kSq);
          }
        }
      }
      next.set(sq, piece);
    }
    commitGrid(next);
  };

  const handleSquareClick = (sq: string) => {
    if (!editable) {
      // Clicking any piece on a preset mode seamlessly activates Custom Editor starting from THIS layout!
      onRequestEdit();
      setSelectedSquare(sq);
      return;
    }
    if (brush === 'pick') {
      setSelectedSquare((cur) => (cur === sq ? null : sq));
      return;
    }
    placeOnSquare(sq, brush);
  };

  const applyPreset = (presetFen: string) => {
    const nextMap = fenToGrid(presetFen);
    setSelectedSquare(null);
    setTurn('w');
    commitGrid(nextMap, 'w');
  };

  const squares: string[] = [];
  for (let r = 8; r >= 1; r--) {
    for (let f = 0; f < 8; f++) {
      squares.push(`${FILES[f]}${r}`);
    }
  }

  return (
    <div className="custom-editor-wrap stack-sm">
      <div className="panel-header">
        <strong style={{ fontSize: '0.88rem' }}>
          {editable ? '🎨 Editor Visual de Tabuleiro' : '👀 Prévia do Tabuleiro Selecionado'}
        </strong>
        <div className="row-wrap gap-xs">
          {modeId === 'chess960' && onReroll960 && (
            <button type="button" className="btn btn-secondary btn-xs" onClick={onReroll960}>
              🎲 Sortear novo 960
            </button>
          )}
          {!editable && (
            <button type="button" className="btn btn-secondary btn-xs" onClick={onRequestEdit}>
              ✏️ Editar este layout
            </button>
          )}
        </div>
      </div>

      {editable && (
        <>
          <div className="editor-top-tools row-wrap gap-xs align-center">
            <button
              type="button"
              className={`chip-btn chip-xs ${brush === 'pick' ? 'active' : ''}`}
              onClick={() => setBrush('pick')}
            >
              👆 Clicar & Trocar
            </button>
            <button
              type="button"
              className={`chip-btn chip-xs ${brush === null ? 'active' : ''}`}
              onClick={() => {
                setBrush(null);
                setSelectedSquare(null);
              }}
            >
              🧹 Apagar
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => applyPreset(CLASSIC_FEN)}
            >
              Reset Clássico
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => applyPreset(MINIMAL_DUEL_FEN)}
              title="1 Rei, 1 Cavalo e 1 Peão para cada lado"
            >
              🐴 Duelo (K+N+P)
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => {
                const nextTurn: Color = turn === 'w' ? 'b' : 'w';
                setTurn(nextTurn);
                commitGrid(boardMap, nextTurn);
              }}
            >
              Começa: {turn === 'w' ? '⬜ Brancas' : '⬛ Pretas'}
            </button>
          </div>

          <div className="editor-palette">
            {PALETTE.map((item) => {
              const isBrush =
                brush !== 'pick' &&
                brush !== null &&
                brush.color === item.color &&
                brush.type === item.type;
              return (
                <button
                  key={`${item.color}-${item.type}`}
                  type="button"
                  title={
                    selectedSquare
                      ? `Colocar ${item.label} em ${selectedSquare}`
                      : `Pincel: ${item.label}`
                  }
                  className={`palette-piece-btn ${isBrush ? 'active' : ''}`}
                  onClick={() => {
                    if (selectedSquare) {
                      placeOnSquare(selectedSquare, { color: item.color, type: item.type });
                      setSelectedSquare(null);
                    } else {
                      setBrush({ color: item.color, type: item.type });
                    }
                  }}
                >
                  <ChessPieceSvg
                    type={item.type}
                    color={item.color}
                    style={pieceStyle}
                    className="palette-piece-svg"
                  />
                </button>
              );
            })}
            {selectedSquare && (
              <button
                type="button"
                className="palette-piece-btn palette-clear-btn"
                title={`Remover peça de ${selectedSquare}`}
                onClick={() => {
                  placeOnSquare(selectedSquare, null);
                  setSelectedSquare(null);
                }}
              >
                🗑️
              </button>
            )}
          </div>

          <p className="muted-text" style={{ fontSize: '0.8rem', margin: 0 }}>
            {selectedSquare
              ? `📍 Casa ${selectedSquare.toUpperCase()} selecionada — escolha a peça acima ou 🗑️ para remover.`
              : brush === 'pick'
                ? '👆 Clique em qualquer peça/casa do tabuleiro abaixo para trocar qual peça ela será.'
                : '🖌️ Modo pincel ativo — clique nas casas do tabuleiro para preencher.'}
          </p>
        </>
      )}

      {/* Always-visible 8x8 Live Board Preview / Editor */}
      <div className="editor-board-grid">
        {squares.map((sq) => {
          const piece = boardMap.get(sq);
          const light = isLightSquare(sq);
          const isSel = selectedSquare === sq;
          const isKoth = modeId === 'king-of-the-hill' && KOTH_CENTER_SQUARES.has(sq);
          const isKingCheck = validation.kingInCheckSquare === sq;
          return (
            <button
              key={sq}
              type="button"
              className={`editor-sq ${light ? 'sq-light' : 'sq-dark'} ${
                isSel ? 'editor-sq-selected' : ''
              } ${isKingCheck ? 'sq-in-check' : ''}`}
              onClick={() => handleSquareClick(sq)}
              title={editable ? `Editar ${sq}` : `Clique em ${sq} para personalizar este layout`}
            >
              {isKoth && !piece && <span className="koth-crown-hint">👑</span>}
              {piece && (
                <ChessPieceSvg
                  type={piece.type}
                  color={piece.color}
                  style={pieceStyle}
                  className="editor-sq-piece"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Dual Check Validation Feedback (Red Error / Red Check Warning / Green OK) */}
      {editable && (
        <div className="stack-xs">
          <input
            type="text"
            className="text-input mono"
            style={{ fontSize: '0.78rem' }}
            value={fenInput}
            onChange={(e) => {
              const val = e.target.value;
              setFenInput(val);
              const check = validateCustomFen(val);
              if (check.valid && check.normalizedFen) {
                setBoardMap(fenToGrid(check.normalizedFen));
                onChangeFen(check.normalizedFen, true);
              } else {
                onChangeFen(val, false);
              }
            }}
            placeholder="Ou cole uma FEN..."
          />
          {!validation.valid && (
            <div className="alert-red-box">🚫 {validation.error}</div>
          )}
          {validation.valid && validation.warning && (
            <div className="alert-red-box">🚨 {validation.warning}</div>
          )}
          {validation.valid && !validation.warning && (
            <span className="text-green" style={{ fontSize: '0.82rem' }}>
              ✅ Posição válida e pronta para jogar!
            </span>
          )}
        </div>
      )}
    </div>
  );
};
