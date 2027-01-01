import { describe, expect, it } from 'vitest';
import {
  addOrReconnectClient,
  applyPlayerMove,
  checkClockTimeout,
  createRoomState,
  disconnectClient,
  giveTimeToOpponent,
  MAX_ROOM_CAPACITY,
  MAX_TIME_GIFTS_PER_MATCH,
  offerOrAcceptDraw,
  placeSpectatorBet,
  requestRematch,
  resignMatch,
  setSeatReady,
  setSpectatorCheer,
  sitOnChair,
  standFromChair,
  TIME_GIFT_COOLDOWN_MS,
  TIME_GIFT_MS,
  toggleAssistedTraining,
  toPublicRoomState,
  updateRoomConfig,
  updateSeatLatency,
} from '../src/index.js';

describe('roomReducer', () => {
  it('places newcomers in the spectator stands and never seats them automatically', () => {
    const state = createRoomState('mesa-1', 'Mesa dos Amigos', 1000);
    const res = addOrReconnectClient(state, 'c1', 'Elliton', 'hash-1');
    expect(res.seat).toBeNull();
    expect(state.seats.w).toBeNull();
    expect(state.seats.b).toBeNull();
    expect(state.spectators['c1']?.name).toBe('Elliton');
  });

  it('handles sitting, standing, occupied chair rejection, and token reconnection during active game', () => {
    const state = createRoomState('mesa-1', 'Mesa', 1000);
    addOrReconnectClient(state, 'c1', 'Elliton', 'hash-1');
    addOrReconnectClient(state, 'c2', 'Guilherme', 'hash-2');

    expect(sitOnChair(state, 'c1', 'Elliton', 'hash-1', 'w').ok).toBe(true);
    expect(sitOnChair(state, 'c2', 'Guilherme', 'hash-2', 'w').ok).toBe(false);
    expect(sitOnChair(state, 'c2', 'Guilherme', 'hash-2', 'b').ok).toBe(true);

    // Stand up and sit back down
    expect(standFromChair(state, 'c2').ok).toBe(true);
    expect(state.seats.b).toBeNull();
    expect(state.spectators['c2']).toBeDefined();
    expect(sitOnChair(state, 'c2', 'Guilherme', 'hash-2', 'b').ok).toBe(true);

    // Start match
    setSeatReady(state, 'c1', true, 2000);
    setSeatReady(state, 'c2', true, 2100);
    expect(state.status).toBe('playing');

    // Disconnect c1 mid-game -> seat stays reserved
    disconnectClient(state, 'c1');
    expect(state.seats.w).not.toBeNull();
    expect(state.seats.w?.connected).toBe(false);

    // Reconnect with new socket clientId but same tokenHash -> reclaims White seat!
    const recon = addOrReconnectClient(state, 'c1-new', 'Elliton', 'hash-1');
    expect(recon.seat).toBe('w');
    expect(state.seats.w?.clientId).toBe('c1-new');
    expect(state.seats.w?.connected).toBe(true);
  });

  it('starts only when both players are ready and resets ready state on config change', () => {
    const state = createRoomState('mesa-2', 'Mesa', 1000);
    addOrReconnectClient(state, 'w1', 'Ana', 'hw');
    addOrReconnectClient(state, 'b1', 'Beto', 'hb');
    addOrReconnectClient(state, 's1', 'Spec', 'hs');

    sitOnChair(state, 'w1', 'Ana', 'hw', 'w');
    sitOnChair(state, 'b1', 'Beto', 'hb', 'b');

    // Only White ready -> does not start
    const r1 = setSeatReady(state, 'w1', true, 2000);
    expect(r1.ok).toBe(true);
    expect(r1.started).toBe(false);
    expect(state.status).toBe('lobby');

    // Spectator cannot change config when players are seated
    expect(
      updateRoomConfig(state, 's1', {
        timeControl: { initialMs: 30_000, incrementMs: 30_000, unlimited: false },
      }).ok
    ).toBe(false);

    // Seated player changes config -> resets White's ready back to false!
    const cfg = updateRoomConfig(state, 'b1', {
      timeControl: { initialMs: 30_000, incrementMs: 30_000, unlimited: false },
      modeId: 'all-queens',
    });
    expect(cfg.ok).toBe(true);
    expect(state.seats.w?.ready).toBe(false);
    expect(state.seats.b?.ready).toBe(false);
    expect(state.config.modeId).toBe('all-queens');

    // Both ready -> starts!
    expect(setSeatReady(state, 'w1', true, 3000).started).toBe(false);
    expect(setSeatReady(state, 'b1', true, 3100).started).toBe(true);
    expect(state.status).toBe('playing');
    expect(state.clock.running).toBe(true);
    expect(state.clock.turnStartedAt).toBe(3100);
  });

  it('enforces turn order, blocks spectators from moving, updates clock with increment, and detects timeout', () => {
    const state = createRoomState('mesa-3', 'Mesa', 1000);
    addOrReconnectClient(state, 'w1', 'W', 'hw');
    addOrReconnectClient(state, 'b1', 'B', 'hb');
    addOrReconnectClient(state, 's1', 'S', 'hs');
    sitOnChair(state, 'w1', 'W', 'hw', 'w');
    sitOnChair(state, 'b1', 'B', 'hb', 'b');
    updateRoomConfig(state, 'w1', {
      timeControl: { initialMs: 10_000, incrementMs: 2_000, unlimited: false },
    });
    setSeatReady(state, 'w1', true, 5000);
    setSeatReady(state, 'b1', true, 5000);

    // Spectator move rejected
    expect(applyPlayerMove(state, 's1', 'e2', 'e4', undefined, 6000).ok).toBe(false);
    // Out-of-turn move rejected
    expect(applyPlayerMove(state, 'b1', 'e7', 'e5', undefined, 6000).ok).toBe(false);

    // White moves after 3 seconds -> 10_000 - 3_000 + 2_000 = 9_000ms
    const m1 = applyPlayerMove(state, 'w1', 'e2', 'e4', undefined, 8000);
    expect(m1.ok).toBe(true);
    expect(state.clock.whiteMs).toBe(9_000);
    expect(state.turn).toBe('b');

    // Black runs out of time after 11 seconds (8000 + 11000 = 19000)
    const timedOut = checkClockTimeout(state, 19_000);
    expect(timedOut).toBe(true);
    expect(state.status).toBe('finished');
    expect(state.result?.winner).toBe('w');
    expect(state.result?.reason).toBe('timeout');
  });

  it('supports resign, mutual draw agreement, and rematch with optional side swap', () => {
    const state = createRoomState('mesa-4', 'Mesa', 1000);
    addOrReconnectClient(state, 'w1', 'Ana', 'hw');
    addOrReconnectClient(state, 'b1', 'Beto', 'hb');
    sitOnChair(state, 'w1', 'Ana', 'hw', 'w');
    sitOnChair(state, 'b1', 'Beto', 'hb', 'b');
    setSeatReady(state, 'w1', true, 2000);
    setSeatReady(state, 'b1', true, 2000);

    // White offers draw, White trying again does not accept own draw
    expect(offerOrAcceptDraw(state, 'w1', 3000)).toEqual({ ok: true, accepted: false });
    expect(offerOrAcceptDraw(state, 'w1', 3100)).toEqual({ ok: true, accepted: false });
    expect(state.status).toBe('playing');

    // Black accepts draw
    expect(offerOrAcceptDraw(state, 'b1', 3200)).toEqual({ ok: true, accepted: true });
    expect(state.status).toBe('finished');
    expect(state.result?.winner).toBe('draw');
    expect(state.result?.reason).toBe('draw-agreement');

    // Rematch with side swap
    expect(requestRematch(state, 'w1', true, 4000)).toEqual({ ok: true, started: false });
    expect(requestRematch(state, 'b1', true, 4100)).toEqual({ ok: true, started: true });
    expect(state.status).toBe('playing');
    // Sides swapped: Beto is now White, Ana is Black
    expect(state.seats.w?.clientId).toBe('b1');
    expect(state.seats.b?.clientId).toBe('w1');

    // New White (b1) resigns -> Ana (Black) wins
    expect(resignMatch(state, 'b1', 5000).ok).toBe(true);
    expect(state.result?.winner).toBe('b');
    expect(state.result?.reason).toBe('resign');
  });

  it('manages spectator cheering/betting rules, blocks seated players, closes after ply 4, and settles payouts on win & draw', () => {
    const state = createRoomState('mesa-5', 'Mesa', 1000);
    addOrReconnectClient(state, 'w1', 'W', 'hw');
    addOrReconnectClient(state, 'b1', 'B', 'hb');
    addOrReconnectClient(state, 's1', 'Spec1', 'hs1');
    addOrReconnectClient(state, 's2', 'Spec2', 'hs2');
    addOrReconnectClient(state, 's3', 'Spec3', 'hs3');
    sitOnChair(state, 'w1', 'W', 'hw', 'w');
    sitOnChair(state, 'b1', 'B', 'hb', 'b');

    // Seated player cannot bet
    expect(placeSpectatorBet(state, 'w1', 'w', 100).ok).toBe(false);

    // Spectators bet in lobby
    expect(placeSpectatorBet(state, 's1', 'w', 200).ok).toBe(true);
    expect(placeSpectatorBet(state, 's2', 'b', 300).ok).toBe(true);
    expect(setSpectatorCheer(state, 's3', 'w').ok).toBe(true);

    // Start match and play 4 plies (2 full moves)
    setSeatReady(state, 'w1', true, 2000);
    setSeatReady(state, 'b1', true, 2000);
    applyPlayerMove(state, 'w1', 'e2', 'e4', undefined, 2100);
    applyPlayerMove(state, 'b1', 'e7', 'e5', undefined, 2200);
    applyPlayerMove(state, 'w1', 'g1', 'f3', undefined, 2300);
    // Still ply 3 (< 4) -> s3 can still bet!
    expect(placeSpectatorBet(state, 's3', 'w', 100).ok).toBe(true);
    applyPlayerMove(state, 'b1', 'b8', 'c6', undefined, 2400);
    // Now ply 4 -> bets are closed!
    expect(placeSpectatorBet(state, 's3', 'b', 50).ok).toBe(false);

    // White wins by Black resigning -> totalPool = 600, whitePool = 300
    // s1 staked 200 -> payout 400 (+200 net); s3 staked 100 -> payout 200 (+100 net); s2 -> 0 (-300 net)
    resignMatch(state, 'b1', 3000);
    const pub = toPublicRoomState(state, 3000);
    expect(pub.bets).toEqual([]);
    expect(pub.lastSettlements).toEqual(
      expect.arrayContaining([
        { clientId: 's1', side: 'w', staked: 200, payout: 400, net: 200 },
        { clientId: 's2', side: 'b', staked: 300, payout: 0, net: -300 },
        { clientId: 's3', side: 'w', staked: 100, payout: 200, net: 100 },
      ])
    );

    // Rematch -> bet only on White, finish in draw -> full refund (net 0)
    requestRematch(state, 'w1', false, 4000);
    requestRematch(state, 'b1', false, 4100);
    expect(placeSpectatorBet(state, 's1', 'w', 100).ok).toBe(true);
    offerOrAcceptDraw(state, 'w1', 4200);
    offerOrAcceptDraw(state, 'b1', 4300);
    expect(state.lastSettlements).toEqual([
      { clientId: 's1', side: 'w', staked: 100, payout: 100, net: 0 },
    ]);

    // Rematch -> sole bettor on winning side gets 1.5x house bonus
    requestRematch(state, 'w1', false, 5000);
    requestRematch(state, 'b1', false, 5100);
    expect(placeSpectatorBet(state, 's1', 'w', 200).ok).toBe(true);
    resignMatch(state, 'b1', 5200);
    expect(state.lastSettlements).toEqual([
      { clientId: 's1', side: 'w', staked: 200, payout: 300, net: 100 },
    ]);
  });

  it('enforces max 6 people per room (2 playing + 4 spectators), allows seat reconnect, and tracks seat latency', () => {
    const state = createRoomState('mesa-6', 'Mesa Cheia', 1000);
    expect(MAX_ROOM_CAPACITY).toBe(6);

    // 2 players sit and start
    expect(addOrReconnectClient(state, 'p1', 'P1', 'hp1').ok).toBe(true);
    expect(addOrReconnectClient(state, 'p2', 'P2', 'hp2').ok).toBe(true);
    sitOnChair(state, 'p1', 'P1', 'hp1', 'w');
    sitOnChair(state, 'p2', 'P2', 'hp2', 'b');
    setSeatReady(state, 'p1', true, 1500);
    setSeatReady(state, 'p2', true, 1500);

    // 4 spectators join smoothly (total = 6)
    for (let i = 1; i <= 4; i++) {
      const r = addOrReconnectClient(state, `s${i}`, `Spec${i}`, `hs${i}`);
      expect(r.ok).toBe(true);
      expect(r.seat).toBeNull();
    }

    // 7th person is rejected because room is full (2 playing + 4 spectators = 6)
    const seventh = addOrReconnectClient(state, 's5', 'Extra', 'hs5');
    expect(seventh.ok).toBe(false);
    expect(seventh.error).toContain('lotada');

    // Latecomer spectator cannot sit during active game
    expect(sitOnChair(state, 's1', 'Spec1', 'hs1', 'w').ok).toBe(false);

    // Seated player disconnects on 4G and reconnects even when room is at 6/6!
    disconnectClient(state, 'p1');
    expect(state.seats.w?.connected).toBe(false);
    const recon = addOrReconnectClient(state, 'p1-re', 'P1', 'hp1');
    expect(recon.ok).toBe(true);
    expect(recon.seat).toBe('w');

    // Update latency for seated players
    expect(updateSeatLatency(state, 'p1-re', 48)).toBe(true);
    expect(updateSeatLatency(state, 'p2', 185)).toBe(true);
    expect(updateSeatLatency(state, 's1', 30)).toBe(false); // spectators ignored
    const pub = toPublicRoomState(state, 2000);
    expect(pub.seats.w?.latencyMs).toBe(48);
    expect(pub.seats.b?.latencyMs).toBe(185);
  });

  it('supports optional Rei da Mesa (OFF by default) queue rotation and +15s time gift safe lock', () => {
    const state = createRoomState('mesa-7', 'Mesa Rei', 1000);
    expect(state.config.kingOfTable).toBe(false);

    addOrReconnectClient(state, 'p1', 'Ana', 'h1');
    addOrReconnectClient(state, 'p2', 'Beto', 'h2');
    addOrReconnectClient(state, 's1', 'Carlos', 'h3');
    addOrReconnectClient(state, 's2', 'Duda', 'h4');

    sitOnChair(state, 'p1', 'Ana', 'h1', 'w');
    sitOnChair(state, 'p2', 'Beto', 'h2', 'b');
    updateRoomConfig(state, 'p1', {
      kingOfTable: true,
      timeControl: { initialMs: 60_000, incrementMs: 0, unlimited: false },
    });
    expect(state.config.kingOfTable).toBe(true);

    setSeatReady(state, 'p1', true, 2000);
    setSeatReady(state, 'p2', true, 2000);

    // Give +15s to opponent works
    const g1 = giveTimeToOpponent(state, 'p1', 3000);
    expect(g1.ok).toBe(true);
    expect(state.clock.blackMs).toBe(60_000 + TIME_GIFT_MS);

    // Safe lock blocks immediate double-tap within cooldown
    const gFast = giveTimeToOpponent(state, 'p1', 4000);
    expect(gFast.ok).toBe(false);

    // After cooldown, up to MAX_TIME_GIFTS_PER_MATCH allowed, then blocked
    let t = 3000;
    for (let i = 1; i < MAX_TIME_GIFTS_PER_MATCH; i++) {
      t += TIME_GIFT_COOLDOWN_MS + 100;
      expect(giveTimeToOpponent(state, 'p1', t).ok).toBe(true);
    }
    t += TIME_GIFT_COOLDOWN_MS + 100;
    expect(giveTimeToOpponent(state, 'p1', t).ok).toBe(false);

    // Black resigns -> White (Ana) stays, Beto moves to spectator queue, Carlos (1st spectator) takes Black seat!
    resignMatch(state, 'p2', t + 500);
    expect(state.seats.w?.clientId).toBe('p1');
    expect(state.seats.b?.clientId).toBe('s1');
    expect(state.seats.b?.name).toBe('Carlos');
    expect(state.spectators['p2']?.name).toBe('Beto');
    expect(Object.keys(state.spectators)).toEqual(['s2', 'p2']);

    // Mutual Assisted Training (Eval + Worst Move): only activates when BOTH approve!
    const state2 = createRoomState('mesa-8', 'Treino', 1000);
    addOrReconnectClient(state2, 'a', 'A', 'ha');
    addOrReconnectClient(state2, 'b', 'B', 'hb');
    sitOnChair(state2, 'a', 'A', 'ha', 'w');
    sitOnChair(state2, 'b', 'B', 'hb', 'b');
    expect(toPublicRoomState(state2, 1000).assistActive).toBe(false);
    expect(toggleAssistedTraining(state2, 'a', true)).toEqual({ ok: true, active: false });
    expect(toggleAssistedTraining(state2, 'b', true)).toEqual({ ok: true, active: true });
    expect(toPublicRoomState(state2, 1000).assistActive).toBe(true);
    // Either player disabling turns it off immediately for both
    expect(toggleAssistedTraining(state2, 'a', false)).toEqual({ ok: true, active: false });
    expect(toPublicRoomState(state2, 1000).assistActive).toBe(false);
  });

  it('supports Squad 3v3 Relay (6 players alternating turns) with 15s per-move shot clock & disconnect failover', () => {
    const state = createRoomState('sq3v3', 'Squad 3v3', 1000);
    // 6 players join the room
    const ids = ['w1', 'w2', 'w3', 'b1', 'b2', 'b3'];
    for (const id of ids) {
      expect(addOrReconnectClient(state, id, id.toUpperCase(), `tok-${id}`).ok).toBe(true);
    }
    // 7th person blocked (room max 6)
    expect(addOrReconnectClient(state, 'extra', 'Extra', 'tok-x').ok).toBe(false);

    // Enable Squad Relay + 15s per-move shot clock
    expect(
      updateRoomConfig(state, 'w1', {
        teamRelay: true,
        timeControl: { initialMs: 15_000, incrementMs: 0, unlimited: false, perMove: true },
      }).ok
    ).toBe(true);

    // 3 players sit on White, 3 on Black
    expect(sitOnChair(state, 'w1', 'W1', 'tok-w1', 'w').ok).toBe(true);
    expect(sitOnChair(state, 'w2', 'W2', 'tok-w2', 'w').ok).toBe(true);
    expect(sitOnChair(state, 'w3', 'W3', 'tok-w3', 'w').ok).toBe(true);
    expect(sitOnChair(state, 'b1', 'B1', 'tok-b1', 'b').ok).toBe(true);
    expect(sitOnChair(state, 'b2', 'B2', 'tok-b2', 'b').ok).toBe(true);
    expect(sitOnChair(state, 'b3', 'B3', 'tok-b3', 'b').ok).toBe(true);

    // Match only starts when all 6 seated players click Ready!
    for (let i = 0; i < 5; i++) {
      expect(setSeatReady(state, ids[i], true, 2000).started).toBe(false);
    }
    expect(setSeatReady(state, 'b3', true, 2000).started).toBe(true);
    expect(state.status).toBe('playing');

    // Move 1 (White): ONLY w1 can play; w2 is blocked!
    expect(toPublicRoomState(state, 2100).activeTurnClientId).toBe('w1');
    expect(applyPlayerMove(state, 'w2', 'e2', 'e4', undefined, 2500).ok).toBe(false);
    expect(applyPlayerMove(state, 'w1', 'e2', 'e4', undefined, 8000).ok).toBe(true);
    // Shot clock resets back to 15_000ms after the move!
    expect(state.clock.whiteMs).toBe(15_000);
    expect(state.clock.blackMs).toBe(15_000);

    // Move 1 (Black): ONLY b1 can play; b2 is blocked!
    expect(toPublicRoomState(state, 8100).activeTurnClientId).toBe('b1');
    expect(applyPlayerMove(state, 'b2', 'e7', 'e5', undefined, 8200).ok).toBe(false);
    expect(applyPlayerMove(state, 'b1', 'e7', 'e5', undefined, 10_000).ok).toBe(true);

    // Move 2 (White): rotated to w2! w1 is now blocked!
    expect(toPublicRoomState(state, 10_100).activeTurnClientId).toBe('w2');
    expect(applyPlayerMove(state, 'w1', 'g1', 'f3', undefined, 10_200).ok).toBe(false);
    // If w2 disconnects, relay automatically skips to w3 so the match NEVER freezes!
    disconnectClient(state, 'w2');
    expect(toPublicRoomState(state, 10_300).activeTurnClientId).toBe('w3');
    expect(applyPlayerMove(state, 'w3', 'g1', 'f3', undefined, 11_000).ok).toBe(true);

    // Move 2 (Black): rotated to b2!
    expect(toPublicRoomState(state, 11_100).activeTurnClientId).toBe('b2');
    expect(applyPlayerMove(state, 'b2', 'b8', 'c6', undefined, 12_000).ok).toBe(true);

    // Move 3 (White): cycles back to w1 (skipping disconnected w2)!
    expect(toPublicRoomState(state, 12_100).activeTurnClientId).toBe('w1');
  });
});
