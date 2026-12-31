import React, { useState } from 'react';
import {
  formatRoomCodeDisplay,
  GAME_MODES,
  isValidRoomCode,
  normalizeRoomCode,
  TIME_PRESETS,
  type GameModeId,
  type TimeControlConfig,
} from '@eleitochess/shared';
import { EleitoLogo } from '../components/Logo.tsx';
import { getApiBaseUrl } from '../lib/config.ts';
import { loadMatchHistory } from '../lib/matchHistory.ts';

interface HomeViewProps {
  playerName: string;
  onSaveName: (name: string) => void;
  onEnterRoom: (roomId: string, initialPassword?: string) => void;
  onOpenThemes: () => void;
  onOpenStats: () => void;
  onOpenHistory: (matchId?: string) => void;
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
  onOpenHistory,
}) => {
  const [name, setName] = useState(playerName);
  const [roomName, setRoomName] = useState('');
  const [roomPassword, setRoomPassword] = useState('');
  const [selectedTimeIdx, setSelectedTimeIdx] = useState(1);
  const [selectedMode, setSelectedMode] = useState<GameModeId>('classic');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [joinInput, setJoinInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recentMatches = loadMatchHistory().slice(0, 3);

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
      const cleanPass = roomPassword.trim();
      const res = await fetch(`${getApiBaseUrl()}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomName: roomName.trim() || 'Mesa dos Amigos',
          password: cleanPass || undefined,
          timeControl: HOME_TIME_OPTIONS[selectedTimeIdx].tc,
          modeId: selectedMode,
        }),
      });
      if (!res.ok) {
        throw new Error('Servidor indisponível no momento.');
      }
      const data = (await res.json()) as { roomId: string };
      onEnterRoom(data.roomId, cleanPass || undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar mesa.');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    const code = normalizeRoomCode(joinInput);
    if (!isValidRoomCode(code)) {
      setJoinError('Digite um código de 5 caracteres (ex: K7M9P) ou cole o link.');
      return;
    }
    ensureName();
    onEnterRoom(code);
  };

  const activeModeLabel = GAME_MODES.find((m) => m.id === selectedMode)?.shortLabel ?? 'Clássico';
  const activeTimeLabel = HOME_TIME_OPTIONS[selectedTimeIdx].label;

  return (
    <div className="home-shell">
      <header className="topbar topbar-compact">
        <EleitoLogo size={34} />
        <div className="topbar-actions">
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={() => onOpenHistory()}
            title="Histórico de partidas"
          >
            📜 <span className="hide-xs">Histórico</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={onOpenThemes}
            title="Temas, Skins & Sons"
          >
            🎨 <span className="hide-xs">Visual</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={onOpenStats}
            title="Placar Head-to-Head"
          >
            🏆 <span className="hide-xs">Placar</span>
          </button>
        </div>
      </header>

      {/* Clean Centered Waterfall Flow */}
      <main className="home-waterfall">
        <div className="home-intro text-center">
          <h1 className="hero-title-clean">Xadrez entre amigos, sem enrolação.</h1>
          <p className="muted-text text-sm" style={{ margin: 0 }}>
            Crie uma mesa com código de 5 caracteres ou entre na arquibancada de um amigo.
          </p>
        </div>

        {/* Layer 1: Primary Card (Name + Create + Quick Join) */}
        <section className="panel-card stack-md home-main-card">
          <form onSubmit={handleCreateRoom} className="stack-sm">
            <label className="field">
              <span>Seu apelido</span>
              <input
                type="text"
                className="text-input text-input-lg"
                maxLength={24}
                placeholder="Como seus amigos te chamam?"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>

            {/* Layer 2 (Waterfall disclosure): Advanced Room Options collapsed by default */}
            <button
              type="button"
              className="waterfall-toggle"
              onClick={() => setShowAdvanced((v) => !v)}
              aria-expanded={showAdvanced}
            >
              <span>
                ⚙️ {activeTimeLabel} · {activeModeLabel}
                {roomPassword.trim() ? ' · 🔒 Com senha' : ''}
              </span>
              <span className="waterfall-chevron">{showAdvanced ? '▲ Ocultar' : '▼ Ajustar'}</span>
            </button>

            {showAdvanced && (
              <div className="waterfall-drawer stack-sm">
                <div className="two-col">
                  <label className="field">
                    <span>Nome da mesa</span>
                    <input
                      type="text"
                      className="text-input"
                      maxLength={40}
                      placeholder="Mesa dos Amigos"
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value)}
                    />
                  </label>

                  <label className="field">
                    <span>🔒 Senha (opcional)</span>
                    <input
                      type="password"
                      className="text-input"
                      maxLength={64}
                      autoComplete="new-password"
                      placeholder="Sem senha"
                      value={roomPassword}
                      onChange={(e) => setRoomPassword(e.target.value)}
                    />
                  </label>
                </div>

                <div className="stack-xs">
                  <span className="field-label">⏱️ Tempo</span>
                  <div className="row-wrap gap-xs">
                    {HOME_TIME_OPTIONS.map((opt, idx) => (
                      <button
                        key={opt.label}
                        type="button"
                        className={`chip-btn chip-xs ${selectedTimeIdx === idx ? 'active' : ''}`}
                        onClick={() => setSelectedTimeIdx(idx)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="stack-xs">
                  <span className="field-label">♟️ Modo</span>
                  <div className="row-wrap gap-xs">
                    {GAME_MODES.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        className={`chip-btn chip-xs ${selectedMode === m.id ? 'active' : ''}`}
                        onClick={() => setSelectedMode(m.id)}
                      >
                        {m.shortLabel}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {error && <p className="error-text">{error}</p>}

            <button type="submit" className="btn btn-primary btn-lg" disabled={creating}>
              {creating ? 'Criando mesa...' : '♟️ Criar Nova Mesa'}
            </button>
          </form>

          <div className="divider-label">
            <span>ou entrar por código</span>
          </div>

          <form onSubmit={handleJoinRoom} className="stack-xs">
            <div className="join-inline-row">
              <input
                type="text"
                className="text-input mono code-entry-input flex-1"
                placeholder="Código (ex: K7M9P)"
                value={joinInput}
                onChange={(e) => {
                  setJoinInput(e.target.value);
                  setJoinError(null);
                }}
              />
              <button type="submit" className="btn btn-secondary">
                Entrar
              </button>
            </div>
            {joinError && <p className="error-text">{joinError}</p>}
          </form>
        </section>

        {/* Layer 3: Compact Recent Matches (only appears when user has history) */}
        {recentMatches.length > 0 && (
          <section className="panel-card stack-xs home-recent-card">
            <div className="panel-header">
              <h3>📜 Últimas Partidas</h3>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => onOpenHistory()}
              >
                Ver tudo
              </button>
            </div>
            {recentMatches.map((m) => (
              <button
                key={m.id}
                type="button"
                className="recent-match-row"
                onClick={() => onOpenHistory(m.id)}
              >
                <div>
                  <strong>
                    {m.whiteName} vs {m.blackName}
                  </strong>
                  <small className="muted-text">
                    #{formatRoomCodeDisplay(m.roomId)} · {m.timeLabel} · {m.moves.length} lances
                  </small>
                </div>
                <span className="badge-subtle">▶ Replay</span>
              </button>
            ))}
          </section>
        )}
      </main>
    </div>
  );
};
