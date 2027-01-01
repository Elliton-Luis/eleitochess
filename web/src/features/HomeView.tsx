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
import { BiIcon } from '../components/BiIcon.tsx';
import { EleitoLogo } from '../components/Logo.tsx';
import { getApiBaseUrl } from '../lib/config.ts';
import { loadMatchHistory } from '../lib/matchHistory.ts';
import type { PieceStyle } from '../lib/themes.ts';
import type { OfflineKind } from './LocalGameView.tsx';
import { TimeConfigModal } from './TimeConfigModal.tsx';

interface HomeViewProps {
  playerName: string;
  pieceStyle: PieceStyle;
  onSaveName: (name: string) => void;
  onEnterRoom: (roomId: string, initialPassword?: string, justCreated?: boolean) => void;
  onStartOffline: (kind: OfflineKind, config: RoomConfig) => void;
  onOpenTraining: () => void;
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

export const HomeView: React.FC<HomeViewProps> = ({
  playerName,
  pieceStyle,
  onSaveName,
  onEnterRoom,
  onStartOffline,
  onOpenTraining,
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
  const [incSec, setIncSec] = useState<number>(0);

  // Dedicated Modes & Rules modal state
  const [modeId, setModeId] = useState<GameModeId>('classic');
  const [customFen, setCustomFen] = useState<string>(CLASSIC_FEN);
  const [kingOfTable, setKingOfTable] = useState<boolean>(false);
  const [teamRelay, setTeamRelay] = useState<boolean>(false);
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
        incrementMs: timeControl.perMove ? 0 : incSec * 1000,
        unlimited: false,
        ...(timeControl.perMove ? { perMove: true } : {}),
      };

  const currentConfig: RoomConfig = {
    timeControl: effectiveTimeControl,
    modeId,
    startFen: modeId === 'custom' ? customFen : getModePreset(modeId).fen,
    kingOfTable,
    teamRelay,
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
          kingOfTable,
        }),
      });
      if (!res.ok) {
        throw new Error('Servidor indisponível no momento.');
      }
      const data = (await res.json()) as { roomId: string };
      onEnterRoom(data.roomId, cleanPass || undefined, true);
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
            <BiIcon name="clock-history" /> <span className="hide-xs">Histórico</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={onOpenThemes}
            title="Temas, Skins & Sons"
          >
            <BiIcon name="palette" /> <span className="hide-xs">Visual</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={onOpenStats}
            title="Placar Head-to-Head"
          >
            <BiIcon name="trophy" /> <span className="hide-xs">Placar</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={onOpenHelp}
            title="Ajuda rápida"
          >
            <BiIcon name="question-circle" /> <span className="hide-xs">Ajuda</span>
          </button>
        </div>
      </header>

      <main className="home-waterfall">
        <div className="home-intro text-center">
          <h1 className="hero-title-clean">Xadrez sem enrolação.</h1>
        </div>

        <section className="panel-card stack-sm home-main-card">
          <form onSubmit={handleCreateRoom} className="stack-sm">
            <label className="field">
              <span>Seu apelido</span>
              <input
                type="text"
                className="text-input"
                maxLength={24}
                placeholder="Ex: Ana (ou deixe vazio)"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>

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
                <span>
                  <BiIcon name="lock" fill={Boolean(roomPassword.trim())} /> Senha
                </span>
                <input
                  type="password"
                  className="text-input"
                  maxLength={64}
                  autoComplete="new-password"
                  placeholder="Opcional"
                  value={roomPassword}
                  onChange={(e) => setRoomPassword(e.target.value)}
                />
              </label>
            </div>

            {/* Ultra-clean 3-button speed row; increment / custom / modes live neatly inside the waterfall modal */}
            <div className="speed-grid-3">
              {SPEED_BUTTONS.map((opt) => {
                const active =
                  !timeControl.unlimited && !timeControl.perMove && timeControl.initialMs === opt.ms;
                return (
                  <button
                    key={opt.ms}
                    type="button"
                    className={`pill-choice ${active ? 'active' : ''}`}
                    onClick={() =>
                      setTimeControl({
                        initialMs: opt.ms,
                        incrementMs: incSec * 1000,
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

            <button
              type="button"
              className="waterfall-toggle"
              onClick={() => {
                setModalInitialTab('mode');
                setShowModesModal(true);
              }}
            >
              <span>
                <BiIcon name="sliders" /> <strong>{modeName}</strong> ·{' '}
                {formatTimeControlLabel(effectiveTimeControl)}
                {teamRelay ? (
                  <>
                    {' '}· <BiIcon name="people" fill /> 3v3
                  </>
                ) : null}
              </span>
              <span className="waterfall-chevron">
                Ajustar <BiIcon name="chevron-right" />
              </span>
            </button>

            {error && <p className="error-text">{error}</p>}

            <button type="submit" className="btn btn-primary btn-lg" disabled={creating}>
              <BiIcon name="play" fill /> {creating ? 'Criando mesa...' : 'Criar Mesa Online'}
            </button>
          </form>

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

        {/* Compact 3-shortcut row visible immediately without scrolling on mobile! */}
        <section className="home-quick-grid-3">
          <button
            type="button"
            className="panel-card home-quick-tile"
            onClick={() => {
              ensureName();
              onStartOffline('vs-bot', currentConfig);
            }}
          >
            <span className="home-quick-ico">
              <BiIcon name="robot" />
            </span>
            <strong>vs Bot</strong>
            <small className="muted-text">Treinador IA</small>
          </button>

          <button
            type="button"
            className="panel-card home-quick-tile"
            onClick={() => {
              ensureName();
              onStartOffline('pass-and-play', currentConfig);
            }}
          >
            <span className="home-quick-ico">
              <BiIcon name="phone" />
            </span>
            <strong>2 no Celular</strong>
            <small className="muted-text">Offline solo</small>
          </button>

          <button
            type="button"
            className="panel-card home-quick-tile home-quick-tile-accent"
            onClick={() => {
              ensureName();
              onOpenTraining();
            }}
          >
            <span className="home-quick-ico">
              <BiIcon name="puzzle" fill />
            </span>
            <strong>Treinar</strong>
            <small className="muted-text">Puzzles · Rush</small>
          </button>
        </section>

        {recentMatches.length > 0 && (
          <section className="panel-card stack-xs home-recent-card">
            <div className="panel-header">
              <h3>
                <BiIcon name="clock-history" /> Últimas Partidas
              </h3>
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
                <span className="badge-subtle">
                  <BiIcon name="play" fill /> Replay
                </span>
              </button>
            ))}
          </section>
        )}
      </main>

      {showModesModal && (
        <TimeConfigModal
          config={currentConfig}
          pieceStyle={pieceStyle}
          initialTab={modalInitialTab}
          showAntiErrorNotice={false}
          onApply={(patch) => {
            setTimeControl(patch.timeControl);
            setIncSec(
              patch.timeControl.unlimited ? 0 : Math.round(patch.timeControl.incrementMs / 1000)
            );
            setModeId(patch.modeId);
            if (patch.customFen) setCustomFen(patch.customFen);
            if (typeof patch.kingOfTable === 'boolean') setKingOfTable(patch.kingOfTable);
            if (typeof patch.teamRelay === 'boolean') setTeamRelay(patch.teamRelay);
          }}
          onClose={() => setShowModesModal(false)}
        />
      )}
    </div>
  );
};
