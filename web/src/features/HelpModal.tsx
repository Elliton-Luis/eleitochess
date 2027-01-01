import React from 'react';

interface HelpModalProps {
  onClose: () => void;
}

export const HelpModal: React.FC<HelpModalProps> = ({ onClose }) => {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>❓ Guia Rápido — EleitoChess</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            ✕
          </button>
        </div>

        <div className="modal-body stack-md">
          <div className="help-grid">
            <div className="help-card">
              <h3>🪑 Mesa Anti-Erros & Código</h3>
              <p>
                Todo mundo entra primeiro na <strong>Arquibancada</strong>. Para jogar, sente em uma
                cadeira (Brancas ou Pretas) e clique em <strong>Pronto</strong>. A partida só começa
                quando os dois confirmarem!
              </p>
            </div>

            <div className="help-card">
              <h3>🎨 Marcações Coloridas & Lock</h3>
              <p>
                <strong>1 clique direito</strong> marca a casa temporariamente.{' '}
                <strong>3 cliques direitos na mesma casa em até 2 segundos</strong> travam a casa
                (<code>🔒</code>), mantendo ela fixa mesmo depois dos lances!
              </p>
            </div>

            <div className="help-card">
              <h3>↗️ Setas Numeradas em L & Lock</h3>
              <p>
                <strong>Arraste com o botão direito</strong> para desenhar setas numeradas (cavalos
                fazem curva em <code>L</code> de 90°). Use <code>Alt</code>=Azul e{' '}
                <code>Shift</code>=Verde. <strong>Clique esquerdo logo após desenhar</strong> (ou no
                número da seta) trava a seta!
              </p>
            </div>

            <div className="help-card">
              <h3>⚡ Até 10 Pre-moves Encadeados</h3>
              <p>
                No turno do adversário, mova suas peças para enfileirar até <strong>10 pre-moves</strong>{' '}
                com tabuleiro fantasma. Se um lance ficar ilegal, toda a fila cancela na hora para
                evitar capivaradas.
              </p>
            </div>

            <div className="help-card">
              <h3>👀 Visão Lateral 90° & Bolão</h3>
              <p>
                Espectadores entram na visão física lateral de 90° (Brancas à esquerda, Pretas à
                direita), podem torcer, mandar memes e apostar moedas virtuais até o 2º lance.
              </p>
            </div>

            <div className="help-card">
              <h3>🤖 Voltar Lance, Modos & Stockfish</h3>
              <p>
                Use <strong>↩️ Voltar Lance</strong> em jogos casuais (precisa do OK do rival). Ao
                fim da partida, mude o modo/tempo sem sair da sala ou abra o{' '}
                <strong>Histórico</strong> para analisar lances com o <strong>Stockfish</strong>!
              </p>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Entendi, bora jogar!
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
