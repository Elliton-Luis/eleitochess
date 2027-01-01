export type HelpCategoryId = 'all' | 'online' | 'controls' | 'rules' | 'analysis';

export interface HelpTopic {
  id: string;
  category: Exclude<HelpCategoryId, 'all'>;
  title: string;
  summary: string;
  bullets: string[];
  /** Explicit keywords & Portuguese/English synonyms for instant matching */
  keywords: string[];
  /** Visual badge shown on card */
  badge: string;
}

export const HELP_CATEGORIES: ReadonlyArray<{ id: HelpCategoryId; label: string }> = [
  { id: 'all', label: '✨ Tudo' },
  { id: 'online', label: '🪑 Mesa & Online' },
  { id: 'controls', label: '↗️ Setas & Pre-moves' },
  { id: 'rules', label: '♟️ Regras & Modos' },
  { id: 'analysis', label: '🤖 Stockfish, Offline & Visual' },
];

export const QUICK_SEARCH_CHIPS: ReadonlyArray<{ label: string; query: string }> = [
  { label: '✕ Limpar setas', query: 'apagar setas' },
  { label: '🧪 Modo Teste', query: 'simular historico' },
  { label: '📲 QR Code & Link', query: 'convidar qr' },
  { label: '🤖 Stockfish 1→2→3', query: 'pior jogada' },
  { label: '🙃 Peças 180°', query: 'cabeca para baixo' },
  { label: '💾 Onde fica salvo?', query: 'localstorage' },
  { label: '📡 Ping & 4G', query: 'conexao lag' },
  { label: '👥 Limite 6 pessoas', query: 'espectador lotada' },
  { label: '🧩 Arena de Treino', query: 'puzzle abertura final' },
];

/**
 * Bidirectional Portuguese + chess slang synonym groups.
 * Typing any word in a group automatically matches topics tagged with any sibling word!
 */
const SYNONYM_GROUPS: ReadonlyArray<ReadonlyArray<string>> = [
  ['apagar', 'limpar', 'tirar', 'remover', 'desativar', 'sumir', 'x', 'cancelar', 'excluir', 'fechar'],
  ['voltar', 'desfazer', 'retornar', 'retroceder', 'takeback', 'undo', 'anterior'],
  ['seta', 'setas', 'flecha', 'flechas', 'desenhar', 'desenho', 'rabiscar', 'traco', 'linha', 'lapis'],
  ['marcar', 'marcacao', 'marcacoes', 'pintar', 'destacar', 'quadrado', 'casa', 'casas', 'trava', 'travar', 'fixar', 'lock', 'permanente'],
  ['relogio', 'tempo', 'cronometro', 'minuto', 'minutos', 'segundo', 'segundos', 'acrescimo', 'incremento', 'bullet', 'blitz', 'rapid', 'timeout'],
  ['stockfish', 'ia', 'computador', 'motor', 'engine', 'analise', 'analisar', 'melhor', 'pior', 'blunder', 'capivarada', 'erro', 'punicao', 'sequencia'],
  ['teste', 'testar', 'simular', 'simulacao', 'sandbox', 'explorar', 'historico', 'replay', 'rever', 'salvo', 'salvar', 'salvas', 'localstorage', 'pgn', 'fen'],
  ['convidar', 'convite', 'qr', 'qrcode', 'link', 'url', 'codigo', 'compartilhar', 'enviar', 'mandar', 'amigo', 'amigos', 'senha', 'privada'],
  ['espectador', 'espectadores', 'assistir', 'ver', 'olhar', 'torcida', 'torcer', 'arquibancada', 'plateia', 'lotada', 'limite', 'pessoas', '6', '4'],
  ['ping', 'lag', 'internet', '4g', 'wifi', 'conexao', 'sinal', 'ms', 'offline', 'caiu', 'reconectar', 'oponente', 'rival'],
  ['celular', 'mobile', 'telefone', 'solo', 'dois', 'juntos', 'girar', 'rodar', 'virar', 'cabeca', 'baixo', 'invertido', '180', 'cara'],
  ['som', 'sons', 'audio', 'barulho', 'volume', 'mutar', 'silenciar', 'fanfarra', 'vitoria', 'som de vitoria', 'musica'],
  ['tema', 'temas', 'visual', 'aparencia', 'vidro', 'glass', 'apple', 'daltonico', 'daltonismo', 'acessibilidade', 'peca', 'pecas', 'skin', '3d', 'madeira', 'pedra', 'medieval'],
  ['bot', 'robo', 'treinador', 'coach', 'explica', 'explicacao', 'dica', 'aprender', 'sozinho', 'dificuldade', 'elo'],
  ['regra', 'regras', 'roque', 'enpassant', 'afogamento', 'stalemate', 'repeticao', 'empate', 'promocao', 'coroar', 'xeque', 'mate'],
  ['modo', 'modos', 'variante', 'editor', 'custom', 'personalizado', 'criar', 'montar', 'rainhas', 'peoes', 'horda', 'colina', '960', 'duelo', 'cavalos'],
  ['meme', 'memes', 'emote', 'emotes', 'reacao', 'reagir', 'emoji', 'zuera', 'zoeira', 'aposta', 'apostar', 'moeda', 'moedas', 'bolao', 'capivara'],
  ['premove', 'pre-move', 'premoves', 'antecipar', 'fila', 'fantasma', '10'],
  ['instalar', 'pwa', 'app', 'aplicativo', 'baixar', 'atalho', 'tela'],
  ['esconder', 'ocultar', 'mostrar', 'lances', 'notacao', 'lista'],
  ['cadeira', 'cadeiras', 'sentar', 'levantar', 'pronto', 'comecar', 'iniciar', 'lobby', 'preparacao'],
  ['revanche', 'desistir', 'abandonar', 'jogar de novo', 'inverter'],
  ['puzzle', 'puzzles', 'problema', 'problemas', 'treino', 'treinar', 'arena', 'desafio', 'diario', 'lichess', 'mate em 1', 'ha mate', 'smothered', 'afogado', 'anastasia', 'opera', 'finalizacao', 'finalizacoes', 'abertura', 'aberturas', 'alien', 'gambit', 'caro', 'kann', 'fried', 'liver', 'londres', 'final', 'finais', 'endgame', 'endgames'],
  ['eval', 'barra', 'assistido', 'acordo', '2/2', 'aprovar', 'aprovacao', 'mutuo'],
];

export function normalizeSearchText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9°]+/g, ' ')
    .trim();
}

const SYNONYM_LOOKUP = new Map<string, Set<string>>();
for (const group of SYNONYM_GROUPS) {
  const normGroup = group.map(normalizeSearchText).filter(Boolean);
  for (const term of normGroup) {
    let set = SYNONYM_LOOKUP.get(term);
    if (!set) {
      set = new Set<string>();
      SYNONYM_LOOKUP.set(term, set);
    }
    for (const sibling of normGroup) {
      set.add(sibling);
    }
  }
}

export const HELP_TOPICS: ReadonlyArray<HelpTopic> = [
  {
    id: 'seats-ready',
    category: 'online',
    badge: 'Anti-Erros',
    title: '🪑 Mesa Anti-Erros, Cadeiras & 2× Pronto',
    summary:
      'Ninguém começa jogando por acidente! Todos entram primeiro na Arquibancada e escolhem quando sentar.',
    bullets: [
      'Clique em Sentar Brancas ou Sentar Pretas para ocupar uma cadeira.',
      '🤝 Modo Revezamento em Times (até 3v3 = 6 jogadores!): ative na Preparação para 2 times de até 3 amigos alternarem cada lance no mesmo tabuleiro — com preset ⚡ 15s por lance!',
      'A partida só inicia quando todos os jogadores sentados clicam em 🚀 Estou Pronto!.',
    ],
    keywords: [
      'mesa', 'cadeira', 'sentar', 'levantar', 'pronto', 'comecar', 'iniciar', 'erro', 'anti-erro',
      'lobby', 'preparacao', 'brancas', 'pretas', 'arquibancada', 'times', 'revezamento', '3v3', '6 jogadores', '15s', 'por lance', 'shot clock',
    ],
  },
  {
    id: 'code-qr-link',
    category: 'online',
    badge: 'Convite Rápido',
    title: '📲 Código de 5 Caracteres, QR Code, Link & Senha',
    summary:
      'Criar uma mesa online abre na hora o Código curto + QR Code escaneável e botões de copiar em 1 clique.',
    bullets: [
      'Cada mesa tem um código curto de 5 letras/números (ex: #K7M9P) — sem letras confusas como O/0 ou I/1.',
      'Use 🔗 Copiar Link, 🔑 #CÓDIGO ou 📲 QR Code na barra superior ou na Preparação.',
      'Quer mesa privada? Coloque uma senha opcional ao criar a sala (verificada com hash seguro).',
    ],
    keywords: [
      'codigo', '5 caracteres', 'qr', 'qrcode', 'link', 'copiar', 'convidar', 'convite',
      'compartilhar', 'senha', 'privada', 'entrar', 'criar mesa', 'url', 'sala',
    ],
  },
  {
    id: 'spectators-ping',
    category: 'online',
    badge: 'Máx. 6 (2+4)',
    title: '👀 Espectadores (2 + 4), Visão 90° & Conexão/Ping',
    summary:
      'Cada sala suporta até 6 pessoas: 2 jogando e até 4 espectadores assistindo em tempo real.',
    bullets: [
      'Quem entra depois que as 2 cadeiras estão ocupadas (ou com o jogo rolando) fica apenas como Espectador: pode assistir, torcer e mandar memes.',
      'Espectadores têm a exclusiva Visão Lateral 90° (Brancas à esquerda, Pretas à direita) ou podem girar para qualquer lado.',
      'Veja sua conexão e a conexão do oponente ao vivo em cada card: 🟢 ótimo (<90ms), 🟡 médio, 🟠 lento ou 🔴 Offline (reconecta sozinho no 4G).',
    ],
    keywords: [
      'espectador', 'assistir', 'torcida', 'limite', '6 pessoas', '4 espectadores', 'lotada',
      '90', 'lateral', 'de lado', 'ping', 'lag', 'conexao', '4g', 'internet', 'offline', 'sinal', 'oponente',
    ],
  },
  {
    id: 'takeback-rematch-memes',
    category: 'online',
    badge: 'Social & Amigos',
    title: '↩️ Voltar Lance, Revanche, Memes & Bolão',
    summary:
      'Recursos pensados para jogar entre amigos com leveza, sem precisar sair da sala entre partidas.',
    bullets: [
      '↩️ Voltar lance (Takeback) e ⏱️ +15s pro rival (com trava de segurança de 2 toques e limite por partida).',
      '👑 Modo Rei da Mesa (opcional, desativado por padrão): quem ganha fica e o próximo espectador da fila entra automaticamente!',
      '🎭 Memes sonoros flutuantes e 📣 Bolão de moedas virtuais da torcida (zerou? Use o 🦫 Auxílio Capivara!).',
    ],
    keywords: [
      'voltar lance', 'takeback', 'desfazer', 'empate', 'desistir', 'revanche', 'jogar de novo',
      'inverter cores', 'meme', 'emote', 'reacao', 'reagir', 'bolao', 'aposta', 'moedas', 'capivara', 'torcer',
    ],
  },
  {
    id: 'arrows-cut-clear',
    category: 'controls',
    badge: 'Corte 1\'→10\'',
    title: '↗️ Setas em L, Voltar Seta, Botão ✕ & Corte 1\'→10\'',
    summary:
      'Desenhe sequências numeradas de cálculo, volte uma seta de cada vez ou limpe tudo com o botão vermelho grande ✕.',
    bullets: [
      'No PC: arraste com o botão direito (Alt = Azul, Shift = Verde). No celular: toque em ✏️ Setas.',
      'Cavalos fazem curva automática em L de 90°. Clique esquerdo logo após a seta (ou no número) trava a seta!',
      'Voltar & Corte para cima: clique em ↶ Voltar seta, no botão vermelho grande ✕ Limpar, ou clique no chip de qualquer seta (ex: tirar 1\' remove 1\' até 10\' junto!).',
    ],
    keywords: [
      'seta', 'setas', 'flecha', 'desenhar', 'l', 'cavalo', 'curva', 'limpar', 'apagar',
      'desativar', 'remover', 'tirar', 'x', 'botao x', 'voltar seta', 'cortar', 'corte', '1', '10', 'trava', 'celular',
    ],
  },
  {
    id: 'markers-triple-lock',
    category: 'controls',
    badge: '3× = 🔒',
    title: '🎨 Marcações Coloridas & Trava de 3 Cliques (2s)',
    summary:
      'Destaque casas importantes temporariamente ou trave casas permanentemente entre turnos.',
    bullets: [
      '1 clique direito (ou toque no modo ✏️ Setas) marca ou desmarca uma casa temporariamente.',
      '3 cliques direitos na mesma casa em até 2 segundos travam a casa com 🔒 — ela não some quando os lances acontecem!',
      'Para limpar todas as marcações e setas (mesmo as travadas), aperte o botão vermelho ✕ Limpar.',
    ],
    keywords: [
      'marcacao', 'marcar', 'casa', 'quadrado', 'cor', 'vermelho', 'azul', 'verde',
      '3 cliques', 'triplo', '2 segundos', 'travar', 'lock', 'permanente', 'limpar', 'apagar',
    ],
  },
  {
    id: 'premoves-ghost',
    category: 'controls',
    badge: 'Até 10 lances',
    title: '⚡ Até 10 Pre-moves Fantasma & Corte Automático',
    summary:
      'Mova suas peças na vez do adversário para encadear até 10 jogadas rápidas sem perder tempo.',
    bullets: [
      'Suas peças ficam em posição fantasma numeradas de 1\' até 10\' mostrando onde vão parar.',
      'Clique em ↶ Voltar, no botão ✕ Cancelar, ou clique no chip de um pre-move (tirar o 1\' corta 1\'..10\' automaticamente!).',
      'Proteção anti-capivarada: se a jogada do rival tornar seu próximo pre-move ilegal (xeque ou captura), a fila toda cancela na hora.',
    ],
    keywords: [
      'premove', 'pre-move', 'antecipar', 'fila', 'fantasma', '10', 'cortar', 'cancelar',
      'ilegal', 'rapido', 'bullet', 'vez do rival',
    ],
  },
  {
    id: 'clock-lowtime',
    category: 'rules',
    badge: 'Alerta 10s',
    title: '⏱️ Relógio, Acréscimo & Alerta de 10 Segundos',
    summary:
      'Escolha 1 min (Bullet), 5 min (Blitz), 10 min (Rapid — padrão), Sem Relógio ou tempo personalizado.',
    bullets: [
      'Acréscimo por lance vem como Nenhum por padrão, com atalhos +2s, +5s, +10s, +30s ou Outro.',
      'Quando faltam menos de 10 segundos na sua vez, o relógio fica vermelho vibrante, treme e toca alerta sonoro.',
      'O cronômetro é sincronizado com o servidor para evitar trapaças ou atrasos de rede.',
    ],
    keywords: [
      'relogio', 'tempo', 'cronometro', '1 min', '5 min', '10 min', 'bullet', 'blitz', 'rapid',
      'acrescimo', 'incremento', 'sem relogio', 'infinito', '10 segundos', 'vermelho', 'tremendo', 'alerta', 'timeout',
    ],
  },
  {
    id: 'modes-editor',
    category: 'rules',
    badge: '8 Modos + Editor',
    title: '👑 Modos Especiais & Editor de Tabuleiro Personalizado',
    summary:
      'Saia do comum com Chess960, Rei da Colina, Horda, Só Rainhas, Duelo (K+N+P) ou monte seu próprio tabuleiro!',
    bullets: [
      'No modal de Modos, o tabuleiro 8×8 aparece sempre ao vivo refletindo o modo escolhido — clique em qualquer peça para editar o layout!',
      '🌫️ Xadrez Neblina (Fog of War): você só vê suas peças e as casas que elas alcançam — tensão pura entre amigos e contra o Bot!',
      'Validação dupla de xeque: bloqueia posições ilegais (rei rival em xeque na sua vez) e avisa em vermelho se o rei de quem começa já está em xeque.',
    ],
    keywords: [
      'modo', 'modos', 'variante', 'chess960', '960', 'rei da colina', 'colina', 'neblina', 'fog of war', 'dark chess',
      'horda', 'so rainhas', 'so peoes', 'caos', 'cavalos', 'duelo', 'personalizado', 'editor', 'montar', 'fen', 'xeque inicial',
    ],
  },
  {
    id: 'official-rules',
    category: 'rules',
    badge: '100% Oficial',
    title: '♟️ Todas as Regras Oficiais do Xadrez',
    summary:
      'Motor completo com validação estrita no cliente e no servidor: impossível fazer lance ilegal.',
    bullets: [
      'Inclui Roque curto/longo, captura En Passant e escolha livre de Promoção (Rainha, Torre, Bispo ou Cavalo).',
      'Detecção automática de Xeque-mate, Afogamento (Stalemate), Repetição Tripla (3×), Material Insuficiente e Regra dos 50 lances.',
      'No modo Rei da Colina, levar seu Rei a uma das 4 casas centrais (d4, e4, d5, e5) dá vitória instantânea!',
    ],
    keywords: [
      'regra', 'regras', 'roque', 'en passant', 'promocao', 'coroar', 'afogamento', 'stalemate',
      'repeticao', '3 vezes', '50 lances', 'material insuficiente', 'xeque', 'mate', 'empate', 'oficial',
    ],
  },
  {
    id: 'stockfish-3ply',
    category: 'analysis',
    badge: '1→2→3 + 🔴 ??',
    title: '🤖 Stockfish Pós-Jogo: 1→2→3 + Pior Lance em Vermelho',
    summary:
      'Analise suas partidas depois que terminam (ou no Histórico) sem nunca atrapalhar ou pesar durante o jogo ao vivo.',
    bullets: [
      'Sequência ideal 1→2→3 no tabuleiro: 1. Você (verde) → 2. Resposta do Rival (azul tracejada) → 3. Você de novo (verde).',
      'Pior lance SEMPRE em seta vermelha (??): mostra a pior jogada legal da posição e a consequência/punição do adversário.',
      '📊 Medidores da Partida (pós-jogo): analisa a partida inteira com gráfico de vantagem e classifica lances em ⚡ Gênio, 🎯 Cirúrgico, 👍 Sólido, 😬 Vacilo, 💥 Deslize e 🦫 Capivarada!',
    ],
    keywords: [
      'stockfish', 'analise', 'analisar', 'engine', 'ia', 'melhor jogada', 'melhor lance',
      'proximo movimento', '1 2 3', 'sequencia', 'pior jogada', 'pior lance', 'seta vermelha',
      'blunder', 'punicao', 'consequencia', 'barra', 'avaliacao', 'pos-jogo',
    ],
  },
  {
    id: 'history-sandbox',
    category: 'analysis',
    badge: '🧪 Modo Teste',
    title: '📜 Histórico Local, Setinhas, Esconder Lances & 🧪 Modo Teste',
    summary:
      'Suas partidas concluídas ficam salvas no localStorage do navegador (movimentos + posição inicial) para rever e testar jogadas.',
    bullets: [
      'Use os botões ◀ ▶ ou as setas ← → do teclado para avançar e voltar lance a lance; use 🙈 Esconder para ocultar a lista durante o jogo.',
      '🧪 Modo Teste: no histórico ou fim de partida, mova qualquer peça para simular "e se eu tivesse jogado isso?". O tom da tela muda para âmbar/roxo para deixar claro que nada fica salvo!',
      'Exporte qualquer partida com 📋 Copiar PGN ou 📋 Copiar FEN.',
    ],
    keywords: [
      'historico', 'salvo', 'salvar', 'onde fica', 'localstorage', 'replay', 'rever',
      'setinhas', 'teclado', 'modo teste', 'teste', 'simular', 'simulacao', 'cor muda', 'tom',
      'nao salva', 'pgn', 'fen', 'esconder lances', 'ocultar lances',
    ],
  },
  {
    id: 'offline-bot-solo',
    category: 'analysis',
    badge: 'Offline + 180°',
    title: '📱 Offline: Bot Treinador & 2 no Mesmo Celular (180°)',
    summary:
      'Jogue mesmo sem internet contra o Bot Stockfish que explica cada jogada, ou com um amigo no mesmo aparelho.',
    bullets: [
      '🤖 Contra Bot (Treinador): 4 níveis (Iniciante ~600 até Mestre ~2500) com explicação em português abaixo dos lances dizendo o porquê de cada jogada.',
      '📱 2 no Mesmo Celular: rodar a tela vem desativado por padrão; ao ativar, as peças do adversário ficam de cabeça para baixo (180°) para ele ter visão normal!',
      'Também possui modo cara a cara (só inverter peças 180° sem girar a tela) e Mesa Lateral 90°.',
    ],
    keywords: [
      'offline', 'sem internet', 'bot', 'robo', 'treinador', 'coach', 'explica', 'explicacao',
      'dica', 'nivel', 'dificuldade', 'solo', '2 no mesmo celular', 'mesmo celular', 'rodar tela',
      'virar', 'cabeca para baixo', '180', 'invertido', 'cara a cara',
    ],
  },
  {
    id: 'themes-sounds-pwa',
    category: 'analysis',
    badge: '100% Customizável',
    title: '🎨 Temas (Apple Glass, Daltonismo), Peças, Sons & App PWA',
    summary:
      'Personalize tabuleiro, peças, pacotes de áudio real gravado e instale o EleitoChess como aplicativo no celular.',
    bullets: [
      '13 temas com prévia ao vivo 4×4 (Apple Glass P&B, Madeira, Pedra, Medieval, Daltonismo) + 10 estilos de peças + 5 pacotes de som com testador ao vivo.',
      '✨ Temas gerados por IA: na aba "Personalizar (IA)" você copia um prompt pronto para ChatGPT, Gemini ou Claude gerar um pacote JSON exclusivo — importe e salve direto no navegador!',
      '📱 Modo Anti-Missclick (confirmar lance), 📳 Vibração leve (Haptics) e 🔒 Wake Lock (não apagar tela) na aba Sons & Celular.',
      '📸 Gere Cards PNG prontos pro WhatsApp tanto da Partida quanto do Histórico Geral do Jogador (Vitórias, Derrotas, 🎯 Maior Vítima e 😈 Maior Inimigo)!',
    ],
    keywords: [
      'tema', 'temas', 'visual', 'apple', 'glass', 'vidro', 'daltonico', 'daltonismo', 'acessibilidade',
      'madeira', 'pedra', 'medieval', 'peca', 'pecas', 'skin', '3d', 'som', 'sons', 'audio', 'mutar',
      'vitoria', 'volume', 'pwa', 'instalar', 'app', 'aplicativo', 'coordenadas', 'ia', 'prompt',
      'importar', 'json', 'chatgpt', 'gemini', 'claude', 'personalizar tema', 'criar tema',
    ],
  },
  {
    id: 'training-arena-assist',
    category: 'analysis',
    badge: 'Lichess + 2/2',
    title: '🧩 Arena de Treino (Puzzles, Aberturas & Finais) + 🤝 Eval 2/2',
    summary:
      'Treine o Desafio Difícil do Dia ao vivo do Lichess, Mate em 1, "Há Mate!", Smothered Mate, Alien Gambit, Caro-Kann e Só Finais vs Stockfish — além do Modo Treino 2/2 ao vivo!',
    bullets: [
      '📅 Desafio do Dia (Difícil) do Lichess + ⚡ Rush 3 Minutos / Sobrevivência (3 vidas + Card PNG de recorde) + 👁️ Visão 30s (Aim Trainer de Coordenadas e Peças Soltas)!',
      '🤖 Criar Puzzles & Aberturas com IA: copie o prompt pronto, peça pacotes de mates ou aberturas à sua IA e importe com validação real no motor chess.js!',
      '🤝 Treino 2/2 Online & 🔒 Travar Tela no Celular: eval + pior lance só aparecem se os 2 aprovarem; no celular a tela trava no tabuleiro durante a partida para zerar missclicks!',
    ],
    keywords: [
      'puzzle', 'puzzles', 'treino', 'arena', 'desafio do dia', 'lichess', 'mate em 1', 'ha mate',
      'theres mate', 'finalizacoes', 'smothered mate', 'philidor', 'anastasia', 'opera', 'boden',
      'abertura', 'aberturas', 'alien gambit', 'caro kann', 'fried liver', 'londres', 'finais',
      'so finais', 'endgame', 'eval bar', 'pior lance ao vivo', '2/2', 'acordo', 'desistir', 'jogar daqui',
      'rush', '3 minutos', 'sobrevivencia', 'vidas', 'recorde', 'visao', '30s', 'coordenadas', 'peca solta',
      'travar tela', 'scroll lock', 'missclick', 'tela mexe', 'criar puzzles ia',
    ],
  },
];

export interface HelpSearchResult {
  topic: HelpTopic;
  score: number;
  matchedViaSynonym: boolean;
}

export function searchHelpTopics(
  query: string,
  category: HelpCategoryId
): HelpSearchResult[] {
  const pool =
    category === 'all'
      ? HELP_TOPICS
      : HELP_TOPICS.filter((t) => t.category === category);

  const normQuery = normalizeSearchText(query);
  if (!normQuery) {
    return pool.map((topic) => ({ topic, score: 1, matchedViaSynonym: false }));
  }

  const tokens = normQuery.split(/\s+/).filter(Boolean);
  const results: HelpSearchResult[] = [];

  for (const topic of pool) {
    const normTitle = normalizeSearchText(topic.title);
    const normSummary = normalizeSearchText(topic.summary);
    const normBullets = normalizeSearchText(topic.bullets.join(' '));
    const normKeywords = topic.keywords.map(normalizeSearchText);
    const fullHaystack = `${normTitle} ${normSummary} ${normBullets} ${normKeywords.join(' ')}`;

    let totalScore = 0;
    let matchedTokens = 0;
    let usedSynonym = false;

    for (const token of tokens) {
      let tokenScore = 0;

      // Direct exact / prefix match
      if (normTitle.includes(token)) tokenScore = Math.max(tokenScore, 10);
      if (normKeywords.some((k) => k === token)) tokenScore = Math.max(tokenScore, 9);
      if (normKeywords.some((k) => k.includes(token) || (token.length >= 3 && token.includes(k)))) {
        tokenScore = Math.max(tokenScore, 7);
      }
      if (normSummary.includes(token) || normBullets.includes(token)) {
        tokenScore = Math.max(tokenScore, 5);
      }

      // Synonym expansion match (also supports prefix lookup for partial typing!)
      if (tokenScore === 0) {
        const expanded = new Set<string>();
        const directSyns = SYNONYM_LOOKUP.get(token);
        if (directSyns) {
          for (const s of directSyns) expanded.add(s);
        } else if (token.length >= 3) {
          for (const [key, synSet] of SYNONYM_LOOKUP.entries()) {
            if (key.startsWith(token) || token.startsWith(key)) {
              for (const s of synSet) expanded.add(s);
            }
          }
        }

        for (const syn of expanded) {
          if (fullHaystack.includes(syn)) {
            tokenScore = Math.max(tokenScore, 4);
            usedSynonym = true;
            break;
          }
        }
      }

      if (tokenScore > 0) {
        matchedTokens++;
        totalScore += tokenScore;
      }
    }

    // Require all tokens to match when query has <= 2 tokens, or at least 60% for longer phrases
    const minRequired = tokens.length <= 2 ? tokens.length : Math.ceil(tokens.length * 0.6);
    if (matchedTokens >= minRequired) {
      // Bonus if full query phrase matches verbatim
      if (fullHaystack.includes(normQuery)) totalScore += 6;
      results.push({ topic, score: totalScore, matchedViaSynonym: usedSynonym });
    }
  }

  return results.sort((a, b) => b.score - a.score);
}
