import React, { useState } from 'react';
import type { PieceSymbol } from '@eleitochess/shared';
import { ChessPieceSvg } from '../board/pieces.tsx';
import {
  loadSoundSettings,
  playChessSfx,
  saveSoundSettings,
  SOUND_PACKS,
  type SoundSettings,
} from '../lib/sound.ts';
import {
  PIECE_SKINS,
  PRESET_THEMES,
  type AnimSpeed,
  type BoardRadius,
  type EleitoTheme,
  type PieceStyle,
} from '../lib/themes.ts';

interface ThemeModalProps {
  theme: EleitoTheme;
  onChangeTheme: (next: EleitoTheme) => void;
  onClose: () => void;
}

const COLOR_FIELDS: Array<{ key: keyof EleitoTheme; label: string }> = [
  { key: 'pageBg', label: 'Fundo da página' },
  { key: 'cardBg', label: 'Fundo dos cards' },
  { key: 'cardBorder', label: 'Borda dos cards' },
  { key: 'accent', label: 'Cor de destaque' },
  { key: 'text', label: 'Texto principal' },
  { key: 'boardLight', label: 'Casa clara' },
  { key: 'boardDark', label: 'Casa escura' },
  { key: 'lastMove', label: 'Último lance' },
  { key: 'premove', label: 'Cor de pre-move' },
  { key: 'arrowRed', label: 'Seta Vermelha' },
  { key: 'arrowBlue', label: 'Seta Azul' },
  { key: 'arrowGreen', label: 'Seta Verde' },
];

const PREVIEW_PIECES: PieceSymbol[] = ['k', 'q', 'r', 'b', 'n', 'p'];

export const ThemeModal: React.FC<ThemeModalProps> = ({ theme, onChangeTheme, onClose }) => {
  const [tab, setTab] = useState<'themes' | 'pieces' | 'audio'>('themes');
  const [sound, setSound] = useState<SoundSettings>(() => loadSoundSettings());
  const [feedback, setFeedback] = useState<string | null>(null);

  const updateColor = (key: keyof EleitoTheme, value: string) => {
    onChangeTheme({
      ...theme,
      id: 'custom',
      name: 'Personalizado',
      [key]: value,
    });
  };

  const updateSound = (patch: Partial<SoundSettings>) => {
    const next = { ...sound, ...patch };
    setSound(next);
    saveSoundSettings(next);
  };

  const exportTheme = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(theme, null, 2));
      setFeedback('Tema JSON copiado para a área de transferência!');
      window.setTimeout(() => setFeedback(null), 2500);
    } catch {
      setFeedback('Não foi possível copiar o tema.');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>🎨 Estúdio 100% Personalizável</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            ✕
          </button>
        </div>

        <div className="modal-tabs">
          <button
            type="button"
            className={tab === 'themes' ? 'active' : ''}
            onClick={() => setTab('themes')}
          >
            🎨 Temas & Cores
          </button>
          <button
            type="button"
            className={tab === 'pieces' ? 'active' : ''}
            onClick={() => setTab('pieces')}
          >
            ♟️ Peças & Tabuleiro
          </button>
          <button
            type="button"
            className={tab === 'audio' ? 'active' : ''}
            onClick={() => setTab('audio')}
          >
            🔊 Pacotes de Som
          </button>
        </div>

        <div className="modal-body stack-md">
          {feedback && <div className="info-banner">{feedback}</div>}

          {tab === 'themes' && (
            <>
              <div className="section-block">
                <h3>8 Temas Prontos</h3>
                <div className="theme-preset-grid">
                  {PRESET_THEMES.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className={`theme-preset-card ${theme.id === preset.id ? 'active' : ''}`}
                      onClick={() => onChangeTheme({ ...preset })}
                    >
                      <div className="mini-board-swatch">
                        <span style={{ background: preset.boardLight }} />
                        <span style={{ background: preset.boardDark }} />
                        <span style={{ background: preset.boardDark }} />
                        <span style={{ background: preset.boardLight }} />
                      </div>
                      <div className="theme-preset-info">
                        <strong>{preset.name}</strong>
                        <div className="swatch-dots">
                          <i style={{ background: preset.pageBg }} />
                          <i style={{ background: preset.accent }} />
                          <i style={{ background: preset.lastMove }} />
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="section-block">
                <h3>Editor Livre de Todas as Cores (salvo localmente)</h3>
                <div className="color-picker-grid">
                  {COLOR_FIELDS.map(({ key, label }) => (
                    <label key={key} className="color-picker-item">
                      <span>{label}</span>
                      <div className="color-input-wrap">
                        <input
                          type="color"
                          value={String(theme[key])}
                          onChange={(e) => updateColor(key, e.target.value)}
                        />
                        <code className="mono">{String(theme[key])}</code>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'pieces' && (
            <>
              <div className="section-block">
                <h3>5 Skins de Peças (SVG nítido em qualquer tela)</h3>
                <div className="skin-grid">
                  {PIECE_SKINS.map((skin) => (
                    <button
                      key={skin.id}
                      type="button"
                      className={`skin-card ${theme.pieceStyle === skin.id ? 'active' : ''}`}
                      onClick={() =>
                        onChangeTheme({ ...theme, pieceStyle: skin.id as PieceStyle })
                      }
                    >
                      <div className="skin-preview-row">
                        <span className="skin-tile light-tile">
                          <ChessPieceSvg type="n" color="w" style={skin.id} className="skin-svg" />
                        </span>
                        <span className="skin-tile dark-tile">
                          <ChessPieceSvg type="k" color="b" style={skin.id} className="skin-svg" />
                        </span>
                      </div>
                      <strong>{skin.name}</strong>
                      <small className="muted-text">{skin.tag}</small>
                    </button>
                  ))}
                </div>

                {/* Live 6-piece gallery preview */}
                <div className="piece-showcase">
                  {PREVIEW_PIECES.map((sym, idx) => (
                    <div
                      key={sym}
                      className="showcase-cell"
                      style={{
                        background: idx % 2 === 0 ? theme.boardLight : theme.boardDark,
                      }}
                    >
                      <ChessPieceSvg
                        type={sym}
                        color={idx % 2 === 0 ? 'w' : 'b'}
                        style={theme.pieceStyle}
                        className="piece-svg"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="section-block stack-sm">
                <h3>Preferências do Tabuleiro</h3>
                <div className="two-col">
                  <label className="checkbox-card">
                    <input
                      type="checkbox"
                      checked={theme.showCoords}
                      onChange={(e) =>
                        onChangeTheme({ ...theme, showCoords: e.target.checked })
                      }
                    />
                    <span>Mostrar coordenadas (a–h / 1–8)</span>
                  </label>
                  <label className="checkbox-card">
                    <input
                      type="checkbox"
                      checked={theme.showLegalGuides}
                      onChange={(e) =>
                        onChangeTheme({ ...theme, showLegalGuides: e.target.checked })
                      }
                    />
                    <span>Mostrar guias de casas legais</span>
                  </label>
                </div>

                <div className="two-col">
                  <div className="stack-xs">
                    <span className="field-label">Borda do tabuleiro</span>
                    <div className="row-wrap gap-xs">
                      {(
                        [
                          ['sharp', 'Reto'],
                          ['rounded', 'Suave'],
                          ['pill', 'Redondo'],
                        ] as Array<[BoardRadius, string]>
                      ).map(([val, label]) => (
                        <button
                          key={val}
                          type="button"
                          className={`chip-btn chip-xs ${theme.boardRadius === val ? 'active' : ''}`}
                          onClick={() => onChangeTheme({ ...theme, boardRadius: val })}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="stack-xs">
                    <span className="field-label">Velocidade da animação</span>
                    <div className="row-wrap gap-xs">
                      {(
                        [
                          ['instant', '0ms'],
                          ['fast', 'Rápida'],
                          ['smooth', 'Suave'],
                        ] as Array<[AnimSpeed, string]>
                      ).map(([val, label]) => (
                        <button
                          key={val}
                          type="button"
                          className={`chip-btn chip-xs ${theme.animSpeed === val ? 'active' : ''}`}
                          onClick={() => onChangeTheme({ ...theme, animSpeed: val })}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'audio' && (
            <div className="stack-md">
              <div className="section-block">
                <h3>Pacotes de Som (Web Audio 0ms, sem downloads pesados)</h3>
                <div className="mode-grid">
                  {SOUND_PACKS.map((pack) => (
                    <button
                      key={pack.id}
                      type="button"
                      className={`mode-card ${sound.pack === pack.id ? 'active' : ''}`}
                      onClick={() => {
                        updateSound({ pack: pack.id, muteSfx: pack.id === 'silent' });
                        if (pack.id !== 'silent') {
                          window.setTimeout(() => playChessSfx('move'), 20);
                        }
                      }}
                    >
                      <strong>{pack.name}</strong>
                      <span>{pack.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="section-block stack-sm">
                <label className="field">
                  <span>Volume geral: {Math.round(sound.volume * 100)}%</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(sound.volume * 100)}
                    onChange={(e) => updateSound({ volume: Number(e.target.value) / 100 })}
                  />
                </label>

                <div className="row-wrap gap-xs">
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={() => playChessSfx('move')}
                  >
                    ▶ Testar Lance
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={() => playChessSfx('capture')}
                  >
                    ▶ Testar Captura
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={() => playChessSfx('check')}
                  >
                    ▶ Testar Xeque
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={() => playChessSfx('start')}
                  >
                    ▶ Testar Início
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="modal-footer">
            <button type="button" className="btn btn-ghost btn-sm" onClick={exportTheme}>
              📋 Copiar Tema JSON
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onChangeTheme(PRESET_THEMES[0])}
            >
              Restaurar Padrão
            </button>
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Pronto
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
