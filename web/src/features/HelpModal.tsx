import React, { useMemo, useState } from 'react';
import { BiIcon } from '../components/BiIcon.tsx';
import {
  HELP_CATEGORIES,
  HELP_TOPICS,
  QUICK_SEARCH_CHIPS,
  searchHelpTopics,
  type HelpCategoryId,
} from '../lib/helpTopics.ts';

interface HelpModalProps {
  onClose: () => void;
}

/**
 * Every single Help topic MUST render a live, animated visual representation.
 */
const HelpDemoVisual: React.FC<{ topicId: string }> = ({ topicId }) => {
  switch (topicId) {
    case 'seats-ready':
      return (
        <div className="help-demo-stage" aria-hidden="true">
          <div className="demo-seats-row">
            <div className="demo-seat demo-seat-w">
              <span>⬜ Brancas</span>
              <b className="demo-ready-badge d1">✅ Pronto</b>
            </div>
            <div className="demo-vs-pulse">▶</div>
            <div className="demo-seat demo-seat-b">
              <span>⬛ Pretas</span>
              <b className="demo-ready-badge d2">✅ Pronto</b>
            </div>
          </div>
        </div>
      );

    case 'code-qr-link':
      return (
        <div className="help-demo-stage" aria-hidden="true">
          <div className="demo-qr-wrap">
            <svg className="demo-qr-svg" viewBox="0 0 36 36">
              <rect width="36" height="36" rx="4" fill="#ffffff" />
              <rect x="4" y="4" width="10" height="10" rx="1.5" fill="#0f172a" />
              <rect x="6" y="6" width="6" height="6" fill="#ffffff" />
              <rect x="7.5" y="7.5" width="3" height="3" fill="#0f172a" />
              <rect x="22" y="4" width="10" height="10" rx="1.5" fill="#0f172a" />
              <rect x="24" y="6" width="6" height="6" fill="#ffffff" />
              <rect x="25.5" y="7.5" width="3" height="3" fill="#0f172a" />
              <rect x="4" y="22" width="10" height="10" rx="1.5" fill="#0f172a" />
              <rect x="6" y="24" width="6" height="6" fill="#ffffff" />
              <rect x="7.5" y="25.5" width="3" height="3" fill="#0f172a" />
              <rect x="17" y="6" width="3" height="3" fill="#0f172a" />
              <rect x="17" y="12" width="3" height="5" fill="#0f172a" />
              <rect x="16" y="20" width="4" height="4" fill="#0f172a" />
              <rect x="23" y="18" width="4" height="4" fill="#0f172a" />
              <rect x="28" y="22" width="4" height="4" fill="#0f172a" />
              <rect x="22" y="27" width="5" height="5" fill="#0f172a" />
              <rect x="17" y="28" width="3" height="4" fill="#0f172a" />
              <line x1="3" y1="18" x2="33" y2="18" stroke="#22c55e" strokeWidth="1.6" className="demo-qr-scanline" />
            </svg>
            <div className="demo-caption-col">
              <span className="demo-code-glow">#K7M9P</span>
              <div className="demo-mini-pills">
                <span className="demo-pill-sm">🔗 Link</span>
                <span className="demo-pill-sm">🔒 Senha</span>
              </div>
            </div>
          </div>
        </div>
      );

    case 'spectators-ping':
      return (
        <div className="help-demo-stage" aria-hidden="true">
          <div className="demo-side90-wrap">
            <div className="demo-side90-board">
              <span className="demo-side-w">⬜</span>
              <span className="demo-side-mid">90°</span>
              <span className="demo-side-b">⬛</span>
            </div>
            <div className="demo-caption-col">
              <span className="demo-step-pill">👥 2+4 = 6/6</span>
              <div className="demo-mini-pills">
                <span className="conn-pill conn-good demo-ping-pulse">● 42ms</span>
                <span className="conn-pill conn-med">● 150ms</span>
              </div>
            </div>
          </div>
        </div>
      );

    case 'takeback-rematch-memes':
      return (
        <div className="help-demo-stage" aria-hidden="true">
          <div className="demo-social-stage">
            <div className="demo-mini-pills">
              <span className="demo-step-pill">↩️ Voltar</span>
              <span className="demo-step-pill">🔁 Revanche</span>
            </div>
            <div className="demo-meme-float-row">
              <span className="demo-meme-bubble m1">🔥</span>
              <span className="demo-meme-bubble m2">😂</span>
              <span className="demo-meme-bubble m3">👑</span>
            </div>
            <div className="demo-cheer-anim">
              <div className="demo-cheer-fill" />
            </div>
          </div>
        </div>
      );

    case 'arrows-cut-clear':
      return (
        <div className="help-demo-stage" aria-hidden="true">
          <div className="demo-mini-3x3">
            {Array.from({ length: 9 }).map((_, i) => (
              <div key={i} className={`demo-sq ${i % 2 === 0 ? 'light' : 'dark'}`} />
            ))}
            <svg className="demo-arrow-svg" viewBox="0 0 90 90">
              <polyline
                points="15,75 15,15 62,15"
                fill="none"
                stroke="#22c55e"
                strokeWidth="7"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="demo-draw-path"
              />
              <polygon points="78,15 60,6 60,24" fill="#22c55e" className="demo-head-pop" />
              <circle cx="15" cy="15" r="10" fill="#0f172a" stroke="#22c55e" strokeWidth="2.5" />
              <text x="15" y="16" textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize="10" fontWeight="900">
                1
              </text>
            </svg>
          </div>
          <div className="demo-caption-col">
            <span className="demo-big-x-mini">✕ Limpar tudo</span>
            <span className="demo-cut-chips">
              <b>1&apos;</b> → <s className="demo-cut-fade">2&apos;..10&apos;</s>
            </span>
          </div>
        </div>
      );

    case 'markers-triple-lock':
      return (
        <div className="help-demo-stage" aria-hidden="true">
          <div className="demo-mini-2x2">
            <div className="demo-sq light" />
            <div className="demo-sq dark demo-sq-triple-lock">
              <span className="demo-click-ripple" />
              <span className="demo-lock-pop">🔒</span>
            </div>
            <div className="demo-sq dark" />
            <div className="demo-sq light" />
          </div>
          <div className="demo-caption-col">
            <span className="demo-step-pill">1× → 2× → 3× (2s)</span>
            <div className="demo-mini-pills">
              <span className="demo-dot" style={{ background: '#ef4444' }} />
              <span className="demo-dot" style={{ background: '#3b82f6' }} />
              <span className="demo-dot" style={{ background: '#22c55e' }} />
              <small>Alt / Shift</small>
            </div>
          </div>
        </div>
      );

    case 'premoves-ghost':
      return (
        <div className="help-demo-stage" aria-hidden="true">
          <div className="demo-premove-track">
            <div className="demo-sq light demo-pm-sq">♞</div>
            <span className="demo-pm-arrow">→</span>
            <div className="demo-sq dark demo-pm-sq demo-pm-active">
              <span className="demo-pm-ghost">♞</span>
              <i className="demo-pm-num">1&apos;</i>
            </div>
            <span className="demo-pm-arrow">→</span>
            <div className="demo-sq light demo-pm-sq demo-pm-active2">
              <span className="demo-pm-ghost">♞</span>
              <i className="demo-pm-num">2&apos;</i>
            </div>
          </div>
        </div>
      );

    case 'clock-lowtime':
      return (
        <div className="help-demo-stage" aria-hidden="true">
          <div className="demo-clock-stage">
            <div className="demo-clock-danger">0:08</div>
            <div className="demo-caption-col">
              <span className="demo-step-pill">&lt;10s alerta!</span>
              <small>1m · 5m · 10m · ∞</small>
            </div>
          </div>
        </div>
      );

    case 'modes-editor':
      return (
        <div className="help-demo-stage" aria-hidden="true">
          <div className="demo-mini-3x3">
            {Array.from({ length: 9 }).map((_, i) => (
              <div
                key={i}
                className={`demo-sq ${i % 2 === 0 ? 'light' : 'dark'} ${
                  i === 4 ? 'demo-koth-center' : ''
                }`}
              >
                {i === 4 ? '👑' : i === 0 ? '♞' : i === 8 ? '♛' : ''}
              </div>
            ))}
          </div>
          <div className="demo-caption-col">
            <span className="demo-step-pill">✏️ Editor 8×8</span>
            <span className="demo-red-warn-pill">⚠️ Xeque inicial</span>
          </div>
        </div>
      );

    case 'official-rules':
      return (
        <div className="help-demo-stage" aria-hidden="true">
          <div className="demo-castle-wrap">
            <div className="demo-castle-strip">
              <div className="demo-sq light">
                <span className="demo-king-slide">♔</span>
              </div>
              <div className="demo-sq dark" />
              <div className="demo-sq light" />
              <div className="demo-sq dark">
                <span className="demo-rook-hop">♖</span>
              </div>
            </div>
            <div className="demo-mini-pills">
              <span className="demo-pill-sm">O-O Roque</span>
              <span className="demo-pill-sm">3× Rep.</span>
              <span className="demo-pill-sm">🤝 Afog.</span>
            </div>
          </div>
        </div>
      );

    case 'stockfish-3ply':
      return (
        <div className="help-demo-stage" aria-hidden="true">
          <div className="demo-sf-wrap">
            <div className="demo-eval-bar">
              <div className="demo-eval-fill" />
            </div>
            <div className="demo-sf-lines">
              <span className="sf-tag-green">1→2→3 Você · Rival · Você</span>
              <span className="sf-tag-red demo-red-pulse">?? Pior (seta vermelha)</span>
            </div>
          </div>
        </div>
      );

    case 'history-sandbox':
      return (
        <div className="help-demo-stage" aria-hidden="true">
          <div className="demo-sandbox-stage">
            <div className="demo-sandbox-frame">
              <span className="demo-sandbox-badge">🧪 MODO TESTE</span>
              <span className="demo-sandbox-keys">◀ ▶</span>
            </div>
            <div className="demo-caption-col">
              <span className="demo-pill-sm">💾 localStorage</span>
              <small>PGN · FEN · Não salva</small>
            </div>
          </div>
        </div>
      );

    case 'offline-bot-solo':
      return (
        <div className="help-demo-stage" aria-hidden="true">
          <div className="demo-offline-stage">
            <div className="demo-phone-180">
              <div className="demo-180-row top">
                <span className="demo-flip-piece">♜</span>
                <span className="demo-flip-piece">♚</span>
              </div>
              <div className="demo-180-row bot">
                <span>♖</span>
                <span>♔</span>
              </div>
            </div>
            <div className="demo-caption-col">
              <span className="demo-step-pill">🙃 Rival 180°</span>
              <span className="demo-bot-chip">🤖 Bot Coach 🧠</span>
            </div>
          </div>
        </div>
      );

    case 'training-arena-assist':
      return (
        <div className="help-demo-stage" aria-hidden="true">
          <div className="demo-seats-row">
            <div className="demo-caption-col">
              <span className="demo-step-pill">📅 Lichess + 👽 Alien</span>
              <span className="demo-bot-chip">♞ Smothered Mate</span>
            </div>
            <div className="demo-caption-col">
              <span className="demo-ready-badge d1">🤝 Eval 2/2</span>
              <span className="demo-big-x-mini">🔴 Pior Lance</span>
            </div>
          </div>
        </div>
      );

    case 'themes-sounds-pwa':
    default:
      return (
        <div className="help-demo-stage" aria-hidden="true">
          <div className="demo-themes-stage">
            <div className="demo-swatches">
              <span className="demo-swatch sw-wood" title="Madeira" />
              <span className="demo-swatch sw-glass" title="Apple Glass" />
              <span className="demo-swatch sw-cb" title="Daltonismo" />
            </div>
            <div className="demo-eq-bars">
              <i className="eq1" />
              <i className="eq2" />
              <i className="eq3" />
              <i className="eq4" />
            </div>
            <span className="demo-pill-sm">📲 App PWA</span>
          </div>
        </div>
      );
  }
};

export const HelpModal: React.FC<HelpModalProps> = ({ onClose }) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<HelpCategoryId>('all');

  const results = useMemo(() => searchHelpTopics(query, category), [query, category]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-xl help-modal-shell" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 style={{ margin: 0 }}>
              <BiIcon name="question-circle" fill /> Guia Visual — EleitoChess
            </h2>
            <small className="muted-text">
              Tudo o que o jogo faz explicado visualmente · pesquise por palavra-chave ou sinônimo
            </small>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            <BiIcon name="x-lg" />
          </button>
        </div>

        <div className="modal-body stack-md">
          {/* Instant Keyword + Synonym Search Bar */}
          <div className="help-search-panel stack-xs">
            <div className="help-search-input-wrap">
              <span className="help-search-icon" aria-hidden="true">
                <BiIcon name="search" />
              </span>
              <input
                type="search"
                className="help-search-input"
                placeholder="Pesquisar... ex: apagar setas, 180°, qr code, modo teste, lag, onde fica salvo, roque..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoFocus
              />
              {query && (
                <button
                  type="button"
                  className="help-search-clear"
                  onClick={() => setQuery('')}
                  aria-label="Limpar pesquisa"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Quick Search Chips */}
            <div className="help-quick-chips">
              {QUICK_SEARCH_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  className={`help-quick-chip ${
                    query.trim().toLowerCase() === chip.query ? 'active' : ''
                  }`}
                  onClick={() => {
                    setCategory('all');
                    setQuery((cur) => (cur === chip.query ? '' : chip.query));
                  }}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {/* Category Tabs */}
            <div className="help-cat-tabs">
              {HELP_CATEGORIES.map((cat) => {
                const count =
                  cat.id === 'all'
                    ? HELP_TOPICS.length
                    : HELP_TOPICS.filter((t) => t.category === cat.id).length;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    className={`help-cat-btn ${category === cat.id ? 'active' : ''}`}
                    onClick={() => setCategory(cat.id)}
                  >
                    {cat.label} <span className="help-cat-count">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {query.trim() && (
            <div className="help-search-status">
              <span>
                Mostrando <strong>{results.length}</strong>{' '}
                {results.length === 1 ? 'tópico' : 'tópicos'} para{' '}
                <strong>&ldquo;{query.trim()}&rdquo;</strong>
              </span>
              {category !== 'all' && (
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={() => setCategory('all')}
                >
                  Buscar em todas as categorias
                </button>
              )}
            </div>
          )}

          {results.length === 0 ? (
            <div className="empty-state stack-sm">
              <span className="empty-icon">🔎</span>
              <strong>Nenhum tópico encontrado para &ldquo;{query}&rdquo;.</strong>
              <p className="muted-text text-sm">
                Tente palavras como <em>setas, relógio, stockfish, qr code, 180°, modo teste,
                espectador, som</em> ou clique abaixo para ver tudo.
              </p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setQuery('');
                  setCategory('all');
                }}
              >
                Mostrar todos os {HELP_TOPICS.length} tópicos
              </button>
            </div>
          ) : (
            <div className="help-grid">
              {results.map(({ topic, matchedViaSynonym }) => (
                <article key={topic.id} className="help-card help-visual-card">
                  <HelpDemoVisual topicId={topic.id} />

                  <div className="help-card-badges">
                    <span className="help-topic-badge">{topic.badge}</span>
                    {matchedViaSynonym && query.trim() && (
                      <span className="help-syn-badge">≈ sinônimo</span>
                    )}
                  </div>

                  <h3>{topic.title}</h3>
                  <p className="help-summary">{topic.summary}</p>
                  <ul className="help-bullets">
                    {topic.bullets.map((b, idx) => (
                      <li key={idx}>{b}</li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          )}

          <div className="modal-footer">
            <button type="button" className="btn btn-primary btn-lg" onClick={onClose}>
              Entendi, bora jogar!
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
