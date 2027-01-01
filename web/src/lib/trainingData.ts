import { replaySanMovesToFen, tryApplyMove, type Color } from '@eleitochess/shared';

export type PuzzleCategory = 'mate1' | 'theres-mate' | 'patterns';

export interface ChessPuzzle {
  id: string;
  category: PuzzleCategory;
  title: string;
  subtitle: string;
  /** Difficulty tag (e.g. 'Fácil', 'Médio', 'Difícil', 'Mestre') */
  difficulty: string;
  rating?: number;
  themes?: string[];
  /** Starting FEN where the player must find the winning move(s) */
  fen: string;
  /** Side the player plays as */
  playerColor: Color;
  /** Forced sequence of UCI moves: [playerMove1, oppReply1, playerMove2, oppReply2, ...] */
  solution: string[];
  /** Helpful hint without giving away the exact square immediately */
  hint: string;
  /** Coach explanation shown when solved */
  explanation: string;
  /** If true, hides move count ("Há Mate!" mystery mode) */
  hideMoveCount?: boolean;
}

export interface OpeningLessonStep {
  /** UCI move */
  uci: string;
  /** Coach explanation shown after this move is played */
  note: string;
}

export interface OpeningLesson {
  id: string;
  name: string;
  tag: string;
  playerColor: Color;
  description: string;
  goal: string;
  /** Alternating moves starting from classic position (index 0 = White move 1, index 1 = Black move 1, ...) */
  steps: OpeningLessonStep[];
}

export interface EndgameScenario {
  id: string;
  name: string;
  difficulty: string;
  fen: string;
  playerColor: Color;
  description: string;
  tip: string;
}

/**
 * Curated Mate-in-1 puzzles (100% verified checkmates).
 */
export const MATE_IN_1_PUZZLES: ReadonlyArray<ChessPuzzle> = [
  {
    id: 'm1-backrank',
    category: 'mate1',
    title: 'Mate do Corredor',
    subtitle: 'Os peões prendem o Rei na última fileira.',
    difficulty: 'Fácil',
    fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
    playerColor: 'w',
    solution: ['d1d8'],
    hint: 'Use a Torre para atacar a 8ª fileira desprotegida.',
    explanation: 'Rd8# — O Rei preto está trancado pelos próprios peões em f7, g7 e h7!',
  },
  {
    id: 'm1-kiss-death',
    category: 'mate1',
    title: 'O Beijo da Morte (f7)',
    subtitle: 'Dama e Bispo miram o ponto mais fraco das Pretas.',
    difficulty: 'Fácil',
    fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
    playerColor: 'w',
    solution: ['h5f7'],
    hint: 'A casa f7 é defendida apenas pelo Rei preto.',
    explanation: 'Qxf7# — A Dama entra colada no Rei apoiada pelo Bispo de c4!',
  },
  {
    id: 'm1-smothered-1',
    category: 'mate1',
    title: 'Mate Afogado em 1 (Smothered)',
    subtitle: 'O Rei está cercado pelas próprias peças.',
    difficulty: 'Fácil',
    fen: '6rk/6pp/8/4N3/8/8/6PP/6K1 w - - 0 1',
    playerColor: 'w',
    solution: ['e5f7'],
    hint: 'Apenas o Cavalo consegue saltar por cima e dar xeque no Rei encurralado.',
    explanation: 'Nf7# — Clássico Smothered Mate: a Torre em g8 e os peões bloqueiam todas as fugas!',
  },
  {
    id: 'm1-arabian-1',
    category: 'mate1',
    title: 'Mate Árabe em 1',
    subtitle: 'Coordenação perfeita entre Torre e Cavalo no canto.',
    difficulty: 'Fácil',
    fen: '7k/R7/5N2/8/8/8/8/6K1 w - - 0 1',
    playerColor: 'w',
    solution: ['a7h7'],
    hint: 'O Cavalo em f6 protege h7 e tira a fuga em g8.',
    explanation: 'Rh7# — Mate Árabe: o Cavalo protege a Torre e corta a única saída do Rei!',
  },
  {
    id: 'm1-bishop-queen',
    category: 'mate1',
    title: 'Bateria Dama + Bispo em g7',
    subtitle: 'Ataque direto ao roque enfraquecido.',
    difficulty: 'Fácil',
    fen: '6k1/5p1p/5QpB/8/8/8/5PPP/6K1 w - - 0 1',
    playerColor: 'w',
    solution: ['f6g7'],
    hint: 'O Bispo em h6 domina as casas escuras ao redor do Rei.',
    explanation: 'Qg7# — A Dama entra em g7 apoiada pelo Bispo de h6, sem defesa possível!',
  },
  {
    id: 'm1-black-corridor',
    category: 'mate1',
    title: 'Corredor de Pretas',
    subtitle: 'Sua vez de Pretas — puna a 1ª fileira fraca!',
    difficulty: 'Fácil',
    fen: '3r2k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1',
    playerColor: 'b',
    solution: ['d8d1'],
    hint: 'Desça com a Torre até a 1ª fileira.',
    explanation: 'Rd1# — As Brancas não abriram um respiro ("luft") para o Rei e levaram mate na 1ª fileira!',
  },
  {
    id: 'm1-bishop-knight-corner',
    category: 'mate1',
    title: 'Dois Bispos Cruzados em 1',
    subtitle: 'Os dois Bispos fecham todas as rotas do roque grande!',
    difficulty: 'Médio',
    fen: '2kr3r/p2n1ppp/2p5/8/1bB2B2/2N5/PPP2PPP/2KR3R w - - 0 1',
    playerColor: 'w',
    solution: ['c4a6'],
    hint: 'O Bispo em f4 já corta b8 — feche o X com o outro Bispo!',
    explanation: 'Ba6# — Os dois Bispos cruzados cortam todas as fugas do Rei em c8!',
  },
];

/**
 * "Há Mate!" — Mystery forced checkmates (1, 2 or 3 moves — player doesn't know how many!).
 */
export const THERES_MATE_PUZZLES: ReadonlyArray<ChessPuzzle> = [
  {
    id: 'tm-opera-2',
    category: 'theres-mate',
    title: 'Há Mate! (Estilo Morphy)',
    subtitle: 'Não dizemos em quantos lances — calcule até o xeque-mate!',
    difficulty: 'Médio',
    hideMoveCount: true,
    fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 1 16',
    playerColor: 'w',
    solution: ['b3b8', 'd7b8', 'd1d8'],
    hint: 'Sacrifique a peça mais valiosa para desviar o defensor de d8!',
    explanation: '1. Qb8+!! Nxb8 2. Rd8# — O famoso Mate da Ópera de Paul Morphy (1858)!',
  },
  {
    id: 'tm-simple-2',
    category: 'theres-mate',
    title: 'Há Mate! (Rede de Mate na Coluna h)',
    subtitle: 'Encontre o lance forçado que leva ao mate.',
    difficulty: 'Médio',
    hideMoveCount: true,
    fen: '5rk1/5p1p/5BpQ/8/8/8/5PPP/6K1 w - - 0 1',
    playerColor: 'w',
    solution: ['h6g7'],
    hint: 'A casa g7 está sem defesa!',
    explanation: 'Qg7# — Às vezes o mate forçado está bem na sua frente em 1 lance!',
  },
  {
    id: 'tm-rook-queen-2',
    category: 'theres-mate',
    title: 'Há Mate! (Escada Real)',
    subtitle: 'Não importa quantos lances — não deixe o Rei escapar!',
    difficulty: 'Médio',
    hideMoveCount: true,
    fen: '6k1/5ppp/8/8/8/8/1Q4PP/4R1K1 w - - 0 1',
    playerColor: 'w',
    solution: ['e1e8'],
    hint: 'A última fileira está completamente aberta.',
    explanation: 'Re8# — Mate instantâneo na 8ª fileira!',
  },
];

/**
 * Specific Tactical Finishes & Famous Checkmate Patterns
 * (Smothered Mate / Philidor's Legacy, Opera Mate, Anastasia's Mate, Arabian Mate, Damiano, Boden!)
 */
export const PATTERN_FINISH_PUZZLES: ReadonlyArray<ChessPuzzle> = [
  {
    id: 'pat-smothered-philidor',
    category: 'patterns',
    title: '🐴 Smothered Mate (Legado de Philidor)',
    subtitle: 'O mate mais famoso do xadrez: sacrifício de Dama + Mate Afogado!',
    difficulty: 'Difícil',
    themes: ['Smothered Mate', 'Sacrifício de Dama', 'Xeque Duplo'],
    fen: 'r6k/6pp/8/6N1/2Q5/B7/5PPP/6K1 w - - 0 1',
    playerColor: 'w',
    solution: ['g5f7', 'h8g8', 'f7h6', 'g8h8', 'c4g8', 'a8g8', 'h6f7'],
    hint: 'Comece com xeque de Cavalo em f7, depois xeque duplo em h6 e sacrifique a Dama em g8!',
    explanation:
      '1. Nf7+ Kg8 2. Nh6+! (xeque duplo!) Kh8 3. Qg8+!! Rxg8 4. Nf7# — O lendário Smothered Mate (Mate Afogado)!',
  },
  {
    id: 'pat-smothered-quick',
    category: 'patterns',
    title: '🐴 Smothered Mate (Sacrifício Direto em 2)',
    subtitle: 'Sacrifique a Dama para trancar o Rei e finalizar de Cavalo!',
    difficulty: 'Médio',
    themes: ['Smothered Mate', 'Mate em 2'],
    fen: 'r6k/6pp/7N/8/2Q5/8/5PPP/6K1 w - - 0 1',
    playerColor: 'w',
    solution: ['c4g8', 'a8g8', 'h6f7'],
    hint: 'A Torre em a8 é obrigada a capturar se você sacrificar a Dama em g8!',
    explanation:
      '1. Qg8+!! Rxg8 2. Nf7# — A Torre preta bloqueia a única casa de fuga do próprio Rei!',
  },
  {
    id: 'pat-anastasia-forced',
    category: 'patterns',
    title: '⚔️ Mate de Anastásia em 2',
    subtitle: 'Cavalo em e7 corta g8 e g6 — sacrifique a Dama em h7!',
    difficulty: 'Médio',
    themes: ['Mate de Anastásia', 'Sacrifício de Dama'],
    fen: '5rk1/1p2Nppp/8/8/4R3/7Q/5PPP/6K1 w - - 0 1',
    playerColor: 'w',
    solution: ['h3h7', 'g8h7', 'e4h4'],
    hint: 'Sacrifique a Dama em h7 para atrair o Rei e dar mate com a Torre em h4!',
    explanation:
      '1. Qxh7+!! Kxh7 2. Rh4# — Mate de Anastásia clássico: o Cavalo em e7 tira as casas g8 e g6!',
  },
  {
    id: 'pat-opera',
    category: 'patterns',
    title: '🎭 Mate da Ópera (Paul Morphy)',
    subtitle: 'Sacrifício de Dama para abrir a coluna d para a Torre!',
    difficulty: 'Médio',
    themes: ['Mate da Ópera', 'Desvio'],
    fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 1 16',
    playerColor: 'w',
    solution: ['b3b8', 'd7b8', 'd1d8'],
    hint: 'Desvie o Cavalo de d7 sacrificando a Dama em b8!',
    explanation:
      '1. Qb8+!! Nxb8 2. Rd8# — Bispo em g5 e Torre em d8 formam o Mate da Ópera!',
  },
  {
    id: 'pat-arabian-pure',
    category: 'patterns',
    title: '🏜️ Mate Árabe Forçado',
    subtitle: 'Torre e Cavalo cercam o Rei na quina do tabuleiro.',
    difficulty: 'Médio',
    themes: ['Mate Árabe', 'Torre + Cavalo'],
    fen: '5r1k/R6p/5N2/8/8/8/6PP/6K1 w - - 0 1',
    playerColor: 'w',
    solution: ['a7h7'],
    hint: 'O Cavalo em f6 protege h7 e tira g8!',
    explanation: 'Rxh7# — O Cavalo protege a Torre em h7 e fecha a única casa de fuga (g8)!',
  },
  {
    id: 'pat-damiano',
    category: 'patterns',
    title: '👑 Mate de Damiano em 2',
    subtitle: 'Dama apoiada pelo peão em f6 força mate inevitável em g7!',
    difficulty: 'Difícil',
    themes: ['Mate de Damiano', 'Peão Avançado'],
    fen: '5rk1/5p1p/5Pp1/8/8/7Q/5PP1/5R1K w - - 0 1',
    playerColor: 'w',
    solution: ['h3h6', 'f8e8', 'h6g7'],
    hint: 'O peão em f6 já tira g7 e e7 — leve a Dama para h6!',
    explanation: '1. Qh6! ameaça Qg7# inevitável!',
  },
  {
    id: 'pat-boden',
    category: 'patterns',
    title: '✝️ Mate de Boden (Dois Bispos Cruzados)',
    subtitle: 'Sacrifique a Dama em c6 para deixar os dois Bispos em X fatal!',
    difficulty: 'Difícil',
    themes: ['Mate de Boden', 'Dois Bispos', 'Sacrifício de Dama'],
    fen: '2kr3r/pp1n1ppp/2p5/8/1bB2B2/2N2Q2/PPP2PPP/2KR3R w - - 0 1',
    playerColor: 'w',
    solution: ['f3c6', 'b7c6', 'c4a6'],
    hint: 'Sacrifique a Dama em c6 para abrir a diagonal a6–c8 para o Bispo!',
    explanation:
      '1. Qxc6+!! bxc6 2. Ba6# — Clássico Mate de Boden: os dois Bispos em X (a6 + f4) fecham todas as saídas!',
  },
];

/**
 * Also include the forced 2-3 move puzzles in "Há Mate!" so the mystery pool is rich and varied!
 */
export const ALL_THERES_MATE_PUZZLES: ReadonlyArray<ChessPuzzle> = [
  ...THERES_MATE_PUZZLES,
  {
    ...PATTERN_FINISH_PUZZLES[0],
    id: 'tm-philidor-mystery',
    category: 'theres-mate',
    title: 'Há Mate! (Desafio Mestre)',
    subtitle: 'Existe xeque-mate forçado — encontre a sequência completa!',
    hideMoveCount: true,
  },
  {
    ...PATTERN_FINISH_PUZZLES[2],
    id: 'tm-anastasia-mystery',
    category: 'theres-mate',
    title: 'Há Mate! (Coluna h)',
    subtitle: 'Existe xeque-mate forçado — não perca o ritmo!',
    hideMoveCount: true,
  },
  {
    ...PATTERN_FINISH_PUZZLES[6],
    id: 'tm-boden-mystery',
    category: 'theres-mate',
    title: 'Há Mate! (Roque Grande)',
    subtitle: 'Existe xeque-mate forçado contra o Rei em c8!',
    hideMoveCount: true,
  },
  {
    ...MATE_IN_1_PUZZLES[2],
    id: 'tm-smother-1-mystery',
    category: 'theres-mate',
    title: 'Há Mate! (Canto Fechado)',
    subtitle: 'Existe xeque-mate forçado — calcule com calma!',
    hideMoveCount: true,
  },
];

/**
 * Hard curated fallback if user is offline when opening "Desafio do Dia".
 */
export const HARD_DAILY_FALLBACK: ChessPuzzle = {
  id: 'daily-hard-fallback',
  category: 'patterns',
  title: '🔥 Desafio Difícil (Legado de Philidor)',
  subtitle: 'Sequência forçada de 4 lances com sacrifício de Dama e Smothered Mate!',
  difficulty: 'Mestre (~2150)',
  rating: 2150,
  themes: ['Smothered Mate', 'Sacrifício de Dama', 'Xeque Duplo'],
  fen: 'r6k/6pp/8/6N1/2Q5/B7/5PPP/6K1 w - - 0 1',
  playerColor: 'w',
  solution: ['g5f7', 'h8g8', 'f7h6', 'g8h8', 'c4g8', 'a8g8', 'h6f7'],
  hint: 'Combine xeque de Cavalo, xeque duplo e um sacrifício espetacular da Dama em g8!',
  explanation:
    '1. Nf7+ Kg8 2. Nh6+ Kh8 3. Qg8+!! Rxg8 4. Nf7# — Um dos mates mais brilhantes da história!',
};

/**
 * Interactive Opening Trainer (Alien Gambit, Caro-Kann, Fried Liver, Italiana, Londres, Siciliana, Gambito da Dama, Anti-Pastor!)
 */
export const OPENING_LESSONS: ReadonlyArray<OpeningLesson> = [
  {
    id: 'op-alien-gambit',
    name: '👽 Alien Gambit (vs Caro-Kann)',
    tag: 'Ataque Selvagem · Brancas',
    playerColor: 'w',
    description:
      'O famoso gambito moderno contra a Caro-Kann: sacrifica o Cavalo em f7 para destruir o Rei preto e lançar um ataque imparável!',
    goal: 'Aprenda a armar e executar o sacrifício 6. Nxf7! e dominar o centro contra o Rei exposto.',
    steps: [
      { uci: 'e2e4', note: 'Comece dominando o centro com 1. e4.' },
      { uci: 'c7c6', note: 'O rival responde com a Defesa Caro-Kann (1... c6).' },
      { uci: 'd2d4', note: 'Ocupe todo o centro com 2. d4!' },
      { uci: 'd7d5', note: 'As Pretas desafiam seu peão de e4 com 2... d5.' },
      { uci: 'b1c3', note: 'Defenda e4 desenvolvendo o Cavalo (3. Nc3).' },
      { uci: 'd5e4', note: 'O rival troca no centro (3... dxe4).' },
      { uci: 'c3e4', note: 'Retome centralizando o Cavalo (4. Nxe4).' },
      { uci: 'g8f6', note: 'As Pretas atacam seu Cavalo com 4... Nf6 — agora começa a magia!' },
      {
        uci: 'e4g5',
        note: '👽 5. Ng5! A jogada assinatura do Alien Gambit: mira f7 e provoca o rival a jogar h6.',
      },
      { uci: 'h7h6', note: 'O rival cai na provocação e expulsa seu Cavalo com 5... h6!' },
      {
        uci: 'g5f7',
        note: '👽💥 6. Nxf7!! O SACRIFÍCIO ALIEN GAMBIT! Destrói o roque preto e arrasta o Rei para o meio do fogo!',
      },
      { uci: 'e8f7', note: 'O Rei é obrigado a aceitar o Cavalo (6... Kxf7).' },
      {
        uci: 'g1f3',
        note: '7. Nf3! Agora você prepara Ne5+ e Bc4+ com vantagem brutal de desenvolvimento. Clique em "Jogar daqui vs Bot" para finalizar o ataque!',
      },
    ],
  },
  {
    id: 'op-caro-kann',
    name: '🛡️ Defesa Caro-Kann Clássica',
    tag: 'Sólida & Estratégica · Pretas',
    playerColor: 'b',
    description:
      'Uma das defesas mais seguras contra 1. e4: mantém a estrutura de peões impecável e desenvolve o Bispo de casas claras para fora da cadeia!',
    goal: 'Aprenda a linha principal com 4... Bf5 e o lance essencial 6... h6 criando fuga para o Bispo.',
    steps: [
      { uci: 'e2e4', note: 'As Brancas abrem com 1. e4.' },
      { uci: 'c7c6', note: '1... c6! Prepara d5 com apoio sólido de peão.' },
      { uci: 'd2d4', note: 'As Brancas ocupam o centro com 2. d4.' },
      { uci: 'd7d5', note: '2... d5! Questiona o centro branco imediatamente.' },
      { uci: 'b1c3', note: 'As Brancas defendem e4 com 3. Nc3.' },
      { uci: 'd5e4', note: '3... dxe4 — Troca limpa no centro abrindo espaço para suas peças.' },
      { uci: 'c3e4', note: 'As Brancas retomam com o Cavalo.' },
      {
        uci: 'c8f5',
        note: '4... Bf5! O segredo da Caro-Kann: tire o Bispo para fora ANTES de jogar e6!',
      },
      { uci: 'e4g3', note: 'As Brancas atacam seu Bispo com 5. Ng3.' },
      { uci: 'f5g6', note: '5... Bg6! Recua mantendo a diagonal vital h7–b1 sob controle.' },
      { uci: 'h2h4', note: 'As Brancas ameaçam prender seu Bispo com h5!' },
      {
        uci: 'h7h6',
        note: '6... h6! Lance profilático obrigatório: abre a casa h7 para o Bispo escapar se vier h5!',
      },
    ],
  },
  {
    id: 'op-fried-liver',
    name: '🔥 Ataque Fígado Frito (Fried Liver)',
    tag: 'Tática Mortal · Brancas',
    playerColor: 'w',
    description:
      'A armadilha tática mais letal da Abertura Italiana: sacrifica o Cavalo em f7 e dá garfo de Dama em f3!',
    goal: 'Punir 5... Nxd5? com 6. Nxf7!! e 7. Qf3+! ganhando ataque avassalador.',
    steps: [
      { uci: 'e2e4', note: '1. e4 — Controle imediato do centro.' },
      { uci: 'e7e5', note: 'As Pretas respondem simetricamente.' },
      { uci: 'g1f3', note: '2. Nf3 — Desenvolve atacando e5.' },
      { uci: 'b8c6', note: 'Pretas defendem e5.' },
      { uci: 'f1c4', note: '3. Bc4 — Bispo Italiano mirando o ponto fraco f7!' },
      { uci: 'g8f6', note: 'Defesa dos Dois Cavalos (3... Nf6).' },
      { uci: 'f3g5', note: '4. Ng5! Ataque duplo imediato em f7!' },
      { uci: 'd7d5', note: 'Pretas bloqueiam a diagonal com 4... d5.' },
      { uci: 'e4d5', note: '5. exd5 — Captura abrindo a coluna e.' },
      { uci: 'f6d5', note: 'O rival cai na armadilha clássica (5... Nxd5?)!' },
      { uci: 'g5f7', note: '🔥 6. Nxf7!! SACRIFÍCIO DO FÍGADO FRITO! Garfo em Dama e Torre!' },
      { uci: 'e8f7', note: 'O Rei é forçado a capturar em f7.' },
      {
        uci: 'd1f3',
        note: '7. Qf3+! Xeque no Rei + ataque triplo no Cavalo cravado em d5! Posição ganhadora!',
      },
    ],
  },
  {
    id: 'op-london',
    name: '🏰 Sistema Londres (Pirâmide)',
    tag: 'Fácil de Aprender · Brancas',
    playerColor: 'w',
    description:
      'Setup sólido que funciona contra quase tudo: Bispo em f4 fora da cadeia e pirâmide c3-d4-e3.',
    goal: 'Montar a estrutura clássica do Sistema Londres com desenvolvimento seguro.',
    steps: [
      { uci: 'd2d4', note: '1. d4 — Controle sólido do centro.' },
      { uci: 'd7d5', note: 'Pretas respondem 1... d5.' },
      { uci: 'c1f4', note: '2. Bf4! Marca registrada do Londres: desenvolve o Bispo antes de e3.' },
      { uci: 'g8f6', note: 'Pretas desenvolvem o Cavalo.' },
      { uci: 'e2e3', note: '3. e3 — Fecha a primeira metade da pirâmide e abre caminho pro Bispo f1.' },
      { uci: 'e7e6', note: 'Pretas preparam o desenvolvimento.' },
      { uci: 'g1f3', note: '4. Nf3 — Controla e5 e prepara o roque.' },
      { uci: 'f8d6', note: 'Pretas desafiam seu Bispo de f4.' },
      { uci: 'f4g3', note: '5. Bg3! Se o rival trocar em g3, você retoma hxg3 abrindo a coluna h da Torre!' },
      { uci: 'e8g8', note: 'Pretas fazem o roque.' },
      { uci: 'c2c3', note: '6. c3! Pirâmide completa c3-d4-e3 — sólida como uma fortaleza!' },
    ],
  },
  {
    id: 'op-anti-scholar',
    name: '🛡️ Destruindo o Mate do Pastor',
    tag: 'Defesa Essencial · Pretas',
    playerColor: 'b',
    description:
      'Nunca mais caia no Mate do Pastor! Aprenda a defender com calma e ganhar tempos em cima da Dama adversária.',
    goal: 'Defender e5 e f7 enquanto desenvolve suas peças com ganho de tempo.',
    steps: [
      { uci: 'e2e4', note: 'Brancas jogam 1. e4.' },
      { uci: 'e7e5', note: '1... e5 — Resposta clássica.' },
      { uci: 'd1h5', note: 'Brancas saem cedo com a Dama (2. Qh5), ameaçando e5 e f7!' },
      { uci: 'b8c6', note: '2... Nc6! NÃO jogue g6 ainda (senão Qxe5+ ganha sua Torre)! Defenda e5 primeiro!' },
      { uci: 'f1c4', note: 'Brancas agora ameaçam Mate do Pastor em f7 (Qxf7#).' },
      { uci: 'g7g6', note: '3... g6! Agora sim: fecha a ameaça em f7 e expulsa a Dama!' },
      { uci: 'h5f3', note: 'Brancas insistem ameaçando Qxf7# pela coluna f.' },
      { uci: 'g8f6', note: '4... Nf6! Bloqueia f7, desenvolve o Cavalo e deixa as Pretas com ótima posição!' },
    ],
  },
  {
    id: 'op-queens-gambit',
    name: '👑 Gambito da Dama',
    tag: 'Clássico Estratégico · Brancas',
    playerColor: 'w',
    description:
      'Oferece o peão lateral c4 para desviar o peão central d5 das Pretas e dominar o centro.',
    goal: 'Aprender a pressão central clássica com c4, Nc3 e Bg5.',
    steps: [
      { uci: 'd2d4', note: '1. d4 — Ocupa o centro.' },
      { uci: 'd7d5', note: 'Pretas respondem 1... d5.' },
      { uci: 'c2c4', note: '2. c4! O Gambito da Dama: ataca o peão central d5 pelo flanco.' },
      { uci: 'e7e6', note: 'Gambito da Dama Recusado (2... e6).' },
      { uci: 'b1c3', note: '3. Nc3 — Aumenta a pressão sobre d5 e controla e4.' },
      { uci: 'g8f6', note: 'Pretas reforçam d5.' },
      { uci: 'c1g5', note: '4. Bg5! Crava o Cavalo que defende d5 — pressão clássica de torneio!' },
    ],
  },
];

/**
 * Practical Endgames & Winning Middlegames — Jump straight into converting a win vs Stockfish!
 */
export const ENDGAME_SCENARIOS: ReadonlyArray<EndgameScenario> = [
  {
    id: 'eg-queen-mate',
    name: '👑 Final: Rei + Dama vs Rei',
    difficulty: 'Essencial',
    fen: '8/8/4k3/8/8/2Q5/8/4K3 w - - 0 1',
    playerColor: 'w',
    description: 'Treine encurralar o Rei adversário na borda e dar xeque-mate SEM deixar afogar!',
    tip: 'Use o "passo de cavalo" com a Dama para empurrar o Rei até a borda, depois traga seu Rei para dar o mate final.',
  },
  {
    id: 'eg-rook-mate',
    name: '🏰 Final: Rei + Torre vs Rei',
    difficulty: 'Fundamental',
    fen: '8/8/3k4/8/8/8/1R6/4K3 w - - 0 1',
    playerColor: 'w',
    description: 'O final técnico mais importante do xadrez: corte o Rei com a Torre e use a oposição.',
    tip: 'Mantenha a Torre cortando uma fileira e aproxime seu Rei até ficarem frente a frente (oposição), então dê xeque com a Torre!',
  },
  {
    id: 'eg-passed-pawn',
    name: '♟️ Final de Peão Passado (Oposição)',
    difficulty: 'Intermediário',
    fen: '8/5k2/8/4KP2/8/8/8/8 w - - 0 1',
    playerColor: 'w',
    description: 'Leve seu Rei na frente do peão para garantir a coroação em Dama e vencer!',
    tip: 'Regra de ouro: o Rei sempre vai NA FRENTE do peão (tente Kd6 ou Kf6 controlando as casas de promoção)!',
  },
  {
    id: 'eg-two-rooks',
    name: '🪜 Mate da Escadinha (2 Torres)',
    difficulty: 'Iniciante',
    fen: '8/8/8/4k3/8/8/R6R/4K3 w - - 0 1',
    playerColor: 'w',
    description: 'Alterne as duas Torres cortando fileira por fileira até empurrar o Rei para a 8ª!',
    tip: 'Uma Torre segura a fileira, a outra dá xeque na fileira acima — subindo como uma escada!',
  },
  {
    id: 'eg-mid-exchange',
    name: '⚔️ Meio-Jogo Ganho (Torre vs Bispo)',
    difficulty: 'Intermediário',
    fen: '3r2k1/pp3ppp/2n1b3/3p4/3P4/2N2N2/PP3PPP/2RR2K1 w - - 0 18',
    playerColor: 'w',
    description: 'Sem abertura! Comece direto no meio-jogo com qualidade a mais e converta a vitória contra o Stockfish.',
    tip: 'Troque peças (não peões!) para simplificar para um final onde suas duas Torres dominam.',
  },
  {
    id: 'eg-attack-convert',
    name: '🔥 Finalização de Ataque (Meio-Jogo)',
    difficulty: 'Difícil',
    fen: 'r4rk1/ppp2ppp/2n5/3q4/3P2b1/2PB1N2/PP3PPP/R2QR1K1 w - - 0 13',
    playerColor: 'w',
    description: 'Posição ativa de meio-jogo com peão extra e peças coordenadas — vença o Stockfish sem jogar a abertura!',
    tip: 'Explore a coluna e aberta, proteja o Rei e use o Bispo de d3 apontando para h7.',
  },
];

/**
 * Fetches today's REAL hard puzzle from Lichess Public API (`https://lichess.org/api/puzzle/daily`).
 * Reconstructs the exact starting FEN from the game PGN up to `initialPly`.
 * Falls back cleanly to our curated hard Master puzzle if offline or rate-limited!
 */
export async function fetchDailyLichessPuzzle(): Promise<{
  puzzle: ChessPuzzle;
  source: 'lichess' | 'offline';
}> {
  try {
    const res = await fetch('https://lichess.org/api/puzzle/daily', {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      game?: { pgn?: string };
      puzzle?: {
        id?: string;
        rating?: number;
        initialPly?: number;
        solution?: string[];
        themes?: string[];
      };
    };

    const pgn = data.game?.pgn?.trim();
    const initialPly = data.puzzle?.initialPly;
    const solution = data.puzzle?.solution;

    if (!pgn || typeof initialPly !== 'number' || !Array.isArray(solution) || solution.length === 0) {
      throw new Error('Incomplete Lichess daily puzzle payload');
    }

    const tokens = pgn
      .replace(/\{[^}]*\}/g, ' ')
      .replace(/\d+\.+/g, ' ')
      .trim()
      .split(/\s+/)
      .filter((t) => t && !['1-0', '0-1', '1/2-1/2', '*'].includes(t));

    const replayed = replaySanMovesToFen(tokens, initialPly);
    if (!replayed) {
      throw new Error('Could not reconstruct Lichess PGN');
    }

    const startFen = replayed.fen;
    const playerColor: Color = replayed.turn;

    // Validate first solution move is legal on startFen
    const firstUci = solution[0];
    const checkFirst = tryApplyMove(
      startFen,
      firstUci.slice(0, 2),
      firstUci.slice(2, 4),
      firstUci[4] as 'q' | 'r' | 'b' | 'n' | undefined
    );
    if (!checkFirst) {
      throw new Error('Solution mismatch on reconstructed FEN');
    }

    const rating = data.puzzle?.rating ?? 2000;
    const themes = (data.puzzle?.themes ?? []).slice(0, 4);

    return {
      source: 'lichess',
      puzzle: {
        id: `lichess-daily-${data.puzzle?.id ?? 'today'}`,
        category: 'patterns',
        title: `📅 Desafio do Dia Lichess (#${data.puzzle?.id ?? 'hoje'})`,
        subtitle: `Puzzle oficial ao vivo — Rating ${rating} (Difícil!)`,
        difficulty: rating >= 2000 ? `Mestre (${rating})` : `Difícil (${rating})`,
        rating,
        themes,
        fen: startFen,
        playerColor,
        solution,
        hint: `Procure o golpe tático mais forçante para as ${
          playerColor === 'w' ? 'Brancas' : 'Pretas'
        } (temas: ${themes.join(', ') || 'tática'}).`,
        explanation: `Excelente! Você resolveu o Desafio Oficial do Dia do Lichess (Rating ${rating})!`,
      },
    };
  } catch {
    return {
      source: 'offline',
      puzzle: HARD_DAILY_FALLBACK,
    };
  }
}
