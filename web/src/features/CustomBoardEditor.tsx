import React, { useMemo, useState } from 'react';
import {
  CLASSIC_FEN,
  FILES,
  getBoardPieces,
  isLightSquare,
  validateCustomFen,
  type Color,
  type PieceSymbol,
} from '@eleitochess/shared';
import { ChessPieceSvg } from '../board/pieces.tsx';
import type { PieceStyle } from '../lib/themes.ts';

interface CustomBoardEditorProps {
  initialFen: string;
  pieceStyle: PieceStyle;
  onChangeFen: (fen: string, valid: boolean) => void;
}

type CellPiece = { color: Color; type: PieceSymbol } | null;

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
  initialFen,
  pieceStyle,
  onChangeFen,
}) => {
  const [boardMap, setBoardMap] = useState<Map<string, CellPiece>>(() => fenToGrid(initialFen));
  const [turn, setTurn] = useState<Color>(() => (initialFen.split(' ')[1] === 'b' ? 'b' : 'w'));
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [brush, setBrush] = useState<CellPiece | 'pick'>('pick');
  const [fenInput, setFenInput] = useState<string>(initialFen);

  const currentFen = useMemo(() => gridToFen(boardMap, turn), [boardMap, turn]);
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
      return; // Pawns cannot be placed on 1st or 8th rank
    }
    const next = new Map(boardMap);
    if (piece === null) {
      next.delete(sq);
    } else {
      // Keep only 1 King per color automatically when placing a King!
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
    if (brush === 'pick') {
      setSelectedSquare((cur) => (cur === sq ? null : sq));
      return;
    }
    placeOnSquare(sq, brush);
  };

  const applyPreset = (fen: string) => {
    const nextMap = fenToGrid(fen);
    setSelectedSquare(null);
    commitGrid(nextMap, 'w');
    setTurn('w');
  };

  const squares: string[] = [];
  for (let r = 8; r >= 1; r--) {
    for (let f = 0; f < 8; f++) {
      squares.push(`${FILES[f]}${r}`);
    }
  }

  return (
    <div className="custom-editor-wrap stack-sm">
      <div className="editor-top-tools row-wrap gap-xs align-center">
        <button
          type="button"
          className={`chip-btn chip-xs ${brush === 'pick' ? 'active' : ''}`}
          onClick={() => setBrush('pick')}
        >
          👆 Clicar & Trocar Peça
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
          onClick={() => applyPreset('4k3/8/8/8/8/8/8/4K3 w - - 0 1')}
        >
          Só 2 Reis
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

      {/* Paint Palette OR Quick Piece Picker when a square is clicked */}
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
              title={selectedSquare ? `Colocar ${item.label} em ${selectedSquare}` : `Pincel: ${item.label}`}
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

      <p className="muted-text" style={{ fontSize: '0.78rem', margin: 0 }}>
        {selectedSquare
          ? `📍 Casa ${selectedSquare.toUpperCase()} selecionada — clique em qualquer peça acima para colocar ou 🗑️ para remover.`
          : brush === 'pick'
            ? '👆 Clique em qualquer casa/peça do tabuleiro abaixo para escolher qual peça ela será!'
            : '🖌️ Modo pincel ativo — clique nas casas do tabuleiro para preencher.'}
      </p>

      {/* Interactive 8x8 Mini Editor Board */}
      <div className="editor-board-grid">
        {squares.map((sq) => {
          const piece = boardMap.get(sq);
          const light = isLightSquare(sq);
          const isSel = selectedSquare === sq;
          return (
            <button
              key={sq}
              type="button"
              className={`editor-sq ${light ? 'sq-light' : 'sq-dark'} ${isSel ? 'editor-sq-selected' : ''}`}
              onClick={() => handleSquareClick(sq)}
              title={sq}
            >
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

      {/* Status + Optional FEN Paste */}
      <div className="stack-xs">
        <div className="row-wrap gap-xs align-center">
          <input
            type="text"
            className="text-input mono flex-1"
            style={{ fontSize: '0.76rem' }}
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
            placeholder="Ou cole uma FEN aqui..."
          />
        </div>
        {validation.valid ? (
          <span className="text-green" style={{ fontSize: '0.8rem' }}>
            ✅ Layout válido e pronto para jogar!
          </span>
        ) : (
          <span className="error-text">⚠️ {validation.error}</span>
        )}
      </div>
    </div>
  );
};
