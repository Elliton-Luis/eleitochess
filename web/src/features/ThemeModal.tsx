import React, { useMemo, useState } from 'react';
import type { Color, PieceSymbol } from '@eleitochess/shared';
import { ChessPieceSvg } from '../board/pieces.tsx';
import { BiIcon } from '../components/BiIcon.tsx';
import {
  AI_IDEA_CHIPS,
  buildAiThemePrompt,
  deleteCustomTheme,
  exportThemeAsPackJson,
  loadCustomThemes,
  parseAiThemePack,
  SAMPLE_AI_PACKS,
  saveCustomTheme,
} from '../lib/aiThemes.ts';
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
  const [tab, setTab] = useState<'themes' | 'pieces' | 'ai' | 'audio'>('themes');
  const [showMoreThemes, setShowMoreThemes] = useState(false);
  const [showColorEditor, setShowColorEditor] = useState(false);
  const [customThemes, setCustomThemes] = useState<EleitoTheme[]>(() => loadCustomThemes());
  const [aiIdea, setAiIdea] = useState('');
  const [showPromptPreview, setShowPromptPreview] = useState(false);
  const [aiJsonInput, setAiJsonInput] = useState('');
  const [sound, setSound] = useState<SoundSettings>(() => loadSoundSettings());
  const [devicePrefs, setDevicePrefs] = useState<DevicePrefs>(() => loadDevicePrefs());
  const [feedback, setFeedback] = useState<string | null>(null);

  const flashFeedback = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 2600);
  };

  const aiPromptText = useMemo(() => buildAiThemePrompt(aiIdea), [aiIdea]);
  const aiParseResult = useMemo(
    () => (aiJsonInput.trim() ? parseAiThemePack(aiJsonInput) : null),
    [aiJsonInput]
  );

  const copyAiPrompt = async () => {
    try {
      await navigator.clipboard.writeText(aiPromptText);
      flashFeedback('🤖 Prompt copiado! Cole no ChatGPT, Gemini ou Claude e traga o JSON de volta.');
    } catch {
      setShowPromptPreview(true);
      flashFeedback('Selecione e copie o texto do prompt abaixo.');
    }
  };

  const handleImportAiTheme = (saveToLibrary: boolean) => {
    const res = parseAiThemePack(aiJsonInput);
    if (!res.ok) {
      flashFeedback(`⚠️ ${res.error}`);
      return;
    }
    if (saveToLibrary) {
      const updated = saveCustomTheme(res.theme);
      setCustomThemes(updated);
      onChangeTheme(res.theme);
      setAiJsonInput('');
      flashFeedback(`✨ Tema "${res.theme.name}" salvo no navegador e aplicado!`);
    } else {
      onChangeTheme(res.theme);
      flashFeedback(`👁️ Prévia de "${res.theme.name}" aplicada! Clique em Salvar para guardar.`);
    }
  };

  const handleDeleteCustomTheme = (id: string, name: string) => {
    const updated = deleteCustomTheme(id);
    setCustomThemes(updated);
    if (theme.id === id) {
      onChangeTheme(PRESET_THEMES[0]);
    }
    flashFeedback(`🗑️ Tema "${name}" removido.`);
  };

  const handleCopyCustomJson = async (item: EleitoTheme) => {
    try {
      await navigator.clipboard.writeText(exportThemeAsPackJson(item));
      flashFeedback(`📤 JSON de "${item.name}" copiado! Envie pra qualquer amigo importar.`);
    } catch {
      flashFeedback('Não foi possível copiar o JSON.');
    }
  };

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
      await navigator.clipboard.writeText(exportThemeAsPackJson(theme));
      flashFeedback('📋 Pacote JSON do tema atual copiado!');
    } catch {
      flashFeedback('Não foi possível copiar o tema.');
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
          <h2>
            <BiIcon name="palette" fill /> Visual, Peças &amp; Sons
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            <BiIcon name="x-lg" />
          </button>
        </div>

        <div className="modal-tabs">
          <button
            type="button"
            className={tab === 'themes' ? 'active' : ''}
            onClick={() => setTab('themes')}
          >
            <BiIcon name="palette" fill={tab === 'themes'} /> Temas
          </button>
          <button
            type="button"
            className={tab === 'ai' ? 'active' : ''}
            onClick={() => setTab('ai')}
          >
            <BiIcon name="stars" /> Personalizar (IA)
          </button>
          <button
            type="button"
            className={tab === 'pieces' ? 'active' : ''}
            onClick={() => setTab('pieces')}
          >
            <BiIcon name="grid-3x3-gap" fill={tab === 'pieces'} /> Peças &amp; Tabuleiro
          </button>
          <button
            type="button"
            className={tab === 'audio' ? 'active' : ''}
            onClick={() => setTab('audio')}
          >
            <BiIcon name="volume-up" fill={tab === 'audio'} /> Sons &amp; Celular
          </button>
        </div>

        <div className="modal-body stack-md">
          {feedback && <div className="info-banner">{feedback}</div>}

          {(tab === 'themes' || tab === 'pieces' || tab === 'ai') && renderLiveExampleBoard()}

          {tab === 'themes' && (
            <>
              <button
                type="button"
                className="ai-theme-cta-banner"
                onClick={() => setTab('ai')}
              >
                <div className="stack-xs" style={{ textAlign: 'left' }}>
                  <strong>
                    <BiIcon name="stars" /> Criar / Importar Tema com IA (ChatGPT, Gemini, Claude)
                  </strong>
                  <small className="muted-text">
                    Copie nosso prompt pronto, peça o estilo que imaginar à sua IA e importe o pacote salvo no navegador!
                  </small>
                </div>
                <span className="btn btn-primary btn-xs">
                  Personalizar <BiIcon name="chevron-right" />
                </span>
              </button>

              {customThemes.length > 0 && (
                <div className="section-block stack-sm">
                  <h3>✨ Meus Temas Salvos ({customThemes.length})</h3>
                  <div className="theme-preset-grid">
                    {customThemes.map((item) => (
                      <div
                        key={item.id}
                        className={`theme-preset-card custom-theme-card ${
                          theme.id === item.id ? 'active' : ''
                        }`}
                      >
                        <button
                          type="button"
                          className="custom-theme-main-btn"
                          onClick={() => onChangeTheme({ ...item })}
                        >
                          <div className="mini-board-swatch">
                            <span style={{ background: item.boardLight }} />
                            <span style={{ background: item.boardDark }} />
                            <span style={{ background: item.boardDark }} />
                            <span style={{ background: item.boardLight }} />
                          </div>
                          <div className="theme-preset-info">
                            <strong>{item.name}</strong>
                            <small className="muted-text" style={{ fontSize: '0.68rem' }}>
                              {item.badge || '✨ Tema IA'}
                            </small>
                          </div>
                        </button>
                        <div className="custom-theme-actions">
                          <button
                            type="button"
                            className="icon-mini-btn"
                            title="Copiar JSON para compartilhar"
                            onClick={() => void handleCopyCustomJson(item)}
                          >
                            📤
                          </button>
                          <button
                            type="button"
                            className="icon-mini-btn danger"
                            title="Excluir tema salvo"
                            onClick={() => handleDeleteCustomTheme(item.id, item.name)}
                          >
                            🗑️
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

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
                  <div className="stack-sm">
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
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      onClick={() => {
                        const saved: EleitoTheme = {
                          ...theme,
                          id: `custom-${Date.now().toString(36)}`,
                          name: theme.name === 'Personalizado' ? `Meu Tema #${customThemes.length + 1}` : theme.name,
                          category: 'custom',
                          badge: '🖌️ Custom',
                        };
                        setCustomThemes(saveCustomTheme(saved));
                        onChangeTheme(saved);
                        flashFeedback(`💾 "${saved.name}" salvo nos Meus Temas!`);
                      }}
                    >
                      💾 Salvar essas cores nos Meus Temas
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'ai' && (
            <div className="stack-md">
              {/* Step 1: Teach any AI to build an EleitoChess theme pack */}
              <div className="section-block ai-step-card stack-sm">
                <div className="row-wrap align-center" style={{ justifyContent: 'space-between' }}>
                  <h3>1️⃣ Gere um pacote usando qualquer IA</h3>
                  <span className="badge-subtle">ChatGPT · Gemini · Claude</span>
                </div>
                <small className="muted-text">
                  Descreva o visual que você quer (opcional) e copie o prompt pronto. Ele ensina a IA a devolver o JSON exato com cores, contraste, peças e textura do EleitoChess!
                </small>

                <input
                  type="text"
                  className="text-input"
                  placeholder="Ex: Cyberpunk neon roxo, Castelo medieval de gelo, Samurai dourado..."
                  value={aiIdea}
                  maxLength={90}
                  onChange={(e) => setAiIdea(e.target.value)}
                />

                <div className="row-wrap gap-xs">
                  {AI_IDEA_CHIPS.map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      className={`chip-btn chip-xs ${aiIdea === chip.idea ? 'active' : ''}`}
                      onClick={() => setAiIdea(chip.idea)}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>

                <div className="row-wrap gap-xs">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm flex-1"
                    onClick={() => void copyAiPrompt()}
                  >
                    📋 Copiar Prompt Mestre pra IA
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setShowPromptPreview((v) => !v)}
                  >
                    {showPromptPreview ? '🙈 Esconder Prompt' : '👁️ Ver Prompt'}
                  </button>
                </div>

                {showPromptPreview && (
                  <pre className="ai-prompt-preview mono">{aiPromptText}</pre>
                )}
              </div>

              {/* Step 2: Paste & Import safely into localStorage */}
              <div className="section-block ai-step-card stack-sm">
                <div className="row-wrap align-center" style={{ justifyContent: 'space-between' }}>
                  <h3>2️⃣ Cole o pacote JSON e importe</h3>
                  <div className="row-wrap gap-xs">
                    {SAMPLE_AI_PACKS.map((sample) => (
                      <button
                        key={sample.label}
                        type="button"
                        className="chip-btn chip-xs"
                        onClick={() => setAiJsonInput(sample.json)}
                        title="Carrega um pacote de exemplo pronto para testar"
                      >
                        🎲 {sample.label}
                      </button>
                    ))}
                  </div>
                </div>

                <small className="muted-text">
                  Pode colar a resposta inteira da IA — nós extraímos o JSON automaticamente, validamos cada cor contra erros/XSS e garantimos contraste legível!
                </small>

                <textarea
                  className="ai-json-textarea mono"
                  rows={5}
                  placeholder='Cole aqui a resposta da IA (ex: { "format": "eleitochess-theme-v1", "name": "...", ... })'
                  value={aiJsonInput}
                  onChange={(e) => setAiJsonInput(e.target.value)}
                />

                {aiParseResult && !aiParseResult.ok && (
                  <div className="error-banner">{aiParseResult.error}</div>
                )}

                {aiParseResult && aiParseResult.ok && (
                  <div className="ai-import-preview stack-xs">
                    <div className="row-wrap gap-sm align-center">
                      <div className="mini-board-swatch" style={{ width: 42, height: 42 }}>
                        <span style={{ background: aiParseResult.theme.boardLight }} />
                        <span style={{ background: aiParseResult.theme.boardDark }} />
                        <span style={{ background: aiParseResult.theme.boardDark }} />
                        <span style={{ background: aiParseResult.theme.boardLight }} />
                      </div>
                      <div className="stack-xs" style={{ flex: 1 }}>
                        <div className="row-wrap gap-xs align-center">
                          <strong>{aiParseResult.theme.name}</strong>
                          <span className="badge-subtle">{aiParseResult.theme.badge}</span>
                        </div>
                        <small className="muted-text">
                          Peças: <strong>{PIECE_SKINS.find((s) => s.id === aiParseResult.theme.pieceStyle)?.name}</strong> ·
                          Textura: <strong>{TEXTURES.find((t) => t.id === aiParseResult.theme.boardTexture)?.label}</strong>
                        </small>
                        <div className="swatch-dots">
                          <i style={{ background: aiParseResult.theme.pageBg }} title="Fundo" />
                          <i style={{ background: aiParseResult.theme.cardBg }} title="Card" />
                          <i style={{ background: aiParseResult.theme.accent }} title="Destaque" />
                          <i style={{ background: aiParseResult.theme.boardLight }} title="Casa clara" />
                          <i style={{ background: aiParseResult.theme.boardDark }} title="Casa escura" />
                          <i style={{ background: aiParseResult.theme.lastMove }} title="Último lance" />
                        </div>
                      </div>
                    </div>

                    {aiParseResult.warnings.map((w, idx) => (
                      <small key={idx} className="muted-text" style={{ color: '#fbbf24' }}>
                        ⚠️ {w}
                      </small>
                    ))}

                    <div className="row-wrap gap-xs">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm flex-1"
                        onClick={() => handleImportAiTheme(true)}
                      >
                        💾 Salvar no Navegador & Aplicar
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleImportAiTheme(false)}
                      >
                        👁️ Só Testar
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setAiJsonInput('')}
                      >
                        Limpar
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Saved custom themes library */}
              {customThemes.length > 0 && (
                <div className="section-block stack-sm">
                  <h3>📦 Biblioteca Salva no Navegador ({customThemes.length}/24)</h3>
                  <div className="theme-preset-grid">
                    {customThemes.map((item) => (
                      <div
                        key={item.id}
                        className={`theme-preset-card custom-theme-card ${
                          theme.id === item.id ? 'active' : ''
                        }`}
                      >
                        <button
                          type="button"
                          className="custom-theme-main-btn"
                          onClick={() => onChangeTheme({ ...item })}
                        >
                          <div className="mini-board-swatch">
                            <span style={{ background: item.boardLight }} />
                            <span style={{ background: item.boardDark }} />
                            <span style={{ background: item.boardDark }} />
                            <span style={{ background: item.boardLight }} />
                          </div>
                          <div className="theme-preset-info">
                            <strong>{item.name}</strong>
                            <small className="muted-text" style={{ fontSize: '0.68rem' }}>
                              {item.badge || '✨ Tema IA'}
                            </small>
                          </div>
                        </button>
                        <div className="custom-theme-actions">
                          <button
                            type="button"
                            className="icon-mini-btn"
                            title="Copiar JSON para compartilhar"
                            onClick={() => void handleCopyCustomJson(item)}
                          >
                            📤
                          </button>
                          <button
                            type="button"
                            className="icon-mini-btn danger"
                            title="Excluir tema salvo"
                            onClick={() => handleDeleteCustomTheme(item.id, item.name)}
                          >
                            🗑️
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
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
                <h3>
                  <BiIcon name="phone" fill /> Controles, Vibração &amp; Tela (Celular)
                </h3>
                <label className="checkbox-card">
                  <input
                    type="checkbox"
                    checked={devicePrefs.boardScrollLock}
                    onChange={(e) => updateDevicePref({ boardScrollLock: e.target.checked })}
                  />
                  <div>
                    <strong>
                      <BiIcon name="lock" fill={devicePrefs.boardScrollLock} /> Travar rolagem da
                      tela durante a partida (Celular)
                    </strong>
                    <div className="muted-text text-sm">
                      Impede a tela de mexer ou puxar quando você arrasta ou toca nas peças — adeus missclicks!
                    </div>
                  </div>
                </label>

                <label className="checkbox-card">
                  <input
                    type="checkbox"
                    checked={devicePrefs.confirmMove}
                    onChange={(e) => updateDevicePref({ confirmMove: e.target.checked })}
                  />
                  <div>
                    <strong>
                      <BiIcon name="shield-check" fill={devicePrefs.confirmMove} /> Modo
                      Anti-Missclick (Confirmar lance)
                    </strong>
                    <div className="muted-text text-sm">
                      Desativado por padrão. Pede um toque rápido antes de enviar o lance.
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
                    <strong>
                      <BiIcon name="phone-vibrate" fill={devicePrefs.haptics} /> Vibração leve (Haptics)
                    </strong>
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
                    <strong>
                      <BiIcon name="lightbulb" fill={devicePrefs.wakeLock} /> Impedir tela de apagar
                      (Wake Lock)
                    </strong>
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
              <BiIcon name="clipboard-check" /> Copiar Tema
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
