import React from 'react';

interface HelpModalProps {
  onClose: () => void;
}

export const HelpModal: React.FC<HelpModalProps> = ({ onClose }) => {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-xl" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>❓ Guia Visual Interativo — EleitoChess</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            ✕
          </button>
        </div>

        <div className="modal-body stack-md">
          <div className="help-grid">
            {/* 1. Anti-Error Seats + 2x Ready */}
            <div className="help-card help-visual-card">
              <div className="help-demo-stage" aria-hidden="true">
                <div className="demo-seats-row">
                  <div className="demo-seat demo-seat-w">
                    <span>⬜ Brancas</span>
                    <b className="demo-ready-badge d1">✅ Pronto</b>
                  </div>
                  <div className="demo-vs-pulse">▶</div>
                  <div className="demo-seat demo-seat-b">
                    <span>⬛ Pretas</span>
                    <b className="demo-ready-badge d2">✅ Pronto</b>
                  </div>
                </div>
              </div>
              <h3>🪑 Mesa Anti-Erros & Código</h3>
              <p>
                Todo mundo entra primeiro na <strong>Arquibancada</strong>. A partida só começa
                quando os dois sentam nas cadeiras e clicam em <strong>Pronto</strong>.
              </p>
            </div>

            {/* 2. Triple Right-Click Square Lock */}
            <div className="help-card help-visual-card">
              <div className="help-demo-stage" aria-hidden="true">
                <div className="demo-mini-2x2">
                  <div className="demo-sq light" />
                  <div className="demo-sq dark demo-sq-triple-lock">
                    <span className="demo-click-ripple" />
                    <span className="demo-lock-pop">🔒</span>
                  </div>
                  <div className="demo-sq dark" />
                  <div className="demo-sq light" />
                </div>
                <div className="demo-caption-col">
                  <span className="demo-step-pill">1× → 2× → 3× (2s)</span>
                  <small>Trava a casa entre turnos!</small>
                </div>
              </div>
              <h3>🎨 Marcações Coloridas & Lock</h3>
              <p>
                <strong>1 clique direito</strong> marca a casa temporariamente.{' '}
                <strong>3 cliques direitos em até 2s</strong> travam a casa (<code>🔒</code>) até
                você remover!
              </p>
            </div>

            {/* 3. L-Shaped Numbered Arrow + Lock */}
            <div className="help-card help-visual-card">
              <div className="help-demo-stage" aria-hidden="true">
                <div className="demo-mini-3x3">
                  {Array.from({ length: 9 }).map((_, i) => (
                    <div key={i} className={`demo-sq ${i % 2 === 0 ? 'light' : 'dark'}`} />
                  ))}
                  <svg className="demo-arrow-svg" viewBox="0 0 90 90">
                    <polyline
                      points="15,75 15,15 62,15"
                      fill="none"
                      stroke="#22c55e"
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="demo-draw-path"
                    />
                    <polygon points="78,15 60,6 60,24" fill="#22c55e" className="demo-head-pop" />
                    <circle cx="15" cy="15" r="10" fill="#0f172a" stroke="#22c55e" strokeWidth="2.5" />
                    <text x="15" y="16" textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize="10" fontWeight="900">
                      1
                    </text>
                  </svg>
                </div>
                <div className="demo-caption-col">
                  <span className="demo-step-pill">Arraste + Esq. = 🔒</span>
                  <small>Alt=Azul · Shift=Verde</small>
                </div>
              </div>
              <h3>↗️ Setas em L, Voltar & Corte 1&apos;→10&apos;</h3>
              <p>
                <strong>Arraste com botão direito</strong> (ou use <strong>✏️ Setas</strong> no
                celular). Use <strong>↶ Voltar seta</strong> ou o botão grande{' '}
                <strong>✕ Limpar</strong>. Remover a seta <code>1&apos;</code> corta todas acima
                dela!
              </p>
            </div>

            {/* 4. Chained Pre-moves Ghost Piece */}
            <div className="help-card help-visual-card">
              <div className="help-demo-stage" aria-hidden="true">
                <div className="demo-premove-track">
                  <div className="demo-sq light demo-pm-sq">♞</div>
                  <span className="demo-pm-arrow">→</span>
                  <div className="demo-sq dark demo-pm-sq demo-pm-active">
                    <span className="demo-pm-ghost">♞</span>
                    <i className="demo-pm-num">1</i>
                  </div>
                  <span className="demo-pm-arrow">→</span>
                  <div className="demo-sq light demo-pm-sq demo-pm-active2">
                    <span className="demo-pm-ghost">♞</span>
                    <i className="demo-pm-num">2</i>
                  </div>
                </div>
              </div>
              <h3>⚡ Até 10 Pre-moves Fantasma</h3>
              <p>
                Mova suas peças na vez do rival para encadear até <strong>10 lances</strong>. Se o
                lance da frente ficar ilegal, toda a fila cancela na hora automaticamente.
              </p>
            </div>

            {/* 5. Side 90° Spectator View & Cheer Bar */}
            <div className="help-card help-visual-card">
              <div className="help-demo-stage" aria-hidden="true">
                <div className="demo-side90-wrap">
                  <div className="demo-side90-board">
                    <span className="demo-side-w">⬜</span>
                    <span className="demo-side-mid">90°</span>
                    <span className="demo-side-b">⬛</span>
                  </div>
                  <div className="demo-cheer-anim">
                    <div className="demo-cheer-fill" />
                  </div>
                </div>
              </div>
              <h3>👀 Visão Lateral 90° & Torcida</h3>
              <p>
                Espectadores assistem de lado (Brancas à esquerda, Pretas à direita), mandam memes
                sonoros e apostam moedas virtuais até o 2º lance.
              </p>
            </div>

            {/* 6. Stockfish Post-Game Best + Reply + Worst */}
            <div className="help-card help-visual-card">
              <div className="help-demo-stage" aria-hidden="true">
                <div className="demo-sf-wrap">
                  <div className="demo-eval-bar">
                    <div className="demo-eval-fill" />
                  </div>
                  <div className="demo-sf-lines">
                    <span className="sf-tag-green">1→2→3 Você · Rival · Você</span>
                    <span className="sf-tag-red">?? Pior (seta vermelha)</span>
                  </div>
                </div>
              </div>
              <h3>🤖 Stockfish 1→2→3 & Modo Teste</h3>
              <p>
                No histórico ou fim de jogo, mova qualquer peça para entrar no{' '}
                <strong>🧪 Modo Teste</strong> (o tom da tela muda e nada fica salvo). O Stockfish
                mostra <strong>1→2→3</strong> e sempre marca o pior lance com{' '}
                <strong>seta vermelha</strong>!
              </p>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-primary btn-lg" onClick={onClose}>
              Entendi, bora jogar!
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
