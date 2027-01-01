import React, { useState } from 'react';
import {
  formatTimeControlLabel,
  GAME_MODES,
  sanitizeTimeControl,
  validateCustomFen,
  type GameModeId,
  type RoomConfig,
  type TimeControlConfig,
} from '@eleitochess/shared';
import type { PieceStyle } from '../lib/themes.ts';
import { CustomBoardEditor } from './CustomBoardEditor.tsx';

interface TimeConfigModalProps {
  config: RoomConfig;
  pieceStyle?: PieceStyle;
  initialTab?: 'mode' | 'time';
  showAntiErrorNotice?: boolean;
  onApply: (patch: {
    timeControl: TimeControlConfig;
    modeId: GameModeId;
    customFen?: string;
  }) => void;
  onClose: () => void;
}

const SPEED_OPTIONS: Array<{ label: string; tag: string; minutes: number }> = [
  { label: '1 min', tag: 'Bullet', minutes: 1 },
  { label: '5 min', tag: 'Blitz', minutes: 5 },
  { label: '10 min', tag: 'Rapid', minutes: 10 },
];

const INC_CHIPS = [2, 5, 10, 30];

export const TimeConfigModal: React.FC<TimeConfigModalProps> = ({
  config,
  pieceStyle = 'staunty',
  initialTab = 'mode',
  showAntiErrorNotice = true,
  onApply,
  onClose,
}) => {
  const [tab, setTab] = useState<'mode' | 'time'>(initialTab);
  const [unlimited, setUnlimited] = useState(config.timeControl.unlimited);
  const initSec = Math.round(config.timeControl.initialMs / 1000);
  const initialUseSeconds = !config.timeControl.unlimited && (initSec < 60 || initSec % 60 !== 0);

  const [baseUnit, setBaseUnit] = useState<'min' | 'sec'>(initialUseSeconds ? 'sec' : 'min');
  const [baseValue, setBaseValue] = useState<number>(
    config.timeControl.unlimited ? 10 : initialUseSeconds ? initSec : Math.round(initSec / 60)
  );
  // Increment OFF by default unless config already has incrementMs > 0
  const [useIncrement, setUseIncrement] = useState<boolean>(config.timeControl.incrementMs > 0);
  const [incSec, setIncSec] = useState<number>(
    config.timeControl.incrementMs > 0 ? Math.round(config.timeControl.incrementMs / 1000) : 2
  );
  const [showFreeTime, setShowFreeTime] = useState<boolean>(initialUseSeconds);

  const [modeId, setModeId] = useState<GameModeId>(config.modeId);
  const [customFen, setCustomFen] = useState<string>(config.startFen);
  const [customValid, setCustomValid] = useState<boolean>(true);

  const currentTc: TimeControlConfig = sanitizeTimeControl({
    unlimited,
    initialMs: (baseUnit === 'min' ? baseValue * 60 : baseValue) * 1000,
    incrementMs: useIncrement ? incSec * 1000 : 0,
  });

  const selectMinutes = (min: number) => {
    setUnlimited(false);
    setBaseUnit('min');
    setBaseValue(min);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (modeId === 'custom') {
      const check = validateCustomFen(customFen);
      if (!check.valid) return;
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
          <h2>⚙️ Regras, Modos & Tempo</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            ✕
          </button>
        </div>

        <div className="modal-tabs">
          <button
            type="button"
            className={tab === 'mode' ? 'active' : ''}
            onClick={() => setTab('mode')}
          >
            ♟️ Modos & Editor
          </button>
          <button
            type="button"
            className={tab === 'time' ? 'active' : ''}
            onClick={() => setTab('time')}
          >
            ⏱️ Relógio ({formatTimeControlLabel(currentTc)})
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body stack-md">
          {tab === 'mode' && (
            <div className="section-block stack-sm">
              <div className="mode-grid">
                {GAME_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`mode-card ${modeId === m.id ? 'active' : ''}`}
                    onClick={() => setModeId(m.id)}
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
                  <strong>🎨 Personalizado (Editor Visual)</strong>
                  <span>Clique nas casas e monte seu próprio exército livremente!</span>
                </button>
              </div>

              {modeId === 'custom' && (
                <CustomBoardEditor
                  initialFen={customFen}
                  pieceStyle={pieceStyle}
                  onChangeFen={(fen, valid) => {
                    setCustomFen(fen);
                    setCustomValid(valid);
                  }}
                />
              )}
            </div>
          )}

          {tab === 'time' && (
            <div className="stack-md">
              <div className="section-block stack-sm">
                <div className="section-title-row">
                  <h3>Ritmo da Partida</h3>
                  <span className="badge-accent">{formatTimeControlLabel(currentTc)}</span>
                </div>

                <div className="speed-grid-3">
                  {SPEED_OPTIONS.map((opt) => {
                    const active =
                      !unlimited &&
                      baseUnit === 'min' &&
                      baseValue === opt.minutes;
                    return (
                      <button
                        key={opt.minutes}
                        type="button"
                        className={`chip-btn ${active ? 'active' : ''}`}
                        onClick={() => selectMinutes(opt.minutes)}
                      >
                        <strong>{opt.label}</strong>
                        <small>{opt.tag}</small>
                      </button>
                    );
                  })}
                </div>

                <div className="row-wrap gap-xs">
                  <button
                    type="button"
                    className={`chip-btn chip-xs ${unlimited ? 'active' : ''}`}
                    onClick={() => setUnlimited(true)}
                  >
                    ♾️ Sem relógio
                  </button>
                  <button
                    type="button"
                    className={`chip-btn chip-xs ${showFreeTime ? 'active' : ''}`}
                    onClick={() => {
                      setUnlimited(false);
                      setShowFreeTime((v) => !v);
                    }}
                  >
                    🎛️ Tempo customizado (ex: 30s)
                  </button>
                </div>

                {showFreeTime && !unlimited && (
                  <label className="field">
                    <span>Tempo base livre</span>
                    <div className="input-with-unit">
                      <input
                        type="number"
                        min={baseUnit === 'sec' ? 5 : 1}
                        max={baseUnit === 'sec' ? 10800 : 180}
                        value={baseValue}
                        onChange={(e) => setBaseValue(Math.max(1, Number(e.target.value) || 1))}
                      />
                      <select
                        value={baseUnit}
                        onChange={(e) => {
                          const next = e.target.value as 'min' | 'sec';
                          setBaseUnit(next);
                          setBaseValue((v) =>
                            next === 'sec' ? v * 60 : Math.max(1, Math.round(v / 60))
                          );
                        }}
                      >
                        <option value="min">minutos</option>
                        <option value="sec">segundos</option>
                      </select>
                    </div>
                  </label>
                )}
              </div>

              {/* Optional Increment Toggle — OFF by default */}
              {!unlimited && (
                <div className="section-block stack-sm">
                  <label className="checkbox-card">
                    <input
                      type="checkbox"
                      checked={useIncrement}
                      onChange={(e) => setUseIncrement(e.target.checked)}
                    />
                    <span>⏱️ Adicionar acréscimo por lance (desativado por padrão)</span>
                  </label>

                  {useIncrement && (
                    <div className="stack-xs">
                      <div className="row-wrap gap-xs">
                        {INC_CHIPS.map((s) => (
                          <button
                            key={s}
                            type="button"
                            className={`chip-btn chip-xs ${incSec === s ? 'active' : ''}`}
                            onClick={() => setIncSec(s)}
                          >
                            +{s}s
                          </button>
                        ))}
                        <div className="input-with-unit" style={{ width: 120 }}>
                          <input
                            type="number"
                            min={1}
                            max={180}
                            value={incSec}
                            onChange={(e) =>
                              setIncSec(Math.max(1, Math.min(180, Number(e.target.value) || 1)))
                            }
                          />
                          <span className="unit-tag">s</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {showAntiErrorNotice && (
            <p className="hint-text">
              🛡️ Segurança anti-erros: alterar regras no lobby desmarca o &ldquo;Pronto&rdquo; dos
              jogadores automaticamente.
            </p>
          )}

          <div className="modal-footer">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancelar
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={modeId === 'custom' && !customValid}
            >
              Aplicar Regras
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
