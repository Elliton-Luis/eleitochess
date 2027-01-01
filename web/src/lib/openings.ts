export interface DetectedOpening {
  name: string;
  eco: string;
  bookPlies: number;
  tip: string;
}

interface OpeningEntry {
  moves: string[];
  eco: string;
  name: string;
  tip: string;
}

/**
 * Curated Portuguese Opening Book for educational post-game detection.
 * Longest matching prefix wins!
 */
const OPENINGS: ReadonlyArray<OpeningEntry> = [
  // Deep variations first (longest prefix wins automatically via sort/scan)
  {
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'],
    eco: 'C50',
    name: 'Abertura Italiana (Giuoco Piano)',
    tip: 'Luta clássica pelo centro com desenvolvimento rápido e ataque em f7.',
  },
  {
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'],
    eco: 'C55',
    name: 'Defesa dos Dois Cavalos',
    tip: 'Contra-ataque imediato das Pretas em e4 — posições táticas e afiadas.',
  },
  {
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'],
    eco: 'C70',
    name: 'Abertura Espanhola (Ruy López — Morphy)',
    tip: 'Pressão estratégica de longo prazo sobre o centro e o peão de e5.',
  },
  {
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'],
    eco: 'C60',
    name: 'Abertura Espanhola (Ruy López)',
    tip: 'Uma das aberturas mais sólidas e respeitadas da história do xadrez.',
  },
  {
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4'],
    eco: 'C44',
    name: 'Abertura Escocesa',
    tip: 'Abre o centro imediatamente buscando jogo livre e ativo para as peças.',
  },
  {
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6'],
    eco: 'C47',
    name: 'Abertura dos Quatro Cavalos',
    tip: 'Desenvolvimento simétrico e seguro — atenção para não perder a iniciativa.',
  },
  {
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'],
    eco: 'C50',
    name: 'Abertura Italiana',
    tip: 'Bispo mira o ponto mais fraco das Pretas (f7) enquanto prepara o roque.',
  },
  {
    moves: ['e4', 'e5', 'Qh5'],
    eco: 'C20',
    name: 'Ataque Wayward (Tentativa de Mate do Pastor)',
    tip: 'Sair cedo com a Dama ameaça f7/e5, mas pode perder tempos se o rival defender bem.',
  },
  {
    moves: ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5'],
    eco: 'C23',
    name: 'Ataque do Mate do Pastor',
    tip: 'Ameaça mate em f7! Defenda e5 primeiro (Nc6) e depois expulse a Dama com g6/Nf6.',
  },
  {
    moves: ['e4', 'e5', 'f4'],
    eco: 'C30',
    name: 'Gambito do Rei',
    tip: 'Sacrifica um peão lateral para abrir a coluna f e atacar o Rei adversário.',
  },
  {
    moves: ['e4', 'e5', 'Nc3'],
    eco: 'C25',
    name: 'Abertura Vienense',
    tip: 'Desenvolvimento flexível preparando f4 sem bloquear o peão de f.',
  },
  {
    moves: ['e4', 'e5', 'Nf3', 'Nf6'],
    eco: 'C42',
    name: 'Defesa Petrov (Russa)',
    tip: 'Contra-ataque sólido e simétrico muito usado por grandes mestres.',
  },
  {
    moves: ['e4', 'e5', 'Nf3', 'd6'],
    eco: 'C41',
    name: 'Defesa Philidor',
    tip: 'Estrutura resistente em e5, porém pode deixar o Bispo de f8 passivo.',
  },
  {
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4'],
    eco: 'B54',
    name: 'Defesa Siciliana Aberta',
    tip: 'Batalha assimétrica: Brancas buscam ataque ao Rei, Pretas contra-atacam na ala da Dama.',
  },
  {
    moves: ['e4', 'c5', 'Nf3', 'Nc6'],
    eco: 'B30',
    name: 'Defesa Siciliana Clássica',
    tip: 'Luta desequilibrada pelo controle da casa d4 e chances de vitória pros dois lados.',
  },
  {
    moves: ['e4', 'c5', 'c3'],
    eco: 'B22',
    name: 'Siciliana Alapin',
    tip: 'Brancas preparam um centro forte com d4 evitando as linhas mais caóticas.',
  },
  {
    moves: ['e4', 'c5'],
    eco: 'B20',
    name: 'Defesa Siciliana',
    tip: 'A resposta mais combativa contra 1.e4 — evita simetria desde o lance 1.',
  },
  {
    moves: ['e4', 'e6', 'd4', 'd5'],
    eco: 'C00',
    name: 'Defesa Francesa',
    tip: 'Sólida contra-estrutura no centro; o desafio das Pretas é ativar o Bispo de c8.',
  },
  {
    moves: ['e4', 'e6'],
    eco: 'C00',
    name: 'Defesa Francesa',
    tip: 'Prepara d5 para desafiar o centro branco com segurança.',
  },
  {
    moves: ['e4', 'c6', 'd4', 'd5'],
    eco: 'B12',
    name: 'Defesa Caro-Kann',
    tip: 'Muito sólida: desafia o centro mantendo o Bispo de casas claras livre.',
  },
  {
    moves: ['e4', 'c6'],
    eco: 'B10',
    name: 'Defesa Caro-Kann',
    tip: 'Defesa estratégica focada em estrutura de peões impecável.',
  },
  {
    moves: ['e4', 'd5'],
    eco: 'B01',
    name: 'Defesa Escandinava',
    tip: 'Questiona e4 imediatamente para abrir linhas rápidas.',
  },
  {
    moves: ['e4', 'd6', 'd4', 'Nf6'],
    eco: 'B07',
    name: 'Defesa Pirc',
    tip: 'Hipermoderna: deixa as Brancas ocuparem o centro para atacá-lo depois.',
  },
  {
    moves: ['e4', 'Nf6'],
    eco: 'B02',
    name: 'Defesa Alekhine',
    tip: 'Provoca o avanço dos peões brancos para torná-los alvos no meio-jogo.',
  },
  {
    moves: ['d4', 'd5', 'c4', 'e6'],
    eco: 'D30',
    name: 'Gambito da Dama Recusado',
    tip: 'Clássico estratégico com luta intensa pelas colunas centrais.',
  },
  {
    moves: ['d4', 'd5', 'c4', 'c6'],
    eco: 'D10',
    name: 'Defesa Eslava',
    tip: 'Sustenta d5 sem prender o Bispo de casas claras das Pretas.',
  },
  {
    moves: ['d4', 'd5', 'c4', 'dxc4'],
    eco: 'D20',
    name: 'Gambito da Dama Aceito',
    tip: 'Pretas cedem o centro temporariamente em troca de desenvolvimento livre.',
  },
  {
    moves: ['d4', 'd5', 'c4'],
    eco: 'D06',
    name: 'Gambito da Dama',
    tip: 'Oferece o peão c4 para desviar o peão central d5 das Pretas.',
  },
  {
    moves: ['d4', 'd5', 'Bf4'],
    eco: 'D00',
    name: 'Sistema Londres',
    tip: 'Estrutura piramidal muito sólida, fácil de lembrar e difícil de punir.',
  },
  {
    moves: ['d4', 'Nf6', 'Bf4'],
    eco: 'A45',
    name: 'Sistema Londres',
    tip: 'Setup sólido com Bispo ativo em f4 e pirâmide c3-d4-e3.',
  },
  {
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7'],
    eco: 'E60',
    name: 'Defesa Índia do Rei',
    tip: 'Dinâmica e agressiva: Pretas preparam contra-ataque feroz com e5 ou c5.',
  },
  {
    moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'],
    eco: 'E20',
    name: 'Defesa Nimzo-Índia',
    tip: 'Crava o Cavalo em c3 para controlar a casa vital e4.',
  },
  {
    moves: ['d4', 'Nf6', 'c4'],
    eco: 'A50',
    name: 'Defesa Índia',
    tip: 'Controle flexível do centro com peças antes de definir os peões.',
  },
  {
    moves: ['c4'],
    eco: 'A10',
    name: 'Abertura Inglesa',
    tip: 'Controla d5 pelo flanco e leva a posições ricas e estratégicas.',
  },
  {
    moves: ['Nf3'],
    eco: 'A04',
    name: 'Abertura Réti',
    tip: 'Desenvolvimento hipermoderno mantendo todas as opções de peões abertas.',
  },
  {
    moves: ['e4', 'e5'],
    eco: 'C20',
    name: 'Abertura Aberta (Peão do Rei)',
    tip: 'Jogo direto pelo centro e desenvolvimento rápido das peças menores.',
  },
  {
    moves: ['d4', 'd5'],
    eco: 'D00',
    name: 'Abertura Fechada (Peão da Dama)',
    tip: 'Foco em estrutura de peões, espaço e manobras estratégicas.',
  },
];

export function detectOpening(sans: string[]): DetectedOpening | null {
  let best: OpeningEntry | null = null;
  for (const entry of OPENINGS) {
    if (sans.length < entry.moves.length) continue;
    let matches = true;
    for (let i = 0; i < entry.moves.length; i++) {
      if (sans[i] !== entry.moves[i]) {
        matches = false;
        break;
      }
    }
    if (matches && (!best || entry.moves.length > best.moves.length)) {
      best = entry;
    }
  }
  if (!best) return null;
  return {
    name: best.name,
    eco: best.eco,
    bookPlies: best.moves.length,
    tip: best.tip,
  };
}
