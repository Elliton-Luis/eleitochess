# ♞ EleitoChess

Xadrez multiplayer entre amigos — **100% gratuito, leve, minimalista e anti-erros**, unindo o *game feel* limpo do Chess.com com memes, torcida e apostas fictícias estilo Clash Royale.

---

## ✨ Principais Recursos

- **Mesa com 2 Cadeiras + Arquibancada (Anti-Erros):** todo mundo entra como espectador; a partida **só começa** quando dois jogadores sentam (Brancas e Pretas) e ambos clicam em **Pronto**. Alterar tempo ou modo no lobby desmarca o *Pronto* automaticamente.
- **3 Visões do Tabuleiro:**
  - **Espectadores:** entram por padrão na **visão lateral 90°** (Brancas à esquerda, Pretas à direita, peças sempre em pé `0°`), podendo alternar para Brancas/Pretas.
  - **Jogadores:** podem girar 180° localmente a qualquer momento; marcações, setas e pre-moves são **100% privados**.
- **Marcações Coloridas e Setas Numeradas com Lock:**
  - 3 cores (**Vermelho**, **Azul** via `Alt`+direito, **Verde** via `Shift`+direito ou paleta rápida).
  - Setas retas e **setas em `L` de 90°** para movimentos de Cavalo, com numeração sequencial (`1, 2, 3...`).
  - **3 cliques direitos na mesma casa em `<= 2s`** travam a casa; **clique esquerdo logo após desenhar uma seta** (ou no badge numérico) trava a seta entre turnos.
- **Fila de até 10 Pre-moves:** tabuleiro fantasma local + execução automática se legal + cancelamento total imediato se ficar ilegal.
- **Controles de Tempo e Modos FEN:** presets `1/5/10 min × 0/+2/+5s`, *Sem relógio*, e modo livre customizável (ex.: `30s + 30s`). Modos **Clássico**, **Só Rainhas**, **Tudo Peão**, **Cavalaria Pesada** e **FEN Customizada**.
- **Memes Sonoros & Arquibancada:** reações estilo Clash Royale com áudio sintetizado via Web Audio API (0 KB MP3), barra de torcida ao vivo, bolão de moedas virtuais (`localStorage`) + *Auxílio Capivara (+200)*.
- **Salas por Código de 5 Caracteres + Senha Opcional (SHA-256):** cada mesa gera um código curto e legível (ex.: `K7M9P`), com senha opcional armazenada apenas como hash `SHA-256` salgado por sala, headers HTTP/CSP e proteção contra força bruta.
- **Pronto para 4G/5G sem Servidor TURN:** usa WebSocket (`wss://`) sobre porta padrão HTTPS (`443`) com mensagens delta incrementais (`move-applied` ~220 bytes/lance, menos de 20 KB por partida inteira), lances otimistas locais (`0ms` percebidos) e *watchdog* de reconexão para trocas Wi-Fi ↔ 4G.
- **Interface Minimalista em Camadas & Mobile-First:** tela principal limpa com ajustes ocultos por padrão; no celular, tabuleiro + relógios + barra de ações cabem em 100% da tela sem rolagem, abrindo *Bottom Sheets* sob demanda.
- **Histórico Visível & Replay Interativo:** partidas concluídas salvas localmente com replay passo a passo, navegação por setas, cópia de PGN/FEN e peças capturadas + vantagem material ao vivo.
- **100% Personalizável & Placar H2H Local:** logo própria, **5 skins de peças SVG** (`Staunton`, `Neo Bold`, `Royal Ouro`, `Minimal`, `Pixel 8-bit`), **4 pacotes de som** sintetizados (`Madeira Clássica`, `Arena Clash`, `Neon Synth`, `Silencioso`), **8 temas prontos** + editor livre de cores (inclusive setas) e placar H2H com Exportar/Importar JSON.

---

## 🧱 Arquitetura do Monorepo

```text
eleitochess/
├── shared/    # Motor puro TypeScript (regras chess.js, relógio, coordenadas, setas, premoves, roomReducer, protocolo) + Vitest
├── server/    # Servidor local Node.js + ws (dev offline)
├── worker/    # Produção: Cloudflare Workers + Durable Objects (ChessRoomDO com SQLite + WebSocket Hibernation + alarmes)
└── web/       # Frontend modular React + TypeScript + Vite
```

---

## 🚀 Rodando Localmente

Pré-requisito: **Node.js 20+**.

```bash
# 1. Instalar dependências de todos os pacotes
npm run install:all

# 2. Compilar o motor compartilhado (shared)
npm --prefix shared run build

# 3. Subir servidor local (porta 8787) + frontend Vite (porta 5173) em paralelo
npm run dev
```

Acesse **http://localhost:5173**.

---

## 🧪 Testes, Typecheck e Build

```bash
# Suíte completa de testes automatizados do motor (Vitest)
npm test

# Verificação de tipos em shared, server, web e worker
npm run typecheck

# Build completo de produção (shared, server e web)
npm run build
```

---

## ☁️ Deploy Gratuito

### Opção A — Tudo no Cloudflare Workers (Static Assets + Durable Objects)

```bash
# Fazer login no Wrangler na primeira vez
./worker/node_modules/.bin/wrangler login

# Compila shared + web e faz deploy do Worker + Durable Object
npm run deploy:cf
```

### Opção B — Frontend na Vercel + Backend no Cloudflare Workers

1. Faça deploy do Worker: `./worker/node_modules/.bin/wrangler deploy -c wrangler.jsonc` (opcionalmente configure `ALLOWED_ORIGINS` em `wrangler.jsonc` com o domínio da Vercel).
2. Conecte este repositório na Vercel (o `vercel.json` já está pronto) e defina a variável de ambiente:
   - `VITE_SERVER_URL=https://<seu-worker>.workers.dev`
