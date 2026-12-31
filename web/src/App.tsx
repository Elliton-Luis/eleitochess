import React, { useEffect, useState } from 'react';
import { HomeView } from './features/HomeView.tsx';
import { StatsModal } from './features/StatsModal.tsx';
import { TableView } from './features/TableView.tsx';
import { ThemeModal } from './features/ThemeModal.tsx';
import { getSavedPlayerName, savePlayerName } from './lib/localStats.ts';
import { applyThemeToDom, loadSavedTheme, saveTheme, type EleitoTheme } from './lib/themes.ts';

function parseRoomIdFromLocation(): string | null {
  const match = window.location.pathname.match(/^\/m\/([a-zA-Z0-9_-]+)/);
  return match ? match[1].toLowerCase() : null;
}

export const App: React.FC = () => {
  const [roomId, setRoomId] = useState<string | null>(() => parseRoomIdFromLocation());
  const [playerName, setPlayerName] = useState<string>(() => getSavedPlayerName());
  const [theme, setTheme] = useState<EleitoTheme>(() => loadSavedTheme());
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [showStatsModal, setShowStatsModal] = useState(false);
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
      setNeedsNamePrompt(Boolean(next) && !getSavedPlayerName());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleSaveName = (name: string) => {
    const clean = savePlayerName(name);
    setPlayerName(clean);
  };

  const navigateToRoom = (id: string) => {
    const clean = id.toLowerCase();
    window.history.pushState({}, '', `/m/${clean}`);
    setRoomId(clean);
  };

  const navigateHome = () => {
    window.history.pushState({}, '', '/');
    setRoomId(null);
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
            <div className="brand-mark">
              <span className="brand-icon">♞</span>
              <div>
                <strong>Entrar na mesa #{roomId}</strong>
                <small>Você entrará na arquibancada primeiro</small>
              </div>
            </div>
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
          onGoHome={navigateHome}
          onOpenThemes={() => setShowThemeModal(true)}
          onOpenStats={() => setShowStatsModal(true)}
        />
      ) : (
        <HomeView
          playerName={playerName}
          onSaveName={handleSaveName}
          onEnterRoom={navigateToRoom}
          onOpenThemes={() => setShowThemeModal(true)}
          onOpenStats={() => setShowStatsModal(true)}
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
    </div>
  );
};
