import React, { useState } from 'react';
import {
  formatTimeControlLabel,
  GAME_MODES,
  generateChess960Fen,
  getModePreset,
  sanitizeTimeControl,
  validateCustomFen,
  type GameModeId,
  type RoomConfig,
  type TimeControlConfig,
} from '@eleitochess/shared';
import type { PieceStyle } from '../lib/themes.ts';
import { BiIcon } from '../components/BiIcon.tsx';
import { CustomBoardEditor } from './CustomBoardEditor.tsx';

interface TimeConfigModalProps {
  config: RoomConfig;
  pieceStyle?: PieceStyle;
  initialTab?: 'mode' | 'time';
  showAntiErrorNotice?: boolean;
  /** Show optional "Rei da Mesa" toggle (for online rooms) */
  showKingOfTableOption?: boolean;
  onApply: (patch: {
    timeControl: TimeControlConfig;
    modeId: GameModeId;
    customFen?: string;
    kingOfTable?: boolean;
    teamRelay?: boolean;
  }) => void;
  onClose: () => void;
}

const SPEED_OPTIONS: Array<{ label: string; tag: string; minutes: number }> = [
  { label: '1 min', tag: 'Bullet', minutes: 1 },
  { label: '5 min', tag: 'Blitz', minutes: 5 },
  { label: '10 min', tag: 'Rapid', minutes: 10 },
];

const INC_PRESETS = [0, 2, 5, 10, 30] as const;

export const TimeConfigModal: React.FC<TimeConfigModalProps> = ({
  config,
  pieceStyle = 'staunty',
  initialTab = 'mode',
  showAntiErrorNotice = true,
  showKingOfTableOption = true,
  onApply,
  onClose,
}) => {
  const [tab, setTab] = useState<'mode' | 'time'>(initialTab);
  const [kingOfTable, setKingOfTable] = useState<boolean>(Boolean(config.kingOfTable));
  const [teamRelay, setTeamRelay] = useState<boolean>(Boolean(config.teamRelay));
  const [perMove, setPerMove] = useState<boolean>(Boolean(config.timeControl.perMove));
  const [unlimited, setUnlimited] = useState(config.timeControl.unlimited);
  const initSec = Math.round(config.timeControl.initialMs / 1000);
  const isPresetBase = !unlimited && !perMove && [60, 300, 600].includes(initSec);

  const [baseUnit, setBaseUnit] = useState<'min' | 'sec'>(
    !unlimited && (initSec < 60 || initSec % 60 !== 0) ? 'sec' : 'min'
  );
  const [baseValue, setBaseValue] = useState<number>(
    unlimited ? 10 : initSec < 60 || initSec % 60 !== 0 ? initSec : Math.round(initSec / 60)
  );
  const [customBaseOpen, setCustomBaseOpen] = useState<boolean>(!unlimited && !isPresetBase);

  const initialIncSec = Math.round(config.timeControl.incrementMs / 1000);
  const [incSec, setIncSec] = useState<number>(initialIncSec);
  const [customIncOpen, setCustomIncOpen] = useState<boolean>(
    !INC_PRESETS.includes(initialIncSec as (typeof INC_PRESETS)[number])
  );

  const [modeId, setModeId] = useState<GameModeId>(config.modeId);
  const [previewFen, setPreviewFen] = useState<string>(() =>
    config.modeId === 'chess960' && config.startFen === getModePreset('classic').fen
      ? generateChess960Fen()
      : config.startFen
  );
  const [customValid, setCustomValid] = useState<boolean>(true);

  const selectMode = (nextMode: GameModeId) => {
    setModeId(nextMode);
    if (nextMode === 'custom') {
      // Keep the current board layout so the player can edit directly from whatever mode they had!
      const check = validateCustomFen(previewFen);
      setCustomValid(check.valid);
      return;
    }
    if (nextMode === 'chess960') {
      setPreviewFen(generateChess960Fen());
      setCustomValid(true);
      return;
    }
    setPreviewFen(getModePreset(nextMode).fen);
    setCustomValid(true);
  };

  const currentTc: TimeControlConfig = sanitizeTimeControl({
    unlimited,
    initialMs: (baseUnit === 'min' ? baseValue * 60 : baseValue) * 1000,
    incrementMs: unlimited || perMove ? 0 : incSec * 1000,
    perMove: unlimited ? false : perMove,
  });

  const selectPresetMinutes = (min: number) => {
    setUnlimited(false);
    setPerMove(false);
    setCustomBaseOpen(false);
    setBaseUnit('min');
    setBaseValue(min);
  };

  const selectShotClock15s = () => {
    setUnlimited(false);
    setPerMove(true);
    setCustomBaseOpen(false);
    setBaseUnit('sec');
    setBaseValue(15);
    setIncSec(0);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (modeId === 'custom') {
      const check = validateCustomFen(previewFen);
      if (!check.valid) return;
      onApply({
        timeControl: currentTc,
        modeId: 'custom',
        customFen: check.normalizedFen,
        kingOfTable,
        teamRelay,
      });
      onClose();
      return;
    }

    onApply({ timeControl: currentTc, modeId, kingOfTable, teamRelay });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <BiIcon name="sliders" /> Modos &amp; Relógio
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            <BiIcon name="x-lg" />
          </button>
        </div>

        <div className="modal-tabs">
          <button
            type="button"
            className={tab === 'mode' ? 'active' : ''}
            onClick={() => setTab('mode')}
          >
            <BiIcon name="grid-3x3-gap" fill={tab === 'mode'} /> Modos &amp; Editor
          </button>
          <button
            type="button"
            className={tab === 'time' ? 'active' : ''}
            onClick={() => setTab('time')}
          >
            <BiIcon name="clock" fill={tab === 'time'} /> Relógio ({formatTimeControlLabel(currentTc)})
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body stack-md">
          {tab === 'mode' && (
            <div className="section-block stack-md">
              <div className="mode-grid">
                {GAME_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`mode-card ${modeId === m.id ? 'active' : ''}`}
                    onClick={() => selectMode(m.id)}
                  >
                    <strong>{m.name}</strong>
                    <span>{m.description}</span>
                  </button>
                ))}
                <button
                  type="button"
                  className={`mode-card ${modeId === 'custom' ? 'active' : ''}`}
                  onClick={() => selectMode('custom')}
                >
                  <strong>
                    <BiIcon name="pencil" fill={modeId === 'custom'} /> Personalizado (Editor Visual)
                  </strong>
                  <span>Clique nas casas e monte seu próprio exército livremente!</span>
                </button>
              </div>

              {showKingOfTableOption && (
                <div className="stack-xs">
                  <label className="checkbox-card king-of-table-toggle">
                    <input
                      type="checkbox"
                      checked={teamRelay}
                      onChange={(e) => {
                        const next = e.target.checked;
                        setTeamRelay(next);
                        if (next) {
                          setKingOfTable(false);
                          selectShotClock15s();
                        }
                      }}
                    />
                    <div>
                      <strong>
                        <BiIcon name="people" fill={teamRelay} /> Modo Revezamento em Times (até
                        3v3 = 6 jogadores!)
                      </strong>
                      <div className="muted-text text-sm">
                        Dois times de até 3 amigos compartilham o mesmo tabuleiro alternando quem faz
                        cada lance! Ao ativar, já sugere 15s por lance.
                      </div>
                    </div>
                  </label>

                  <label className="checkbox-card king-of-table-toggle">
                    <input
                      type="checkbox"
                      checked={kingOfTable}
                      disabled={teamRelay}
                      onChange={(e) => setKingOfTable(e.target.checked)}
                    />
                    <div>
                      <strong>
                        <BiIcon name="trophy" fill={kingOfTable} /> Modo Rei da Mesa (Quem ganha fica — 1v1)
                      </strong>
                      <div className="muted-text text-sm">
                        Desativado por padrão. Quando ligado, quem perde vai para a fila da torcida e
                        o próximo espectador assume a cadeira automaticamente!
                      </div>
                    </div>
                  </label>
                </div>
              )}

              {/* Board is ALWAYS visible showing the exact selected mode & editable in 1 click! */}
              <CustomBoardEditor
                fen={previewFen}
                modeId={modeId}
                editable={modeId === 'custom'}
                pieceStyle={pieceStyle}
                onRequestEdit={() => selectMode('custom')}
                onReroll960={() => setPreviewFen(generateChess960Fen())}
                onChangeFen={(fen, valid) => {
                  setPreviewFen(fen);
                  setCustomValid(valid);
                }}
              />
            </div>
          )}

          {tab === 'time' && (
            <div className="clock-config-clean stack-md">
              {/* Section 1: Base Time */}
              <div className="clock-section stack-sm">
                <div className="section-title-row">
                  <h3>
                    <BiIcon name="clock" fill /> Tempo por jogador
                  </h3>
                  <span className="badge-accent">{formatTimeControlLabel(currentTc)}</span>
                </div>

                <div className="speed-grid-3">
                  {SPEED_OPTIONS.map((opt) => {
                    const active =
                      !unlimited &&
                      !perMove &&
                      !customBaseOpen &&
                      baseUnit === 'min' &&
                      baseValue === opt.minutes;
                    return (
                      <button
                        key={opt.minutes}
                        type="button"
                        className={`pill-choice ${active ? 'active' : ''}`}
                        onClick={() => selectPresetMinutes(opt.minutes)}
                      >
                        <strong>{opt.label}</strong>
                        <small>{opt.tag}</small>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  className={`pill-choice pill-choice-row ${
                    !unlimited && perMove && baseUnit === 'sec' && baseValue === 15 ? 'active' : ''
                  }`}
                  onClick={selectShotClock15s}
                >
                  <strong>
                    <BiIcon
                      name="lightning-charge"
                      fill={!unlimited && perMove && baseUnit === 'sec' && baseValue === 15}
                    />{' '}
                    15s por lance (Shot Clock · ideal pro 3v3!)
                  </strong>
                </button>

                <div className="two-col">
                  <button
                    type="button"
                    className={`pill-choice pill-choice-row ${unlimited ? 'active' : ''}`}
                    onClick={() => {
                      setUnlimited(true);
                      setPerMove(false);
                      setCustomBaseOpen(false);
                    }}
                  >
                    <strong>
                      <BiIcon name="infinity" /> Sem relógio
                    </strong>
                  </button>
                  <button
                    type="button"
                    className={`pill-choice pill-choice-row ${!unlimited && customBaseOpen ? 'active' : ''}`}
                    onClick={() => {
                      setUnlimited(false);
                      setCustomBaseOpen(true);
                    }}
                  >
                    <strong>
                      <BiIcon name="sliders" /> Personalizar tempo
                    </strong>
                  </button>
                </div>

                {!unlimited && (
                  <label className="checkbox-card">
                    <input
                      type="checkbox"
                      checked={perMove}
                      onChange={(e) => {
                        setPerMove(e.target.checked);
                        if (e.target.checked) setIncSec(0);
                      }}
                    />
                    <div>
                      <strong>
                        <BiIcon name="lightning-charge" fill={perMove} /> Tempo por lance (Shot Clock)
                      </strong>
                      <div className="muted-text text-sm">
                        O relógio reseta para {baseValue} {baseUnit === 'min' ? 'min' : 'seg'} a cada
                        jogada! Se acabar na sua vez, o time perde no tempo.
                      </div>
                    </div>
                  </label>
                )}

                {!unlimited && customBaseOpen && (
                  <div className="inline-custom-box">
                    <span className="field-label">Defina o tempo base (ex: 30 seg ou 15 min)</span>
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
                  </div>
                )}
              </div>

              {/* Section 2: Increment — Clean Pills (Nenhum first, ZERO checkboxes!) */}
              {!unlimited && !perMove && (
                <div className="clock-section stack-sm">
                  <h3>➕ Tempo extra por lance</h3>
                  <div className="inc-pill-grid">
                    {INC_PRESETS.map((s) => {
                      const active = !customIncOpen && incSec === s;
                      return (
                        <button
                          key={s}
                          type="button"
                          className={`pill-choice pill-choice-sm ${active ? 'active' : ''}`}
                          onClick={() => {
                            setCustomIncOpen(false);
                            setIncSec(s);
                          }}
                        >
                          <strong>{s === 0 ? 'Nenhum' : `+${s}s`}</strong>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      className={`pill-choice pill-choice-sm ${customIncOpen ? 'active' : ''}`}
                      onClick={() => {
                        setCustomIncOpen(true);
                        if (incSec === 0) setIncSec(15);
                      }}
                    >
                      <strong>Outro</strong>
                    </button>
                  </div>

                  {customIncOpen && (
                    <div className="inline-custom-box">
                      <span className="field-label">Segundos adicionados após cada lance (0–180s)</span>
                      <div className="input-with-unit">
                        <input
                          type="number"
                          min={0}
                          max={180}
                          value={incSec}
                          onChange={(e) =>
                            setIncSec(Math.max(0, Math.min(180, Number(e.target.value) || 0)))
                          }
                        />
                        <span className="unit-tag">segundos</span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {showAntiErrorNotice && (
            <p className="hint-text">
              🛡️ Alterar regras no lobby desmarca o &ldquo;Pronto&rdquo; dos jogadores automaticamente.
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
              Aplicar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
