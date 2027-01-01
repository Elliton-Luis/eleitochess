import React, { useMemo, useState } from 'react';
import { BiIcon } from '../components/BiIcon.tsx';
import { ShareCardModal } from '../components/ShareCardModal.tsx';
import {
  clearAllH2hStats,
  exportStatsJson,
  importStatsJson,
  loadH2hStats,
  type RivalRecord,
} from '../lib/localStats.ts';
import {
  computePlayerRivalryHighlights,
  generatePlayerProfileCardDataUrl,
} from '../lib/shareCards.ts';

interface StatsModalProps {
  playerName: string;
  onUpdatePlayerName: (name: string) => void;
  onClose: () => void;
}

export const StatsModal: React.FC<StatsModalProps> = ({
  playerName,
  onUpdatePlayerName,
  onClose,
}) => {
  const [nameInput, setNameInput] = useState(playerName);
  const [rivals, setRivals] = useState<Record<string, RivalRecord>>(() => loadH2hStats());
  const [importText, setImportText] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [profileCardUrl, setProfileCardUrl] = useState<string | null>(null);

  const list = Object.entries(rivals).sort((a, b) => b[1].updatedAt - a[1].updatedAt);
  const summary = useMemo(
    () => computePlayerRivalryHighlights(Object.values(rivals)),
    [rivals]
  );

  const openProfileCard = () => {
    const url = generatePlayerProfileCardDataUrl({
      playerName: nameInput.trim() || playerName || 'Jogador',
      rivals: Object.values(rivals),
    });
    setProfileCardUrl(url);
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nameInput.trim();
    if (!clean) return;
    onUpdatePlayerName(clean);
    setFeedback(`Apelido atualizado para "${clean}"!`);
  };

  const handleExport = () => {
    const json = exportStatsJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `eleitochess-placar-${(playerName || 'jogador').toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback('Backup JSON baixado!');
  };

  const handleImport = () => {
    const res = importStatsJson(importText);
    if (!res.ok) {
      setFeedback(res.error ?? 'Erro ao importar.');
      return;
    }
    setRivals(loadH2hStats());
    setImportText('');
    setShowImport(false);
    setFeedback(`Importado com sucesso (${res.count} rivais)!`);
  };

  const handleClear = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    clearAllH2hStats();
    setRivals({});
    setConfirmClear(false);
    setFeedback('Placar local zerado.');
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <BiIcon name="trophy" fill /> Meu Placar Local (Head-to-Head)
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            <BiIcon name="x-lg" />
          </button>
        </div>

        <div className="modal-body stack-md">
          <form onSubmit={handleSaveName} className="row-wrap gap-sm align-end">
            <label className="field flex-1">
              <span>Seu apelido nas mesas</span>
              <input
                type="text"
                className="text-input"
                maxLength={24}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Ex: Elliton"
              />
            </label>
            <button type="submit" className="btn btn-primary">
              Salvar Apelido
            </button>
          </form>

          {feedback && <div className="info-banner">{feedback}</div>}

          {/* Summary & Rival Highlights (Maior Vítima + Maior Inimigo) */}
          <div className="rivalry-summary-grid">
            <div className="rivalry-stat-card">
              <small className="muted-text">
                <BiIcon name="bar-chart" fill /> Histórico Geral
              </small>
              <strong>
                {summary.wins}V · {summary.draws}E · {summary.losses}D
              </strong>
              <small className="muted-text">
                {summary.total} partidas ({summary.winRate}% vitórias)
              </small>
            </div>
            <div className="rivalry-stat-card is-victim">
              <small>
                <BiIcon name="bullseye" /> Maior Vítima
              </small>
              <strong>{summary.victim ? summary.victim.displayName : '—'}</strong>
              <small className="muted-text">
                {summary.victim ? `${summary.victim.wins} vitórias sobre` : 'Sem vítimas ainda'}
              </small>
            </div>
            <div className="rivalry-stat-card is-nemesis">
              <small>
                <BiIcon name="fire" /> Maior Inimigo
              </small>
              <strong>{summary.nemesis ? summary.nemesis.displayName : 'Invicto! 👑'}</strong>
              <small className="muted-text">
                {summary.nemesis ? `${summary.nemesis.losses} derrotas para` : 'Nenhuma derrota'}
              </small>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={openProfileCard}
          >
            📸 Gerar Card do Jogador (PNG para compartilhar)
          </button>

          <div className="section-block">
            <h3>Confrontos Diretos Salvos neste Navegador</h3>
            {list.length === 0 ? (
              <p className="muted-text">
                Nenhuma partida registrada ainda. Jogue contra um amigo para começar o placar!
              </p>
            ) : (
              <div className="stats-table-wrap">
                <table className="stats-table">
                  <thead>
                    <tr>
                      <th>Rival</th>
                      <th>Placar</th>
                      <th>Vitórias</th>
                      <th>Derrotas</th>
                      <th>Empates</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map(([key, rec]) => (
                      <tr key={key}>
                        <td>
                          <strong>{rec.displayName}</strong>
                        </td>
                        <td>
                          <span className="h2h-pill">
                            {rec.wins} × {rec.losses}
                          </span>
                        </td>
                        <td className="text-green">{rec.wins}</td>
                        <td className="text-red">{rec.losses}</td>
                        <td className="muted-text">{rec.draws}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="row-wrap gap-sm">
            <button type="button" className="btn btn-secondary" onClick={handleExport}>
              ⬇️ Exportar JSON
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowImport((v) => !v)}
            >
              ⬆️ Importar JSON
            </button>
            <button type="button" className="btn btn-danger-ghost" onClick={handleClear}>
              {confirmClear ? '⚠️ Confirmar: Apagar tudo?' : '🗑️ Limpar placar'}
            </button>
          </div>

          {showImport && (
            <div className="stack-sm">
              <textarea
                className="text-area mono"
                rows={4}
                placeholder='Cole aqui o JSON exportado ({ "rivals": { ... } })'
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
              />
              <button type="button" className="btn btn-primary" onClick={handleImport}>
                Confirmar Importação
              </button>
            </div>
          )}
        </div>
      </div>

      {profileCardUrl && (
        <ShareCardModal
          title="Card do Histórico do Jogador"
          filename={`eleitochess-perfil-${(playerName || 'jogador').toLowerCase()}.png`}
          dataUrl={profileCardUrl}
          onClose={() => setProfileCardUrl(null)}
        />
      )}
    </div>
  );
};
