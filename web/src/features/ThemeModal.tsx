import React from 'react';
import { PRESET_THEMES, type EleitoTheme, type PieceStyle } from '../lib/themes.ts';

interface ThemeModalProps {
  theme: EleitoTheme;
  onChangeTheme: (next: EleitoTheme) => void;
  onClose: () => void;
}

const COLOR_FIELDS: Array<{ key: keyof EleitoTheme; label: string }> = [
  { key: 'pageBg', label: 'Fundo da página' },
  { key: 'cardBg', label: 'Fundo dos cards' },
  { key: 'accent', label: 'Cor de destaque' },
  { key: 'text', label: 'Cor do texto' },
  { key: 'boardLight', label: 'Casa clara' },
  { key: 'boardDark', label: 'Casa escura' },
  { key: 'lastMove', label: 'Último lance' },
  { key: 'premove', label: 'Cor de pre-move' },
];

export const ThemeModal: React.FC<ThemeModalProps> = ({ theme, onChangeTheme, onClose }) => {
  const updateColor = (key: keyof EleitoTheme, value: string) => {
    onChangeTheme({
      ...theme,
      id: 'custom',
      name: 'Personalizado',
      [key]: value,
    });
  };

  const updatePieceStyle = (pieceStyle: PieceStyle) => {
    onChangeTheme({ ...theme, pieceStyle });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>🎨 Temas e Personalização</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            ✕
          </button>
        </div>

        <div className="modal-body stack-md">
          <div className="section-block">
            <h3>Temas Prontos</h3>
            <div className="theme-preset-grid">
              {PRESET_THEMES.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`theme-preset-card ${theme.id === preset.id ? 'active' : ''}`}
                  onClick={() => onChangeTheme(preset)}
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
            <h3>Estilo das Peças SVG</h3>
            <div className="row-wrap gap-sm">
              <button
                type="button"
                className={`chip-btn ${theme.pieceStyle === 'classic' ? 'active' : ''}`}
                onClick={() => updatePieceStyle('classic')}
              >
                ♛ Clássico (Staunton)
              </button>
              <button
                type="button"
                className={`chip-btn ${theme.pieceStyle === 'minimal' ? 'active' : ''}`}
                onClick={() => updatePieceStyle('minimal')}
              >
                ◆ Minimalista
              </button>
            </div>
          </div>

          <div className="section-block">
            <h3>Editor Livre de Cores (salvo no seu navegador)</h3>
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

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-ghost"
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
