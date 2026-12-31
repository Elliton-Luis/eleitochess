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
      setJoinError('Digite um código válido de 5 caracteres (ex: K7M9P) ou cole o link.');
      return;
    }
    ensureName();
    onEnterRoom(code);
  };

  return (
    <div className="home-shell">
      <header className="topbar">
        <EleitoLogo size={40} subtitle="Xadrez minimalista entre amigos" />
        <div className="topbar-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onOpenHistory()}>
            📜 Histórico
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenThemes}>
            🎨 Personalizar
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenStats}>
            🏆 Placar H2H
          </button>
        </div>
      </header>

      <main className="home-grid">
        <section className="hero-card panel-card stack-md">
          <div>
            <span className="pill-tag">100% grátis · código de 5 caracteres · anti-erros</span>
            <h1 className="hero-title">Crie uma mesa e desafie os amigos.</h1>
            <p className="muted-text">
              Todo mundo entra primeiro na arquibancada (visão lateral 90°). A partida só começa
              quando dois amigos sentam nas cadeiras e clicam em <strong>Pronto</strong>.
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

            <label className="field">
              <span>🔒 Senha da mesa (opcional — protegida com SHA-256)</span>
              <input
                type="password"
                className="text-input"
                maxLength={64}
                autoComplete="new-password"
                placeholder="Deixe vazio para entrada aberta pelo código de 5 dígitos"
                value={roomPassword}
                onChange={(e) => setRoomPassword(e.target.value)}
              />
            </label>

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
              {creating ? 'Gerando código...' : '♟️ Criar Mesa (Código de 5 Caracteres)'}
            </button>
          </form>
        </section>

        <aside className="stack-md">
          <form onSubmit={handleJoinRoom} className="panel-card stack-sm">
            <h3>🔑 Entrar por Código (5 caracteres)</h3>
            <p className="muted-text text-sm">
              Digite o código de 5 letras/números da mesa ou cole o link de convite.
            </p>
            <input
              type="text"
              className="text-input mono code-entry-input"
              placeholder="Ex: K7M9P"
              value={joinInput}
              onChange={(e) => {
                setJoinInput(e.target.value);
                setJoinError(null);
              }}
            />
            {joinError && <p className="error-text">{joinError}</p>}
            <button type="submit" className="btn btn-secondary">
              Entrar na Arquibancada
            </button>
          </form>

          {/* Visible Recent Match History Widget */}
          <div className="panel-card stack-sm">
            <div className="panel-header">
              <h3>📜 Partidas Recentes</h3>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => onOpenHistory()}
              >
                Ver todas
              </button>
            </div>
            {recentMatches.length === 0 ? (
              <p className="muted-text text-sm" style={{ margin: 0 }}>
                Suas partidas concluídas ficam salvas aqui para rever lance a lance e copiar PGN.
              </p>
            ) : (
              <div className="stack-xs">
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
              </div>
            )}
          </div>

          <div className="panel-card stack-xs">
            <h3>✨ Recursos inclusos</h3>
            <ul className="feature-list">
              <li>🎯 Guias legais, 3 cores de marcação e setas em L numeradas com Lock</li>
              <li>⚡ Até 10 pre-moves encadeados + lances otimistas de 0ms</li>
              <li>👀 Visão lateral 90° para espectadores + torcida e bolão de moedas</li>
              <li>🎨 5 skins de peças, 4 pacotes de som e 8 temas 100% editáveis</li>
              <li>🔒 Salas por código de 5 caracteres com senha opcional (SHA-256)</li>
            </ul>
          </div>
        </aside>
      </main>
    </div>
  );
};
