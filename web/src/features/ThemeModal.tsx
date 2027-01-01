import React, { useState } from 'react';
import type { Color, PieceSymbol } from '@eleitochess/shared';
import { ChessPieceSvg } from '../board/pieces.tsx';
import {
  loadDevicePrefs,
  saveDevicePrefs,
  triggerHaptic,
  type DevicePrefs,
} from '../lib/deviceUX.ts';
import {
  loadSoundSettings,
  playChessSfx,
  preloadActiveSoundPack,
  saveSoundSettings,
  SOUND_PACKS,
  type SoundSettings,
} from '../lib/sound.ts';
import {
  PIECE_SKINS,
  PRESET_THEMES,
  type AnimSpeed,
  type BoardRadius,
  type BoardTexture,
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

const TEXTURES: Array<{ id: BoardTexture; label: string }> = [
  { id: 'matte', label: 'Fosco' },
  { id: 'glass', label: '🧊 Vidro Apple' },
  { id: 'wood', label: '🪵 Madeira' },
  { id: 'stone', label: '🪨 Pedra/Mármore' },
  { id: 'medieval', label: '🏰 Medieval' },
];

// Live 4x4 example board cells so the user immediately sees EVERY setting in action!
const SAMPLE_BOARD: Array<{
  r: number;
  c: number;
  file: string;
  rank: string;
  piece?: { type: PieceSymbol; color: Color };
  isLast?: boolean;
  isDot?: boolean;
  isCap?: boolean;
}> = [
  { r: 0, c: 0, file: 'c', rank: '6' },
  { r: 0, c: 1, file: 'd', rank: '6', piece: { type: 'k', color: 'b' } },
  { r: 0, c: 2, file: 'e', rank: '6', piece: { type: 'p', color: 'b' }, isCap: true },
  { r: 0, c: 3, file: 'f', rank: '6', piece: { type: 'n', color: 'b' } },
  { r: 1, c: 0, file: 'c', rank: '5', isDot: true },
  { r: 1, c: 1, file: 'd', rank: '5', piece: { type: 'q', color: 'w' }, isLast: true },
  { r: 1, c: 2, file: 'e', rank: '5', isDot: true },
  { r: 1, c: 3, file: 'f', rank: '5' },
  { r: 2, c: 0, file: 'c', rank: '4', piece: { type: 'b', color: 'w' } },
  { r: 2, c: 1, file: 'd', rank: '4', isLast: true },
  { r: 2, c: 2, file: 'e', rank: '4', piece: { type: 'n', color: 'w' } },
  { r: 2, c: 3, file: 'f', rank: '4' },
  { r: 3, c: 0, file: 'c', rank: '3', piece: { type: 'r', color: 'w' } },
  { r: 3, c: 1, file: 'd', rank: '3', piece: { type: 'p', color: 'w' } },
  { r: 3, c: 2, file: 'e', rank: '3' },
  { r: 3, c: 3, file: 'f', rank: '3', piece: { type: 'k', color: 'w' } },
];

export const ThemeModal: React.FC<ThemeModalProps> = ({ theme, onChangeTheme, onClose }) => {
  const [tab, setTab] = useState<'themes' | 'pieces' | 'audio'>('themes');
  const [showMoreThemes, setShowMoreThemes] = useState(false);
  const [showColorEditor, setShowColorEditor] = useState(false);
  const [sound, setSound] = useState<SoundSettings>(() => loadSoundSettings());
  const [devicePrefs, setDevicePrefs] = useState<DevicePrefs>(() => loadDevicePrefs());
  const [feedback, setFeedback] = useState<string | null>(null);

  const updateDevicePref = (patch: Partial<DevicePrefs>) => {
    const next = saveDevicePrefs({ ...devicePrefs, ...patch });
    setDevicePrefs(next);
    if (patch.haptics) triggerHaptic('move');
  };

  const featuredThemes = PRESET_THEMES.filter((t) => t.category === 'featured');
  const colorblindThemes = PRESET_THEMES.filter((t) => t.category === 'colorblind');
  const extraThemes = PRESET_THEMES.filter((t) => t.category === 'elaborate');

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
    preloadActiveSoundPack();
  };

  const exportTheme = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(theme, null, 2));
      setFeedback('Tema JSON copiado!');
      window.setTimeout(() => setFeedback(null), 2200);
    } catch {
      setFeedback('Não foi possível copiar o tema.');
    }
  };

  const renderThemeCard = (preset: EleitoTheme) => (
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
        {preset.badge ? (
          <small className="muted-text" style={{ fontSize: '0.68rem' }}>
            {preset.badge}
          </small>
        ) : (
          <div className="swatch-dots">
            <i style={{ background: preset.pageBg }} />
            <i style={{ background: preset.accent }} />
            <i style={{ background: preset.lastMove }} />
          </div>
        )}
      </div>
    </button>
  );

  const renderLiveExampleBoard = () => (
    <div className="live-preview-box">
      <div
        className="live-preview-board"
        style={{
          borderRadius:
            theme.boardRadius === 'sharp' ? 2 : theme.boardRadius === 'pill' ? 18 : 10,
        }}
      >
        {SAMPLE_BOARD.map((cell) => {
          const isLight = (cell.r + cell.c) % 2 === 0;
          return (
            <div
              key={`${cell.r}-${cell.c}`}
              className={`live-prev-sq ${isLight ? 'sq-light' : 'sq-dark'} ${
                cell.isLast ? 'sq-last-move' : ''
              }`}
            >
              {theme.showCoords && cell.c === 0 && (
                <span className="coord-label coord-tl">{cell.rank}</span>
              )}
              {theme.showCoords && cell.r === 3 && (
                <span className="coord-label coord-br">{cell.file}</span>
              )}
              {theme.showLegalGuides && cell.isDot && <span className="legal-move-dot" />}
              {theme.showLegalGuides && cell.isCap && (
                <span className="legal-capture-ring" style={{ position: 'absolute' }} />
              )}
              {cell.piece && (
                <ChessPieceSvg
                  type={cell.piece.type}
                  color={cell.piece.color}
                  style={theme.pieceStyle}
                  className="piece-svg"
                />
              )}
            </div>
          );
        })}
      </div>
      <div className="live-preview-caption stack-xs">
        <strong>Prévia ao vivo do seu tabuleiro</strong>
        <small className="muted-text">
          Tema: <strong>{theme.name}</strong> · Peças:{' '}
          <strong>{PIECE_SKINS.find((s) => s.id === theme.pieceStyle)?.name}</strong> · Textura:{' '}
          <strong>{TEXTURES.find((t) => t.id === theme.boardTexture)?.label}</strong>
        </small>
        <small className="muted-text">
          Tudo muda instantaneamente — inclusive no meio da partida!
        </small>
      </div>
    </div>
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>🎨 Visual, Peças & Sons</h2>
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
            🎨 Temas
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
            🔊 Sons & Celular
          </button>
        </div>

        <div className="modal-body stack-md">
          {feedback && <div className="info-banner">{feedback}</div>}

          {(tab === 'themes' || tab === 'pieces') && renderLiveExampleBoard()}

          {tab === 'themes' && (
            <>
              <div className="section-block stack-sm">
                <h3>Temas em Destaque (cada tema traz peças e textura próprias)</h3>
                <div className="theme-preset-grid">{featuredThemes.map(renderThemeCard)}</div>

                <button
                  type="button"
                  className="waterfall-toggle"
                  onClick={() => setShowMoreThemes((v) => !v)}
                >
                  <span>✨ Escolher mais temas (Daltônicos, Alto Contraste, Pedra, Neon...)</span>
                  <span className="waterfall-chevron">
                    {showMoreThemes ? '▲ Ocultar' : '▼ Ver +6'}
                  </span>
                </button>

                {showMoreThemes && (
                  <div className="stack-sm">
                    <span className="field-label">👁️ Acessibilidade & Daltônicos</span>
                    <div className="theme-preset-grid">
                      {colorblindThemes.map(renderThemeCard)}
                    </div>
                    <span className="field-label">✨ Mais Temas Elaborados</span>
                    <div className="theme-preset-grid">{extraThemes.map(renderThemeCard)}</div>
                  </div>
                )}
              </div>

              <div className="section-block stack-sm">
                <button
                  type="button"
                  className="waterfall-toggle"
                  onClick={() => setShowColorEditor((v) => !v)}
                >
                  <span>🖌️ Editor Avançado de Cores (100% customizável)</span>
                  <span className="waterfall-chevron">
                    {showColorEditor ? '▲ Ocultar' : '▼ Abrir'}
                  </span>
                </button>

                {showColorEditor && (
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
                )}
              </div>
            </>
          )}

          {tab === 'pieces' && (
            <>
              <div className="section-block stack-sm">
                <h3>10 Modelos de Peças (Vidro, 3D, Medieval, Madeira, Torneio, Pixel...)</h3>
                <div className="skin-grid-9">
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
              </div>

              <div className="section-block stack-sm">
                <h3>Aparência do Tabuleiro (veja na prévia acima)</h3>

                <div className="stack-xs">
                  <span className="field-label">Material / Textura das casas</span>
                  <div className="row-wrap gap-xs">
                    {TEXTURES.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className={`chip-btn chip-xs ${theme.boardTexture === t.id ? 'active' : ''}`}
                        onClick={() => onChangeTheme({ ...theme, boardTexture: t.id })}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="two-col">
                  <label className="checkbox-card">
                    <input
                      type="checkbox"
                      checked={theme.showCoords}
                      onChange={(e) =>
                        onChangeTheme({ ...theme, showCoords: e.target.checked })
                      }
                    />
                    <span>Mostrar letras e números (a–h / 1–8)</span>
                  </label>
                  <label className="checkbox-card">
                    <input
                      type="checkbox"
                      checked={theme.showLegalGuides}
                      onChange={(e) =>
                        onChangeTheme({ ...theme, showLegalGuides: e.target.checked })
                      }
                    />
                    <span>Mostrar bolinhas de casas legais</span>
                  </label>
                </div>

                <div className="two-col">
                  <div className="stack-xs">
                    <span className="field-label">Cantos do tabuleiro</span>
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
                    <span className="field-label">Animação das peças</span>
                    <div className="row-wrap gap-xs">
                      {(
                        [
                          ['instant', 'Instantânea'],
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
                <h3>Pacotes de Som Reais (Áudio gravado de madeira e impacto)</h3>
                <div className="mode-grid">
                  {SOUND_PACKS.map((pack) => (
                    <button
                      key={pack.id}
                      type="button"
                      className={`mode-card ${sound.pack === pack.id ? 'active' : ''}`}
                      onClick={() => {
                        updateSound({ pack: pack.id, muteSfx: pack.id === 'silent' });
                        if (pack.id !== 'silent') {
                          window.setTimeout(() => playChessSfx('capture'), 40);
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
                  <span>Volume: {Math.round(sound.volume * 100)}%</span>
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
                    ▶ Lance
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={() => playChessSfx('capture')}
                  >
                    ▶ Captura
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={() => playChessSfx('check')}
                  >
                    ▶ Xeque
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={() => playChessSfx('checkmate')}
                  >
                    ▶ Xeque-Mate
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={() => playChessSfx('lowTime')}
                  >
                    ▶ Alerta 10s
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={() => playChessSfx('victory')}
                  >
                    ▶ Vitória
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={() => playChessSfx('defeat')}
                  >
                    ▶ Derrota
                  </button>
                </div>
              </div>

              <div className="section-block stack-sm">
                <h3>📱 Controles, Vibração & Tela (Celular)</h3>
                <label className="checkbox-card">
                  <input
                    type="checkbox"
                    checked={devicePrefs.confirmMove}
                    onChange={(e) => updateDevicePref({ confirmMove: e.target.checked })}
                  />
                  <div>
                    <strong>🛡️ Modo Anti-Missclick (Confirmar lance)</strong>
                    <div className="muted-text text-sm">
                      Desativado por padrão. Pede um toque rápido em ✓ antes de enviar o lance.
                    </div>
                  </div>
                </label>

                <label className="checkbox-card">
                  <input
                    type="checkbox"
                    checked={devicePrefs.haptics}
                    onChange={(e) => updateDevicePref({ haptics: e.target.checked })}
                  />
                  <div>
                    <strong>📳 Vibração leve (Haptics)</strong>
                    <div className="muted-text text-sm">
                      Vibração suave no celular em capturas, xeques e nos últimos 10 segundos.
                    </div>
                  </div>
                </label>

                <label className="checkbox-card">
                  <input
                    type="checkbox"
                    checked={devicePrefs.wakeLock}
                    onChange={(e) => updateDevicePref({ wakeLock: e.target.checked })}
                  />
                  <div>
                    <strong>🔒 Impedir tela de apagar (Wake Lock)</strong>
                    <div className="muted-text text-sm">
                      Mantém a tela do celular acesa durante partidas ativas e no modo 2 no celular.
                    </div>
                  </div>
                </label>
              </div>
            </div>
          )}

          <div className="modal-footer">
            <button type="button" className="btn btn-ghost btn-sm" onClick={exportTheme}>
              📋 Copiar Tema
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
