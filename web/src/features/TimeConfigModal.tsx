import React, { useState } from 'react';
import {
  DEFAULT_BASE_MINUTES,
  DEFAULT_INCREMENT_SECONDS,
  GAME_MODES,
  TIME_PRESETS,
  formatTimeControlLabel,
  sanitizeTimeControl,
  validateCustomFen,
  type GameModeId,
  type RoomConfig,
  type TimeControlConfig,
} from '@eleitochess/shared';

interface TimeConfigModalProps {
  config: RoomConfig;
  onApply: (patch: {
    timeControl: TimeControlConfig;
    modeId: GameModeId;
    customFen?: string;
  }) => void;
  onClose: () => void;
}

export const TimeConfigModal: React.FC<TimeConfigModalProps> = ({
  config,
  onApply,
  onClose,
}) => {
  const [unlimited, setUnlimited] = useState(config.timeControl.unlimited);
  const initSec = Math.round(config.timeControl.initialMs / 1000);
  const initialUseSeconds = !config.timeControl.unlimited && (initSec < 60 || initSec % 60 !== 0);

  const [baseUnit, setBaseUnit] = useState<'min' | 'sec'>(initialUseSeconds ? 'sec' : 'min');
  const [baseValue, setBaseValue] = useState<number>(
    config.timeControl.unlimited ? 5 : initialUseSeconds ? initSec : Math.round(initSec / 60)
  );
  const [incSec, setIncSec] = useState<number>(Math.round(config.timeControl.incrementMs / 1000));

  const [modeId, setModeId] = useState<GameModeId>(config.modeId);
  const [customFen, setCustomFen] = useState<string>(config.startFen);
  const [fenError, setFenError] = useState<string | null>(null);

  const currentTc: TimeControlConfig = sanitizeTimeControl({
    unlimited,
    initialMs: (baseUnit === 'min' ? baseValue * 60 : baseValue) * 1000,
    incrementMs: incSec * 1000,
  });

  const applyPreset = (tc: TimeControlConfig) => {
    setUnlimited(tc.unlimited);
    if (!tc.unlimited) {
      const secs = Math.round(tc.initialMs / 1000);
      if (secs >= 60 && secs % 60 === 0) {
        setBaseUnit('min');
        setBaseValue(secs / 60);
      } else {
        setBaseUnit('sec');
        setBaseValue(secs);
      }
      setIncSec(Math.round(tc.incrementMs / 1000));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (modeId === 'custom') {
      const check = validateCustomFen(customFen);
      if (!check.valid) {
        setFenError(check.error ?? 'FEN inválida.');
        return;
      }
      onApply({ timeControl: currentTc, modeId: 'custom', customFen: check.normalizedFen });
      onClose();
      return;
    }

    onApply({ timeControl: currentTc, modeId });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>⚙️ Tempo e Modo de Jogo</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body stack-md">
          <div className="section-block">
            <div className="section-title-row">
              <h3>⏱️ Presets Rápidos</h3>
              <span className="badge-accent">{formatTimeControlLabel(currentTc)}</span>
            </div>

            <div className="preset-grid">
              {DEFAULT_BASE_MINUTES.map((min) =>
                DEFAULT_INCREMENT_SECONDS.map((inc) => {
                  const id = `${min}+${inc}`;
                  const preset = TIME_PRESETS.find((p) => p.id === id)!;
                  const active =
                    !unlimited &&
                    currentTc.initialMs === preset.config.initialMs &&
                    currentTc.incrementMs === preset.config.incrementMs;
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`chip-btn ${active ? 'active' : ''}`}
                      onClick={() => applyPreset(preset.config)}
                    >
                      <strong>{min} min</strong>
                      <small>{inc > 0 ? `+${inc}s` : '+0s'}</small>
                    </button>
                  );
                })
              )}
            </div>

            <div className="row-wrap gap-sm mt-sm">
              <button
                type="button"
                className={`chip-btn ${unlimited ? 'active' : ''}`}
                onClick={() => setUnlimited(true)}
              >
                ♾️ Sem relógio
              </button>
              <button
                type="button"
                className={`chip-btn ${
                  !unlimited && currentTc.initialMs === 30_000 && currentTc.incrementMs === 30_000
                    ? 'active'
                    : ''
                }`}
                onClick={() =>
                  applyPreset({ initialMs: 30_000, incrementMs: 30_000, unlimited: false })
                }
              >
                ⚡ Caos 30s + 30s
              </button>
            </div>
          </div>

          <div className="section-block">
            <h3>🎛️ Relógio Livre Customizável</h3>
            <div className="custom-time-row">
              <label className="field">
                <span>Tempo base</span>
                <div className="input-with-unit">
                  <input
                    type="number"
                    min={baseUnit === 'sec' ? 5 : 1}
                    max={baseUnit === 'sec' ? 10800 : 180}
                    value={baseValue}
                    disabled={unlimited}
                    onChange={(e) => {
                      setUnlimited(false);
                      setBaseValue(Math.max(1, Number(e.target.value) || 1));
                    }}
                  />
                  <select
                    value={baseUnit}
                    disabled={unlimited}
                    onChange={(e) => {
                      const next = e.target.value as 'min' | 'sec';
                      setBaseUnit(next);
                      setBaseValue((v) => (next === 'sec' ? v * 60 : Math.max(1, Math.round(v / 60))));
                    }}
                  >
                    <option value="min">min</option>
                    <option value="sec">seg</option>
                  </select>
                </div>
              </label>

              <label className="field">
                <span>Incremento por lance (0–180s)</span>
                <div className="input-with-unit">
                  <input
                    type="number"
                    min={0}
                    max={180}
                    value={incSec}
                    disabled={unlimited}
                    onChange={(e) => {
                      setUnlimited(false);
                      setIncSec(Math.max(0, Math.min(180, Number(e.target.value) || 0)));
                    }}
                  />
                  <span className="unit-tag">seg</span>
                </div>
              </label>
            </div>
          </div>

          <div className="section-block">
            <h3>♟️ Modo de Jogo</h3>
            <div className="mode-grid">
              {GAME_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`mode-card ${modeId === m.id ? 'active' : ''}`}
                  onClick={() => {
                    setModeId(m.id);
                    setFenError(null);
                  }}
                >
                  <strong>{m.name}</strong>
                  <span>{m.description}</span>
                </button>
              ))}
              <button
                type="button"
                className={`mode-card ${modeId === 'custom' ? 'active' : ''}`}
                onClick={() => setModeId('custom')}
              >
                <strong>FEN Customizada</strong>
                <span>Cole qualquer posição inicial válida com 1 Rei por lado.</span>
              </button>
            </div>

            {modeId === 'custom' && (
              <div className="mt-sm">
                <input
                  type="text"
                  className="text-input mono"
                  value={customFen}
                  placeholder="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
                  onChange={(e) => {
                    setCustomFen(e.target.value);
                    const check = validateCustomFen(e.target.value);
                    setFenError(check.valid ? null : check.error ?? 'FEN inválida.');
                  }}
                />
                {fenError && <p className="error-text mt-xs">{fenError}</p>}
              </div>
            )}
          </div>

          <p className="hint-text">
            🛡️ Segurança anti-erros: alterar tempo ou modo desmarca o &ldquo;Pronto&rdquo; de ambos os
            jogadores automaticamente.
          </p>

          <div className="modal-footer">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={modeId === 'custom' && Boolean(fenError)}>
              Aplicar Regras
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
