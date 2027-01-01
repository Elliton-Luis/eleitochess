import {
  getBoardPieces,
  getLegalTargetsFromSquare,
  tryApplyMove,
  type PieceSymbol,
} from '@eleitochess/shared';

const PIECE_NAME_PT: Record<PieceSymbol, string> = {
  p: 'Peão',
  n: 'Cavalo',
  b: 'Bispo',
  r: 'Torre',
  q: 'Dama',
  k: 'Rei',
};

const PIECE_VAL: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

const CENTER_SQUARES = new Set(['d4', 'e4', 'd5', 'e5']);
const EXTENDED_CENTER = new Set(['c3', 'd3', 'e3', 'f3', 'c4', 'f4', 'c5', 'f5', 'c6', 'd6', 'e6', 'f6']);

/**
 * Generates a clear, human-readable Portuguese explanation of WHY a chess move was played,
 * combining board geometry, tactics (checks, forks, captures, development, castling) and Stockfish PV.
 */
export function explainChessMove(
  fenBefore: string,
  from: string,
  to: string,
  promotion?: 'q' | 'r' | 'b' | 'n',
  pv?: string[]
): string {
  const applied = tryApplyMove(fenBefore, from, to, promotion);
  if (!applied) return `Jogou ${from}→${to}.`;

  const reasons: string[] = [];
  const pName = PIECE_NAME_PT[applied.piece];

  // 1. Checkmate / Check
  if (applied.gameEnd?.reason === 'checkmate') {
    return `Xeque-mate com ${applied.san}! O Rei não tem nenhuma casa de fuga.`;
  }

  // 2. Castling
  if (applied.san === 'O-O') {
    reasons.push('Roque curto: coloca o Rei em segurança atrás dos peões e ativa a Torre');
  } else if (applied.san === 'O-O-O') {
    reasons.push('Roque grande: protege o Rei e traz a Torre direto para o centro');
  }

  // 3. Promotion
  if (applied.promotion) {
    reasons.push(`Promove o Peão para ${PIECE_NAME_PT[applied.promotion]} ganhando enorme força de ataque`);
  }

  // 4. Captures
  if (applied.captured) {
    const capName = PIECE_NAME_PT[applied.captured];
    const diff = PIECE_VAL[applied.captured] - PIECE_VAL[applied.piece];
    if (diff > 0) {
      reasons.push(`Captura vantajosa do seu ${capName} em ${to} com o ${pName}`);
    } else {
      reasons.push(`Captura o ${capName} em ${to} para simplificar e abrir linhas`);
    }
  }

  // 5. Check
  if (applied.inCheck) {
    reasons.push(`Dá xeque no seu Rei, forçando defesa imediata`);
  }

  // 6. Fork / Attacking valuable pieces from the new square
  // Temporarily flip turn in FEN to check what the moved piece now attacks!
  const fenParts = applied.fenAfter.split(' ');
  const sameSideFen = [fenParts[0], applied.color, '-', '-', '0', '1'].join(' ');
  const nextTargets = getLegalTargetsFromSquare(sameSideFen, to);
  const afterPieces = getBoardPieces(applied.fenAfter);
  const attackedValuable = nextTargets
    .filter((t) => t.isCapture)
    .map((t) => afterPieces.find((p) => p.square === t.to))
    .filter((p): p is NonNullable<typeof p> => Boolean(p && p.color !== applied.color && p.type !== 'p'));

  if (attackedValuable.length >= 2) {
    const names = attackedValuable.slice(0, 2).map((p) => PIECE_NAME_PT[p.type]).join(' e ');
    reasons.push(`Aplica um ataque duplo (garfo) ameaçando ${names} ao mesmo tempo`);
  } else if (attackedValuable.length === 1 && !applied.captured) {
    const target = attackedValuable[0];
    if (PIECE_VAL[target.type] >= 5) {
      reasons.push(`Ataca diretamente o seu ${PIECE_NAME_PT[target.type]} em ${target.square}`);
    }
  }

  // 7. Development & Center control
  if (reasons.length === 0) {
    const fromRank = Number(from[1]);
    const isBackRank = (applied.color === 'w' && fromRank === 1) || (applied.color === 'b' && fromRank === 8);

    if (CENTER_SQUARES.has(to)) {
      reasons.push(`Domina o centro com ${pName} em ${to}, restringindo o espaço do adversário`);
    } else if (isBackRank && (applied.piece === 'n' || applied.piece === 'b')) {
      reasons.push(`Desenvolve o ${pName} para uma casa ativa (${to}) preparando o roque`);
    } else if (applied.piece === 'p') {
      reasons.push(`Avança o Peão para ${to} para ganhar espaço e abrir diagonais`);
    } else if (EXTENDED_CENTER.has(to)) {
      reasons.push(`Reposiciona ${pName} para ${to}, melhorando a coordenação das peças`);
    } else {
      reasons.push(`Lance posicional (${applied.san}) reforçando a defesa e preparando contra-ataque`);
    }
  }

  let explanation = `${applied.san} — ${reasons.slice(0, 2).join('. ')}.`;

  // Mention expected continuation if PV has next move
  if (pv && pv.length >= 2 && !applied.gameEnd) {
    const replyUci = pv[1];
    const replyApplied = tryApplyMove(
      applied.fenAfter,
      replyUci.slice(0, 2),
      replyUci.slice(2, 4),
      replyUci[4] as 'q' | 'r' | 'b' | 'n' | undefined
    );
    if (replyApplied) {
      explanation += ` Resposta mais esperada: ${replyApplied.san}.`;
    }
  }

  return explanation;
}

/**
 * Formats a UCI move into readable SAN given a FEN.
 */
export function uciToSan(fen: string, uci: string | null): string | null {
  if (!uci || uci.length < 4) return null;
  const applied = tryApplyMove(
    fen,
    uci.slice(0, 2),
    uci.slice(2, 4),
    uci[4] as 'q' | 'r' | 'b' | 'n' | undefined
  );
  return applied?.san ?? `${uci.slice(0, 2)}→${uci.slice(2, 4)}`;
}
