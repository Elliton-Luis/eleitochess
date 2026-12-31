import React, { useState } from 'react';
import type { EmoteEvent } from '@eleitochess/shared';
import { isEmotesMuted, setEmotesMuted } from '../lib/sound.ts';

interface EmoteBarProps {
  onSendEmote: (emoji: string, text?: string, soundKind?: EmoteEvent['soundKind']) => void;
}

const MEME_PRESETS: Array<{
  emoji: string;
  text: string;
  soundKind: EmoteEvent['soundKind'];
}> = [
  { emoji: '🤣', text: 'Capivarada!', soundKind: 'laugh' },
  { emoji: '🧠', text: 'Gênio!', soundKind: 'crown' },
  { emoji: '⚰️', text: 'Missa de 7º dia', soundKind: 'cry' },
  { emoji: '😭', text: 'Chora não', soundKind: 'cry' },
  { emoji: '🧘', text: 'Calma calabreso', soundKind: 'pop' },
  { emoji: '🔥', text: 'Amassou!', soundKind: 'fire' },
  { emoji: '😱', text: 'Que lance?!', soundKind: 'shock' },
  { emoji: '🤝', text: 'GG!', soundKind: 'pop' },
];

export const EmoteBar: React.FC<EmoteBarProps> = ({ onSendEmote }) => {
  const [muted, setMuted] = useState(() => isEmotesMuted());
  const [customEmoji, setCustomEmoji] = useState('👑');
  const [customText, setCustomText] = useState('');

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setEmotesMuted(next);
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const em = customEmoji.trim() || '😎';
    onSendEmote(em, customText.trim() || undefined, 'pop');
    setCustomText('');
  };

  return (
    <div className="panel-card stack-sm">
      <div className="panel-header">
        <h3>🎭 Memes & Reações</h3>
        <button
          type="button"
          className={`btn btn-xs ${muted ? 'btn-danger-ghost' : 'btn-ghost'}`}
          onClick={toggleMute}
        >
          {muted ? '🔇 Emotes mutados' : '🔊 Mutar emotes'}
        </button>
      </div>

      <div className="emote-grid">
        {MEME_PRESETS.map((preset) => (
          <button
            key={preset.text}
            type="button"
            className="emote-btn"
            onClick={() => onSendEmote(preset.emoji, preset.text, preset.soundKind)}
          >
            <span className="emote-emoji">{preset.emoji}</span>
            <span className="emote-label">{preset.text}</span>
          </button>
        ))}
      </div>

      <form onSubmit={handleCustomSubmit} className="custom-emote-row">
        <input
          type="text"
          className="text-input emoji-input"
          maxLength={6}
          value={customEmoji}
          onChange={(e) => setCustomEmoji(e.target.value)}
          aria-label="Emoji customizado"
        />
        <input
          type="text"
          className="text-input flex-1"
          maxLength={40}
          placeholder="Frase curta..."
          value={customText}
          onChange={(e) => setCustomText(e.target.value)}
        />
        <button type="submit" className="btn btn-secondary btn-sm">
          Enviar
        </button>
      </form>
    </div>
  );
};
