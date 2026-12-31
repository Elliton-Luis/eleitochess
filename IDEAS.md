# 💡 Roadmap & Ideias de Evolução — EleitoChess

Lista viva de ideias de alto impacto para próximas iterações do **EleitoChess**, mantendo o princípio de **0 paywall, leveza máxima e foco em jogar com amigos**.

## 🚀 Alta Prioridade (Alto Impacto / Baixo Esforço)
- [ ] **Botão "Rebobinar Lance" (Takeback amigável):** pedido de volta de lance com confirmação do adversário (perfeito para mesas casuais entre amigos).
- [ ] **Som de alerta nos últimos 10 segundos (Low-Time Tick):** pulso sutil quando o relógio do jogador cai abaixo de 10s.
- [ ] **QR Code no botão Convidar:** gerar QR Code SVG puro na tela para amigos entrarem pelo celular instantaneamente sem digitar o código de 5 caracteres.
- [ ] **Modos Extras via FEN:** *Chess960 (Fischer Random)* com sorteio automático de posição inicial no servidor + *Horda* + *Rei da Colina*.
- [ ] **Atalhos de Teclado Profissionais:** `F` para girar 180°, `C` para limpar temporárias, `Esc` para cancelar pre-moves, `←/→` para navegar nos lances (já implementado!).

## 🔥 Próxima Onda (v2)
- [ ] **Revisão Pós-Jogo com Stockfish WASM 100% no Cliente:** barra de avaliação ao vivo no replay do Histórico (`HistoryModal`), destacando *Brilhante (!!)*, *Melhor Lance*, *Imprecisão* e *Capivarada (??)* sem gastar nada de servidor.
- [ ] **Mini Torneio de Amigos (Arena / Mata-Mata por Código):** 4 a 8 amigos entram com um único código de torneio e o Durable Object pareia rodadas automáticas com tabela ao vivo.
- [ ] **Pacotes de Áudio Customizados / Upload Local:** permitir que o jogador arraste seus próprios `.mp3/.ogg` curtos (salvos em `IndexedDB`) para som de captura, xeque-mate e memes.
- [ ] **Bughouse / Xadrez 4 Jogadores em Duplas:** duas mesas sincronizadas lado a lado trocando peças capturadas.
- [ ] **PWA Offline + Modo Pass-and-Play:** jogar 2 pessoas no mesmo celular/tablet sem internet usando o motor `@eleitochess/shared`.

## 🛡️ Melhorias Contínuas de Rede & Performance
- [x] Mensagens delta `move-applied` (~220 bytes/lance, >95% menos tráfego que estado completo).
- [x] Lances otimistas locais (`0ms` percebidos) com reconciliação autoritativa.
- [x] Animação de peças via GPU `translate3d` + `React.memo` por camada.
- [ ] **Compressão binária / ArrayBuffer opcional** caso o número de espectadores em uma sala ultrapasse dezenas simultâneas.
- [ ] **Detecção automática de Tripla Repetição em partidas longas** (rastrear contador de posições FEN simplificadas no `roomReducer.ts`).
