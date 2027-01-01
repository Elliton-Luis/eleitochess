import React, { useState } from 'react';
import {
  CLASSIC_FEN,
  DEFAULT_TIME_CONTROL,
  formatRoomCodeDisplay,
  formatTimeControlLabel,
  getModePreset,
  isValidRoomCode,
  normalizeRoomCode,
  type GameModeId,
  type RoomConfig,
  type TimeControlConfig,
} from '@eleitochess/shared';
import { EleitoLogo } from '../components/Logo.tsx';
import { getApiBaseUrl } from '../lib/config.ts';
import { loadMatchHistory } from '../lib/matchHistory.ts';
import type { PieceStyle } from '../lib/themes.ts';
import { TimeConfigModal } from './TimeConfigModal.tsx';

interface HomeViewProps {
  playerName: string;
  pieceStyle: PieceStyle;
  onSaveName: (name: string) => void;
  onEnterRoom: (roomId: string, initialPassword?: string) => void;
  onOpenThemes: () => void;
  onOpenStats: () => void;
  onOpenHistory: (matchId?: string) => void;
  onOpenHelp: () => void;
}

const SPEED_BUTTONS: Array<{ label: string; tag: string; ms: number }> = [
  { label: '1 min', tag: 'Bullet', ms: 60_000 },
  { label: '5 min', tag: 'Blitz', ms: 300_000 },
  { label: '10 min', tag: 'Rapid', ms: 600_000 },
];

const INC_OPTIONS = [2, 5, 10, 30];

export const HomeView: React.FC<HomeViewProps> = ({
  playerName,
  pieceStyle,
  onSaveName,
  onEnterRoom,
  onOpenThemes,
  onOpenStats,
  onOpenHistory,
  onOpenHelp,
}) => {
  const [name, setName] = useState(playerName);
  const [roomName, setRoomName] = useState('');
  const [roomPassword, setRoomPassword] = useState('');

  // Default: 10 minutes with NO increment (10 + 0)
  const [timeControl, setTimeControl] = useState<TimeControlConfig>({ ...DEFAULT_TIME_CONTROL });
  const [useIncrement, setUseIncrement] = useState(false);
  const [incSec, setIncSec] = useState(2);

  // Dedicated Modes & Rules modal state
  const [modeId, setModeId] = useState<GameModeId>('classic');
  const [customFen, setCustomFen] = useState<string>(CLASSIC_FEN);
  const [showModesModal, setShowModesModal] = useState(false);
  const [modalInitialTab, setModalInitialTab] = useState<'mode' | 'time'>('mode');

  const [joinInput, setJoinInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recentMatches = loadMatchHistory().slice(0, 3);

  const effectiveTimeControl: TimeControlConfig = timeControl.unlimited
    ? { initialMs: 0, incrementMs: 0, unlimited: true }
    : {
        initialMs: timeControl.initialMs,
        incrementMs: useIncrement ? incSec * 1000 : 0,
        unlimited: false,
      };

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
          timeControl: effectiveTimeControl,
          modeId,
          customFen: modeId === 'custom' ? customFen : undefined,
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

  const modeName = modeId === 'custom' ? 'Personalizado (Editor)' : getModePreset(modeId).name;

  const modalConfig: RoomConfig = {
    timeControl: effectiveTimeControl,
    modeId,
    startFen: modeId === 'custom' ? customFen : getModePreset(modeId).fen,
  };

  return (
    <div className="home-shell">
      <header className="topbar topbar-compact">
        <EleitoLogo size={34} />
        <div className="topbar-actions">
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={() => onOpenHistory()}
            title="Histórico & Stockfish"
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
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={onOpenHelp}
            title="Ajuda rápida"
          >
            ❓ <span className="hide-xs">Ajuda</span>
          </button>
        </div>
      </header>

      <main className="home-waterfall">
        <div className="home-intro text-center">
          <h1 className="hero-title-clean">Xadrez entre amigos, sem enrolação.</h1>
          <p className="muted-text text-sm" style={{ margin: 0 }}>
            Crie uma mesa com código de 5 caracteres ou entre direto na arquibancada.
          </p>
        </div>

        <section className="panel-card stack-md home-main-card">
          <form onSubmit={handleCreateRoom} className="stack-sm">
            <label className="field">
              <span>Seu apelido</span>
              <input
                type="text"
                className="text-input"
                maxLength={24}
                placeholder="Como seus amigos te chamam?"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>

            {/* Visible directly outside settings: Room Name + Optional Password */}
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

            {/* Clean 3 Speed Presets: 1 min Bullet, 5 min Blitz, 10 min Rapid (default) */}
            <div className="stack-xs">
              <div className="panel-header">
                <span className="field-label">⏱️ Tempo ({formatTimeControlLabel(effectiveTimeControl)})</span>
                <button
                  type="button"
                  className="btn-link-subtle"
                  onClick={() => {
                    setModalInitialTab('time');
                    setShowModesModal(true);
                  }}
                >
                  Tempo livre / sem relógio
                </button>
              </div>
              <div className="speed-grid-3">
                {SPEED_BUTTONS.map((opt) => {
                  const active = !timeControl.unlimited && timeControl.initialMs === opt.ms;
                  return (
                    <button
                      key={opt.ms}
                      type="button"
                      className={`chip-btn ${active ? 'active' : ''}`}
                      onClick={() =>
                        setTimeControl({
                          initialMs: opt.ms,
                          incrementMs: useIncrement ? incSec * 1000 : 0,
                          unlimited: false,
                        })
                      }
                    >
                      <strong>{opt.label}</strong>
                      <small>{opt.tag}</small>
                    </button>
                  );
                })}
              </div>

              {/* Increment option right below — OFF by default! */}
              {!timeControl.unlimited && (
                <div className="increment-toggle-row">
                  <label className="checkbox-row" style={{ fontSize: '0.82rem' }}>
                    <input
                      type="checkbox"
                      checked={useIncrement}
                      onChange={(e) => setUseIncrement(e.target.checked)}
                    />
                    <span className="muted-text">Adicionar acréscimo por lance</span>
                  </label>
                  {useIncrement && (
                    <div className="row-wrap gap-xs">
                      {INC_OPTIONS.map((s) => (
                        <button
                          key={s}
                          type="button"
                          className={`chip-btn chip-xs ${incSec === s ? 'active' : ''}`}
                          onClick={() => setIncSec(s)}
                        >
                          +{s}s
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Dedicated Modal Button for Modes & Visual Custom Board Editor */}
            <button
              type="button"
              className="waterfall-toggle"
              onClick={() => {
                setModalInitialTab('mode');
                setShowModesModal(true);
              }}
            >
              <span>♟️ Modo: <strong>{modeName}</strong></span>
              <span className="waterfall-chevron">Escolher modo / Editor →</span>
            </button>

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

      {showModesModal && (
        <TimeConfigModal
          config={modalConfig}
          pieceStyle={pieceStyle}
          initialTab={modalInitialTab}
          showAntiErrorNotice={false}
          onApply={(patch) => {
            setTimeControl(patch.timeControl);
            setUseIncrement(!patch.timeControl.unlimited && patch.timeControl.incrementMs > 0);
            if (patch.timeControl.incrementMs > 0) {
              setIncSec(Math.round(patch.timeControl.incrementMs / 1000));
            }
            setModeId(patch.modeId);
            if (patch.customFen) setCustomFen(patch.customFen);
          }}
          onClose={() => setShowModesModal(false)}
        />
      )}
    </div>
  );
};
