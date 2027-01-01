import React from 'react';
import type { SandboxMove } from '../hooks/useSandboxMoves.ts';
import { BiIcon } from './BiIcon.tsx';

interface SandboxBannerProps {
  sandboxMoves: SandboxMove[];
  sandboxIndex: number;
  onJumpTo: (idx: number) => void;
  onUndo: () => void;
  onExit: () => void;
}

export const SandboxBanner: React.FC<SandboxBannerProps> = ({
  sandboxMoves,
  sandboxIndex,
  onJumpTo,
  onUndo,
  onExit,
}) => {
  if (sandboxIndex === 0 || sandboxMoves.length === 0) return null;

  return (
    <div className="sandbox-test-banner" role="status">
      <div className="sandbox-banner-top">
        <div className="sandbox-badge-group">
          <span className="sandbox-pill">
            <BiIcon name="compass" fill /> MODO TESTE
          </span>
          <span className="sandbox-subtext">
            Simulação temporária · <strong>não fica salva</strong>
          </span>
        </div>
        <div className="row-wrap gap-xs">
          <button
            type="button"
            className="btn btn-secondary btn-xs"
            onClick={onUndo}
            title="Desfazer último lance de teste"
          >
            <BiIcon name="arrow-counterclockwise" /> Voltar
          </button>
          <button
            type="button"
            className="btn-sandbox-exit"
            onClick={onExit}
            title="Sair do Modo Teste e voltar à partida real"
          >
            <BiIcon name="x-lg" /> Sair do teste
          </button>
        </div>
      </div>

      <div className="sandbox-moves-strip">
        {sandboxMoves.map((m, idx) => (
          <button
            key={`${m.from}-${m.to}-${idx}`}
            type="button"
            className={`sandbox-move-chip ${sandboxIndex === idx + 1 ? 'active' : ''}`}
            onClick={() => onJumpTo(idx + 1)}
          >
            {idx + 1}. {m.san}
          </button>
        ))}
      </div>
    </div>
  );
};
