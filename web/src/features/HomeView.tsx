import React, { useState } from 'react';
import {
  GAME_MODES,
  TIME_PRESETS,
  type GameModeId,
  type TimeControlConfig,
} from '@eleitochess/shared';
import { getApiBaseUrl } from '../lib/config.ts';

interface HomeViewProps {
  playerName: string;
  onSaveName: (name: string) => void;
  onEnterRoom: (roomId: string) => void;
  onOpenThemes: () => void;
  onOpenStats: () => void;
}

const HOME_TIME_OPTIONS: Array<{ label: string; tc: TimeControlConfig }> = [
  { label: '1 + 0', tc: TIME_PRESETS.find((p) => p.id === '1+0')!.config },
  { label: '5 + 2', tc: TIME_PRESETS.find((p) => p.id === '5+2')!.config },
  { label: '10 + 5', tc: TIME_PRESETS.find((p) => p.id === '10+5')!.config },
  { label: '30s + 30s', tc: { initialMs: 30_000, incrementMs: 30_000, unlimited: false } },
  { label: 'Sem relógio', tc: { initialMs: 0, incrementMs: 0, unlimited: true } },
];

export const HomeView: React.FC<HomeViewProps> = ({
  playerName,
  onSaveName,
  onEnterRoom,
  onOpenThemes,
  onOpenStats,
}) => {
  const [name, setName] = useState(playerName);
  const [roomName, setRoomName] = useState('');
  const [selectedTimeIdx, setSelectedTimeIdx] = useState(1); // 5+2 default
  const [selectedMode, setSelectedMode] = useState<GameModeId>('classic');
  const [joinInput, setJoinInput] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ensureName = () => {
    const clean = name.trim() || 'Jogador';
    onSaveName(clean);
    return clean;
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    ensureName();
    setCreating(true);
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomName: roomName.trim() || 'Mesa dos Amigos',
          timeControl: HOME_TIME_OPTIONS[selectedTimeIdx].tc,
          modeId: selectedMode,
        }),
      });
      if (!res.ok) {
        throw new Error('Servidor indisponível no momento.');
      }
      const data = (await res.json()) as { roomId: string };
      onEnterRoom(data.roomId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar mesa.');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = joinInput.trim();
    if (!raw) return;
    ensureName();
    const match = raw.match(/\/m\/([a-zA-Z0-9_-]+)/);
    const id = (match ? match[1] : raw).toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (id) {
      onEnterRoom(id);
    }
  };

  return (
    <div className="home-shell">
      <header className="topbar">
        <div className="brand-mark">
          <span className="brand-icon">♞</span>
          <div>
            <strong>EleitoChess</strong>
            <small>Xadrez minimalista entre amigos</small>
          </div>
        </div>
        <div className="topbar-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenThemes}>
            🎨 Temas
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenStats}>
            🏆 Placar H2H
          </button>
        </div>
      </header>

      <main className="home-grid">
        <section className="hero-card panel-card stack-md">
          <div>
            <span className="pill-tag">100% grátis · sem login · anti-erros</span>
            <h1 className="hero-title">Crie uma mesa e desafie os amigos.</h1>
            <p className="muted-text">
              Todo mundo entra na arquibancada (visão lateral 90°). A partida só começa quando os
              dois sentam e clicam em <strong>Pronto</strong>.
            </p>
          </div>

          <form onSubmit={handleCreateRoom} className="stack-md">
            <div className="two-col">
              <label className="field">
                <span>Seu apelido</span>
                <input
                  type="text"
                  className="text-input"
                  maxLength={24}
                  placeholder="Ex: Elliton"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </label>

              <label className="field">
                <span>Nome da mesa (opcional)</span>
                <input
                  type="text"
                  className="text-input"
                  maxLength={40}
                  placeholder="Ex: Clássico de Sexta"
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                />
              </label>
            </div>

            <div className="stack-xs">
              <span className="field-label">⏱️ Tempo inicial</span>
              <div className="row-wrap gap-xs">
                {HOME_TIME_OPTIONS.map((opt, idx) => (
                  <button
                    key={opt.label}
                    type="button"
                    className={`chip-btn ${selectedTimeIdx === idx ? 'active' : ''}`}
                    onClick={() => setSelectedTimeIdx(idx)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="stack-xs">
              <span className="field-label">♟️ Modo de jogo</span>
              <div className="row-wrap gap-xs">
                {GAME_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`chip-btn ${selectedMode === m.id ? 'active' : ''}`}
                    onClick={() => setSelectedMode(m.id)}
                  >
                    {m.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            {error && <p className="error-text">{error}</p>}

            <button type="submit" className="btn btn-primary btn-lg" disabled={creating}>
              {creating ? 'Criando mesa...' : '♟️ Criar Mesa e Gerar Link'}
            </button>
          </form>
        </section>

        <aside className="stack-md">
          <form onSubmit={handleJoinRoom} className="panel-card stack-sm">
            <h3>🔗 Entrar em uma mesa</h3>
            <p className="muted-text text-sm">
              Cole o código da mesa ou o link completo enviado pelo seu amigo.
            </p>
            <input
              type="text"
              className="text-input"
              placeholder="Ex: ab3x9k ou https://.../m/ab3x9k"
              value={joinInput}
              onChange={(e) => setJoinInput(e.target.value)}
            />
            <button type="submit" className="btn btn-secondary">
              Entrar na Arquibancada
            </button>
          </form>

          <div className="panel-card stack-xs">
            <h3>✨ Recursos inclusos</h3>
            <ul className="feature-list">
              <li>🎯 Guias legais, 3 cores de marcação e setas em L numeradas com Lock</li>
              <li>⚡ Até 10 pre-moves encadeados com tabuleiro fantasma</li>
              <li>👀 Visão lateral 90° para espectadores + torcida e bolão de moedas</li>
              <li>🎭 Memes sonoros estilo Clash Royale com botão de mutar</li>
              <li>🎨 6 temas prontos + editor de cores livre salvo no navegador</li>
              <li>🏆 Placar local Head-to-Head com backup JSON</li>
            </ul>
          </div>
        </aside>
      </main>
    </div>
  );
};
