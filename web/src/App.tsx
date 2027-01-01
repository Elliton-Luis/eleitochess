import React, { useEffect, useState } from 'react';
import {
  DEFAULT_TIME_CONTROL,
  isValidRoomCode,
  normalizeRoomCode,
  type Color,
  type RoomConfig,
} from '@eleitochess/shared';
import { EleitoLogo } from './components/Logo.tsx';
import { HelpModal } from './features/HelpModal.tsx';
import { HistoryModal } from './features/HistoryModal.tsx';
import { HomeView } from './features/HomeView.tsx';
import { LocalGameView, type OfflineKind } from './features/LocalGameView.tsx';
import { StatsModal } from './features/StatsModal.tsx';
import { TableView } from './features/TableView.tsx';
import { ThemeModal } from './features/ThemeModal.tsx';
import { TrainingView } from './features/TrainingView.tsx';
import { getSavedPlayerName, savePlayerName } from './lib/localStats.ts';
import { applyThemeToDom, loadSavedTheme, saveTheme, type EleitoTheme } from './lib/themes.ts';

function parseRoomIdFromLocation(): string | null {
  const match = window.location.pathname.match(/^\/m\/([a-zA-Z0-9_-]+)/);
  if (!match) return null;
  const normalized = normalizeRoomCode(match[1]);
  return isValidRoomCode(normalized) ? normalized : null;
}

export const App: React.FC = () => {
  const [roomId, setRoomId] = useState<string | null>(() => parseRoomIdFromLocation());
  const [autoOpenInvite, setAutoOpenInvite] = useState(false);
  const [showTraining, setShowTraining] = useState(false);
  const [offlineSession, setOfflineSession] = useState<{
    kind: OfflineKind;
    config: RoomConfig;
    initialHumanColor?: Color;
    customTitle?: string;
  } | null>(null);
  const [playerName, setPlayerName] = useState<string>(() => getSavedPlayerName());
  const [theme, setTheme] = useState<EleitoTheme>(() => loadSavedTheme());
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [showStatsModal, setShowStatsModal] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [historyModalMatchId, setHistoryModalMatchId] = useState<string | null | undefined>(
    undefined
  );
  const [needsNamePrompt, setNeedsNamePrompt] = useState<boolean>(
    () => Boolean(parseRoomIdFromLocation()) && !getSavedPlayerName()
  );
  const [tempName, setTempName] = useState('');

  useEffect(() => {
    applyThemeToDom(theme);
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    const onPopState = () => {
      const next = parseRoomIdFromLocation();
      setRoomId(next);
      setOfflineSession(null);
      setNeedsNamePrompt(Boolean(next) && !getSavedPlayerName());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleSaveName = (name: string) => {
    const clean = savePlayerName(name);
    setPlayerName(clean);
  };

  const navigateToRoom = (id: string, initialPassword?: string, justCreated = false) => {
    const clean = normalizeRoomCode(id);
    if (!isValidRoomCode(clean)) return;
    if (initialPassword) {
      try {
        sessionStorage.setItem(`eleitochess_pass_${clean}`, initialPassword);
      } catch {
        // Ignore sessionStorage error
      }
    }
    setOfflineSession(null);
    setShowTraining(false);
    setAutoOpenInvite(justCreated);
    window.history.pushState({}, '', `/m/${clean}`);
    setRoomId(clean);
  };

  const navigateHome = () => {
    window.history.pushState({}, '', '/');
    setRoomId(null);
    setAutoOpenInvite(false);
    setOfflineSession(null);
    setShowTraining(false);
  };

  const launchPositionVsBot = (fen: string, humanColor: Color, title: string) => {
    window.history.pushState({}, '', '/');
    setRoomId(null);
    setShowTraining(false);
    setHistoryModalMatchId(undefined);
    setOfflineSession({
      kind: 'vs-bot',
      initialHumanColor: humanColor,
      customTitle: title,
      config: {
        timeControl: { ...DEFAULT_TIME_CONTROL, unlimited: true, initialMs: 0, incrementMs: 0 },
        modeId: 'custom',
        startFen: fen,
      },
    });
  };

  return (
    <div className="app-root">
      {roomId && needsNamePrompt ? (
        <div className="loading-screen">
          <form
            className="panel-card stack-md name-gate-card"
            onSubmit={(e) => {
              e.preventDefault();
              const clean = tempName.trim() || 'Jogador';
              handleSaveName(clean);
              setNeedsNamePrompt(false);
            }}
          >
            <EleitoLogo size={42} subtitle={`Entrando na mesa #${roomId.toUpperCase()}`} />
            <label className="field">
              <span>Como seus amigos te chamam?</span>
              <input
                type="text"
                className="text-input"
                maxLength={24}
                autoFocus
                placeholder="Ex: Guilherme"
                value={tempName}
                onChange={(e) => setTempName(e.target.value)}
                required
              />
            </label>
            <button type="submit" className="btn btn-primary btn-lg">
              Entrar na Arquibancada
            </button>
          </form>
        </div>
      ) : roomId ? (
        <TableView
          roomId={roomId}
          playerName={playerName || 'Jogador'}
          theme={theme}
          autoOpenInvite={autoOpenInvite}
          onConsumeAutoInvite={() => setAutoOpenInvite(false)}
          onGoHome={navigateHome}
          onOpenThemes={() => setShowThemeModal(true)}
          onOpenStats={() => setShowStatsModal(true)}
          onOpenHistory={(matchId) => setHistoryModalMatchId(matchId ?? null)}
          onOpenHelp={() => setShowHelpModal(true)}
        />
      ) : showTraining ? (
        <TrainingView
          theme={theme}
          onGoHome={navigateHome}
          onOpenThemes={() => setShowThemeModal(true)}
          onOpenHelp={() => setShowHelpModal(true)}
          onPlayPositionVsBot={launchPositionVsBot}
        />
      ) : offlineSession ? (
        <LocalGameView
          kind={offlineSession.kind}
          playerName={playerName || 'Jogador'}
          initialConfig={offlineSession.config}
          initialHumanColor={offlineSession.initialHumanColor}
          customTitle={offlineSession.customTitle}
          theme={theme}
          onGoHome={navigateHome}
          onOpenThemes={() => setShowThemeModal(true)}
          onOpenHistory={(matchId) => setHistoryModalMatchId(matchId ?? null)}
          onOpenHelp={() => setShowHelpModal(true)}
        />
      ) : (
        <HomeView
          playerName={playerName}
          pieceStyle={theme.pieceStyle}
          onSaveName={handleSaveName}
          onEnterRoom={navigateToRoom}
          onStartOffline={(kind, config) => setOfflineSession({ kind, config })}
          onOpenTraining={() => setShowTraining(true)}
          onOpenThemes={() => setShowThemeModal(true)}
          onOpenStats={() => setShowStatsModal(true)}
          onOpenHistory={(matchId) => setHistoryModalMatchId(matchId ?? null)}
          onOpenHelp={() => setShowHelpModal(true)}
        />
      )}

      {showThemeModal && (
        <ThemeModal
          theme={theme}
          onChangeTheme={setTheme}
          onClose={() => setShowThemeModal(false)}
        />
      )}

      {showStatsModal && (
        <StatsModal
          playerName={playerName}
          onUpdatePlayerName={handleSaveName}
          onClose={() => setShowStatsModal(false)}
        />
      )}

      {showHelpModal && <HelpModal onClose={() => setShowHelpModal(false)} />}

      {historyModalMatchId !== undefined && (
        <HistoryModal
          theme={theme}
          initialMatchId={historyModalMatchId}
          onPlayFromFenVsBot={launchPositionVsBot}
          onClose={() => setHistoryModalMatchId(undefined)}
        />
      )}
    </div>
  );
};
