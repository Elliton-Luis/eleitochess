# PRD — EleitoChess

> **Instrução para a próxima sessão ("continue pelo PRD"):**
> Este documento é a fonte única de verdade do projeto **EleitoChess**.
> A estrutura base do monorepo e todo o motor puro em `shared/src/` **já foram criados** nesta pasta (`/home/chocotonilitz/Projetos/projetos/jogos/eleitochess`).
> Siga a **Seção 7 (Status Atual e Próximos Passos)** para implementar os testes de `shared/`, os backends (`server/` + `worker/`), o frontend modular (`web/`) e validar tudo com testes automatizados, typecheck e build.

---

## 1. Visão do Produto

**EleitoChess** é um site de xadrez multiplayer **100% gratuito, leve, minimalista e anti-erros**, feito para grupos de amigos jogarem entre si (2 jogadores + espectadores), unindo o *game feel* limpo do Chess.com com recursos divertidos inspirados em Clash Royale — sem paywalls, sem login obrigatório, sem histórico pesado em banco e sem matchmaking aleatório.

### Princípios Obrigatórios
1. **UI mínima e anti-erros:** impossível iniciar uma partida contra um desconhecido ou começar sem querer. Todo mundo entra na arquibancada; o jogo **só começa** quando dois jogadores sentam nas cadeiras (Brancas/Pretas) e **ambos** clicam em **Pronto**.
2. **Confiabilidade e zero bugs / zero lances ilegais:** embora tenha memes e modos divertidos, as regras de xadrez são **100% autoritativas no servidor** (usando `chess.js`), com **suíte completa de testes automatizados (`Vitest`)** cobrindo todas as mecânicas críticas.
3. **Código extremamente modular e separado:** nenhum arquivo monolítico gigante. Cada camada do tabuleiro, protocolo, regras, temas, apostas, emotes e placar local vive em seu próprio módulo para facilitar qualquer modificação futura.
4. **Arquitetura preparada para o futuro:** fácil adicionar novos modos malucos (via FEN), novas cores/temas e análise com Stockfish WASM na v2.

---

## 2. Arquitetura Técnica

Mesmo padrão de dual-backend validado no projeto `orbee`:
- **`shared/` (`@eleitochess/shared`):** motor TypeScript 100% puro (sem DOM/React/Node), compartilhado entre frontend, servidor local e Cloudflare Worker. Contém regras (`chess.js`), relógio, modos FEN, coordenadas 3-visões, máquina de estados das anotações/setas, fila de pre-moves, máquina de estados da sala (`roomReducer.ts`) e protocolo WebSocket.
- **`worker/` (Produção — Cloudflare Workers + Durable Objects):** um Durable Object (`ChessRoomDO`) por `roomId` com SQLite/WebSocket Hibernation atuando como juiz oficial da sala, relógio e apostas. Deploy gratuito via `wrangler.jsonc`.
- **`server/` (Dev local — Node.js + `ws`):** servidor leve espelhando as mesmas rotas HTTP/WS e o mesmo `roomReducer` para desenvolvimento e testes offline via `npm run dev`.
- **`web/` (Frontend — React + TypeScript + Vite):** deploy estático na Vercel básica (`vercel.json`) apontando para o Worker via `SERVER_URL` / `VITE_SERVER_URL`. Zero banco de dados; preferências, temas, carteira fictícia e placares H2H ficam no `localStorage`.

---

## 3. Requisitos Funcionais Detalhados

### 3.1. Mesa com 2 Cadeiras + Arquibancada (Anti-Erros)
- Criar sala gera link direto `/m/:roomId`.
- Quem abre o link entra primeiro como **Espectador na Arquibancada** (nunca senta nem inicia partida automaticamente).
- Existem 2 cadeiras: **Brancas** e **Pretas**. Quem senta recebe um `playerToken` salvo no `localStorage` (o servidor armazena apenas o hash `SHA-256`). Se der `F5`, recupera a cadeira automaticamente.
- A partida **só inicia** quando os dois jogadores clicam em **Pronto**.
- Se alguém alterar o tempo ou modo de jogo no lobby, o status `ready` de ambos volta para `false` automaticamente (evita começar com regra trocada por acidente).
- Revanche exige confirmação dos dois jogadores (com opção de inverter cores).

### 3.2. Visões do Tabuleiro (`BoardOrientation`: `'white' | 'black' | 'side'`)
- **Padrão do Espectador (`'side'`):** visão **lateral de 90°**, exatamente como olhar uma mesa física de lado — Brancas à esquerda (colunas 0–1) e Pretas à direita (colunas 6–7), com os ícones das peças sempre em pé (`0°`). O espectador pode alternar para vista das Brancas/Pretas se quiser, mas o padrão é lateral neutro.
- **Rotação Livre do Jogador (`Flip` 180°):** o jogador pode girar o tabuleiro para enxergar pela perspectiva do oponente a qualquer momento durante a partida.
  - A rotação é **100% local** (não altera a tela do oponente nem dos espectadores).
  - **Privacidade total:** um jogador nunca vê as setas, marcações nem pre-moves do oponente. Ao girar, o jogador continua vendo **as suas próprias setas e marcações** (projetadas corretamente na nova orientação) e pode desenhar novas em qualquer lado do tabuleiro.

### 3.3. Guias Legais, Marcações Coloridas e Setas Numeradas com Lock
- **Casas legais:** ao clicar/segurar uma peça sua, destaca todas as casas para onde ela pode ir legalmente (bolinha para casa livre, anel para captura).
- **3 Cores disponíveis:** **Vermelho**, **Azul** e **Verde** (para marcações de casa e para setas) — selecionáveis tanto via barra rápida de cores ao lado do tabuleiro quanto via modificadores no mouse (`Botão Direito` = Vermelho, `Alt + Direito` = Azul, `Shift + Direito` = Verde).
- **Setas estilo Chess.com:**
  - Movimentos comuns = seta reta limpa em SVG.
  - Movimentos de Cavalo (`|dx|=2,|dy|=1` ou `|dx|=1,|dy|=2`) = **seta em `L` de 90°** (perna de 2 casas primeiro, dobra 90° e ponta na casa final).
- **Numeração automática de ordem (`1`, `2`, `3`...):**
  - Toda seta exibe um badge numérico indicando a ordem da sequência calculada (no canto de 90° para setas em `L`, ou próximo ao meio do corpo nas retas), sempre com o número em pé (`0°`) em qualquer rotação.
  - Ao remover uma seta, as restantes renumeram limpinho (`1..N`).
- **Sistema de Lock ("Permanente" anti-desatenção):**
  - **Marcação de casa:** 1 clique direito cria marcação temporária (apaga ao clicar esquerdo no tabuleiro); **3 cliques direitos na mesma casa dentro de 2 segundos (`<= 2000ms`)** travam a marcação (`locked: true`), mantendo-a fixa turno após turno até o jogador removê-la explicitamente.
  - **Seta colorida:** ao desenhar uma seta com botão direito, ela começa temporária (`pendingLockArrowId`). Se o jogador **clicar com o botão esquerdo** logo após (ou durante o arraste / no badge), a seta trava (`locked: true`) e permanece fixa no tabuleiro entre os lances!
  - Deve haver também botões rápidos de **"Limpar temporárias"** e **"Limpar tudo (inclusive travadas)"**.

### 3.4. Fila de Múltiplos Pre-moves (Limite de 10)
- Suporte a **até 10 pre-moves encadeados** (`MAX_PREMOVES = 10`).
- Simula um **tabuleiro fantasma** local mostrando onde as peças do jogador estarão ao encadear pre-moves e destacando as casas da fila + contador `Pre-moves: X/10`.
- Quando chega o lance do adversário, dispara automaticamente o próximo pre-move da fila se ele continuar 100% legal segundo `chess.js`.
- Se o pre-move da frente ficar ilegal (ex.: xeque ou peça capturada), **cancela toda a fila imediatamente** para evitar jogadas erradas.
- Botão direito ou botão dedicado cancela a fila inteira instantaneamente.

### 3.5. Controles de Tempo (Padrões + Livre Customizável)
- **Presets padrão visíveis de cara:**
  - Bases: **1 min**, **5 min** e **10 min**.
  - Incrementos: **0s**, **+2s** e **+5s** (mais opção **Sem relógio**).
- **Ajuste totalmente livre do player:**
  - Campos livres para configurar tempo base (em segundos ou minutos, de `5s` até `180 min`) e incremento por lance (de `0s` até `180s`), permitindo combinações bizarras como **`30s + 30s`**.
- **Relógio sem polling:** servidor armazena `whiteMs`, `blackMs` e `turnStartedAt`; cliente interpola suavemente na tela e o servidor valida timeout com precisão.

### 3.6. Modos de Jogo (FEN Extensível)
- Já preparados no motor (`shared/src/modes.ts`):
  - **Clássico**
  - **Só Rainhas** (`qqqqkqqq/qqqqqqqq/8/8/8/8/QQQQQQQQ/QQQQKQQQ w - - 0 1`)
  - **Tudo Peão** (`4k3/pppppppp/pppppppp/8/8/PPPPPPPP/PPPPPPPP/4K3 w - - 0 1`)
  - **Cavalaria Pesada** (`nnnnknnn/pppppppp/8/8/8/8/PPPPPPPP/NNNNKNNN w - - 0 1`)
  - **FEN Customizada** (campo livre com validação rigorosa de 1 Rei por lado e posição jogável).

### 3.7. Memes, Emojis e Visão de Espectador com Torcida & "Apostas" (Estilo Clash Royale)
- **Emotes/Memes:** pacote nativo com emojis + frases meme prontas (ex.: *"Capivarada!"*, *"Gênio!"*, *"Missa de 7º dia"*, *"Chora não"*, *"Calma calabreso"*), **sons curtos sintetizados via Web Audio API** (0 KB MP3) e campo para mandar **reação customizada** (emoji + texto curto). Inclui botão **"Mutar emotes"**.
- **Torcida e Apostas (Espectadores apenas):**
  - Cada espectador tem carteira local no `localStorage` (começa com `1.000` moedas; se zerar, botão *"Auxílio Capivara (+200)"*).
  - **Barra de Torcida ao vivo** (`Brancas X% vs Pretas Y%`) atualizada conforme torcida/apostas.
  - Apostas ficam abertas no lobby e até o fim do 2º lance completo (`ply < 4`). Jogadores sentados não podem apostar na própria partida.
  - Ao final da partida, o servidor calcula o rateio (`lastSettlements`) e cada espectador atualiza seu saldo local com feedback visual de ganho/perda (empate devolve as moedas).

### 3.8. Placar Local Head-to-Head (`ellitonXguilherme: 0x1`)
- Sem histórico de partidas no servidor.
- Cada navegador guarda em `localStorage`:
  - Apelido do jogador (normalizado para evitar duplicatas por maiúscula/espaço).
  - Placar individual contra cada rival: `{ wins, losses, draws }`.
- Ao sentarem na mesa, os clientes compartilham o H2H via WebSocket (`h2h-share`) para exibir o confronto direto no topo da mesa (ex.: `Elliton 3 × 34 Paulo`).
- Botões de **Exportar / Importar JSON** para backup pessoal do placar.

### 3.9. Sistema de Temas e Personalização Profunda
- Tudo controlado por CSS Custom Properties + objeto `EleitoTheme` salvo no `localStorage` (cada player vê o próprio tema).
- Incluir **6+ temas prontos** (ex.: *Madeira Clássica*, *Torneio Verde*, *Meia-Noite Neon*, *Café Quente*, *Gelo Minimal*, *Retrô Clash*) + **Editor Personalizado Livre** com *color pickers* para:
  - Fundo da página, cor dos cards, cor de destaque (accent), texto.
  - Casa clara do tabuleiro, casa escura, destaque de último lance, cor do pre-move.
  - Estilo visual das peças SVG (ex.: *Clássico* e *Minimal*).

---

## 4. Escopo Explícito Fora da v1 (Fica para v2)
- Engine de análise Stockfish WASM (barra de avaliação / revisão pós-jogo).
- Contas de usuário, banco de dados global, ranking público ou matchmaking aleatório.

---

## 5. Estrutura de Pastas do Projeto

```text
eleitochess/
├── PRD.md                        # Este documento
├── package.json                  # [FEITO] Scripts raiz (install:all, dev, test, typecheck, build, deploy:cf)
├── vercel.json                   # [FEITO] Deploy frontend Vercel básica
├── wrangler.jsonc                # [FEITO] Deploy Cloudflare Worker + Durable Object
├── scripts/dev.mjs               # [FEITO] Sobe server + web em paralelo
├── shared/                       # Motor puro TS + Testes Vitest
│   ├── package.json              # [FEITO]
│   ├── tsconfig.json             # [FEITO]
│   ├── src/                      # [FEITO] types, modes, timeControl, chessEngine, coordinates, annotations, premoveQueue, roomReducer, protocol, index
│   └── tests/                    # [PENDENTE] Suíte completa Vitest
├── server/                       # [PENDENTE] Node.js + ws local (usa @eleitochess/shared)
├── worker/                       # [PENDENTE] Cloudflare Worker + ChessRoomDO (usa @eleitochess/shared)
└── web/                          # [PENDENTE] Frontend React + Vite + TypeScript modular
    └── src/
        ├── lib/                  # config.ts, sound.ts, localStats.ts, themes.ts
        ├── hooks/                # useChessRoom.ts
        ├── board/                # pieces.tsx, ChessBoard.tsx, LegalMovesLayer.tsx, MarkersLayer.tsx, ArrowsLayer.tsx, PremoveLayer.tsx
        └── features/             # HomeView.tsx, TableView.tsx, TimeConfigModal.tsx, SpectatorPanel.tsx, EmoteBar.tsx, ThemeModal.tsx, StatsModal.tsx
```

---

## 6. Plano de Testes Obrigatórios (`Vitest`)

Antes de considerar pronto, escrever e rodar testes cobrindo:
1. **`chessEngine.test.ts`:** lances legais/ilegais, roque, *en passant*, cravadas no Rei, promoções, xeque-mate, afogamento, empate por material insuficiente, modos especiais (`all-queens`, `all-pawns`, `knights-chaos`) e rejeição de FEN inválida/sem rei.
2. **`coordinates.test.ts`:** bijeção exata `square <-> gridPos` nas 3 orientações (`white`, `black`, `side` 90°), garantia de que `isLightSquare` nunca inverte ao girar, e mapeamento de ponto normalizado.
3. **`annotations.test.ts`:** 3 cliques em `<= 2000ms` trava marcação; 3 cliques em `> 2000ms` NÃO trava; seta desenhada + `lockPendingArrow` trava a seta; `clearTemporaryAnnotations` apaga só temporárias e preserva travadas renumerando `1..N`; geometria em `L` de 90° para todos os 8 saltos de cavalo nas 3 orientações.
4. **`premoveQueue.test.ts`:** enfileiramento até 10 pre-moves e bloqueio no 11º; tabuleiro fantasma com múltiplos lances da mesma peça; execução sequencial legal; cancelamento total da fila quando um lance fica ilegal (ex.: rei em xeque ou peça capturada).
5. **`timeControl.test.ts`:** presets padrão (`1/5/10 min` × `0/2/5s`), combinações customizadas extremas (`30s + 30s`), clamping de limites, cálculo exato de tempo restante e formatação com décimos abaixo de 10s.
6. **`roomReducer.test.ts`:** entrada na arquibancada (nunca senta sozinho), sentar/levantar, reconexão por token, início só com ambos `ready`, reset de `ready` ao mudar configuração, validação de turno/espectador, timeout de relógio, desistência, empate, revanche com troca de lados, bloqueio de aposta por jogador sentado, fechamento de apostas após `ply >= 4` e rateio de moedas na vitória e no empate.

---

## 7. Status Atual e Próximos Passos (Checklist para Execução)

- [x] Criar pasta `/home/chocotonilitz/Projetos/projetos/jogos/eleitochess`
- [x] Criar `package.json`, `vercel.json`, `wrangler.jsonc`, `scripts/dev.mjs`
- [x] Implementar todo o motor puro `shared/src/*`
- [x] Instalar dependências de `shared/`, escrever e aprovar 100% da suíte `shared/tests/*` (`npm test`)
- [x] Implementar `server/` (Node + `ws` local com rotas `/api/health`, `/api/rooms`, `/api/rooms/:id` e `/ws`)
- [x] Implementar `worker/` (`index.ts` + `ChessRoomDO.ts` com Durable Object SQLite + WebSocket Hibernation + alarmes de timeout)
- [x] Implementar `web/` completo com design limpo, peças SVG nítidas, tabuleiro modular em camadas (`board/`), personalização total de temas (`themes.ts` + `ThemeModal.tsx`), memes/sons (`sound.ts` + `EmoteBar.tsx`), torcida/apostas (`SpectatorPanel.tsx`) e placar H2H local (`localStats.ts` + `StatsModal.tsx`)
- [x] Criar `README.md` com guia de uso local e deploy (Vercel + Cloudflare Workers)
- [x] Rodar verificação final: `npm test`, `npm run typecheck`, `npm run build` e teste funcional local de ponta a ponta
