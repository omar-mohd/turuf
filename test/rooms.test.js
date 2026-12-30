import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { io } from 'socket.io-client';
import { DECK } from '../src/engine/index.js';
import { Room, cleanName } from '../server/rooms.js';
import { createIce } from '../server/ice.js';
import { createApp } from '../server/app.js';

const FAST = { choose: 1, announce: 1, play: 1, afterTuruf: 1 };
const codeOf = (fn) => { try { fn(); } catch (e) { return e.code; } return null; };
const room4 = () => new Room('TEST2', { players: 4, roundsToWin: 2 }, { pace: FAST });

describe('a table', () => {
  let room;
  beforeEach(() => { room = room4(); });
  afterEach(() => room.close());

  it('cleans nicknames and keeps them different', () => {
    expect(cleanName('  Om\u202e\nar  ')).toBe('Om ar');
    expect(codeOf(() => cleanName('   '))).toBe('name');
    expect([...cleanName('x'.repeat(50))]).toHaveLength(14);
    room.join('Ali'); room.join('ali');
    expect(room.seats[2].name).toBe('ali 2');
  });

  it('seats the first two friends as teammates, and refuses a fifth player', () => {
    ['A', 'B', 'C', 'D'].forEach((n) => room.join(n));
    expect(room.seats.map((s) => s.name)).toEqual(['A', 'C', 'B', 'D']);
    expect(codeOf(() => room.join('E'))).toBe('full');
  });

  it('a full table that has not started gives an away player\'s seat to a newcomer, but never the host\'s', () => {
    const duo = new Room('DUO', { players: 2, roundsToWin: 2 });
    const a = duo.join('A');
    const b = duo.join('B');
    duo.setConnected(a, false);
    expect(codeOf(() => duo.join('C'))).toBe('full');
    duo.setConnected(b, false);
    duo.join('B');
    expect(duo.seats.map((s) => s.name)).toEqual(['A', 'B']);
    expect(codeOf(() => duo.seatOf(b))).toBe('seat');
  });

  it('only the host starts, with a friend, and bots fill the empty seats', () => {
    const a = room.join('A');
    expect(codeOf(() => room.start(a))).toBe('players');
    const b = room.join('B');
    expect(codeOf(() => room.start(b))).toBe('host');
    room.start(a);
    expect(room.seats.map((s) => Boolean(s.bot))).toEqual([false, true, false, true]);
    expect(codeOf(() => room.join('C'))).toBe('started');
    expect(codeOf(() => room.sit(a, 1))).toBe('started');
  });

  it('anyone can move to an empty seat; only the host can swap', () => {
    const a = room.join('A');
    const b = room.join('B');
    room.sit(b, 1);
    expect(room.seatOf(b)).toBe(1);
    expect(codeOf(() => room.sit(b, 0))).toBe('seat');
    expect(codeOf(() => room.sit(b, 9))).toBe('seat');
    room.sit(a, 1);
    expect([room.seatOf(a), room.seatOf(b)]).toEqual([1, 0]);
  });

  it('passes hosting on while the creator is away', () => {
    const a = room.join('A');
    const b = room.join('B');
    room.setConnected(a, false);
    expect(room.hostSeat()).toBe(room.seatOf(b));
    room.setConnected(a, true);
    expect(room.hostSeat()).toBe(room.seatOf(a));
  });

  it('a bot stands in only for someone away, and they get the same cards back', () => {
    const a = room.join('A');
    const b = room.join('B');
    room.start(a);
    const seat = room.seatOf(b);
    expect(codeOf(() => room.standIn(a, seat))).toBe('seat');
    expect(codeOf(() => room.standIn(a, 1))).toBe('seat');
    const hand = room.stateFor(b).view.hand;
    room.setConnected(b, false);
    room.standIn(a, seat);
    expect(room.stateFor(a).seats[seat]).toMatchObject({ away: true, standIn: true });
    room.setConnected(b, true);
    expect(room.stateFor(b)).toMatchObject({ you: seat, view: { hand } });
    expect(room.seats[seat].standIn).toBe(false);
  });

  it('state holds no key and no hidden card', () => {
    const tokens = ['A', 'B', 'C', 'D'].map((n) => room.join(n));
    room.start(tokens[0]);
    for (const t of tokens) {
      const state = room.stateFor(t);
      const text = JSON.stringify(state);
      for (const k of tokens) expect(text).not.toContain(k);
      for (const c of DECK) if (!state.view.hand.includes(c)) expect(text).not.toContain(`"${c}"`);
    }
    expect(codeOf(() => room.stateFor('nope'))).toBe('seat');
    expect(codeOf(() => room.stateFor(undefined))).toBe('seat');
  });
});

describe('over the network', () => {
  let app;
  let url;
  let clients;
  const start = async (options) => {
    app = createApp({ pace: FAST, actionsPerSecond: 1000, ...options });
    await new Promise((r) => { app.http.listen(0, '127.0.0.1', r); });
    url = `http://127.0.0.1:${app.http.address().port}`;
    clients = [];
  };
  beforeEach(() => start());
  afterEach(async () => { clients.forEach((c) => c.close()); await app.close(); });

  const client = () => {
    const c = io(url, { forceNew: true, transports: ['websocket'], reconnection: false });
    c.on('state', (s) => { c.state = s; c.watch?.(s); });
    c.ask = (event, data = {}) => c.timeout(3000).emitWithAck(event, data);
    clients.push(c);
    return c;
  };
  const until = async (test) => {
    for (let i = 0; i < 400; i++) { if (test()) return; await new Promise((r) => { setTimeout(r, 5); }); }
    throw new Error('timed out');
  };

  it.each([[2, 2], [4, 3], [4, 4]])('%i seats, %i people: a whole match plays out with every hand private', async (players, people) => {
    const cs = Array.from({ length: people }, client);
    const { code } = await cs[0].ask('create', { name: 'P0', players, roundsToWin: 2 });
    for (let i = 1; i < people; i++) expect(await cs[i].ask('join', { code: code.toLowerCase(), name: `P${i}` })).toMatchObject({ ok: true });
    const leaks = [];
    cs.forEach((c) => {
      c.watch = ({ view, you }) => {
        if (!view) return;
        const open = new Set([...view.hand, ...view.trick.map((p) => p.card), ...view.history.flatMap((t) => t.plays.map((p) => p.card))]);
        const text = JSON.stringify(c.state);
        for (const card of DECK) if (!open.has(card) && text.includes(`"${card}"`)) leaks.push(card);
        if (view.turn === you) c.emit(view.phase === 'choosing' ? 'choose' : 'play', { suit: 'H', card: view.legal[0] });
        if (view.phase === 'roundOver') c.emit('next');
      };
    });
    expect(await cs[0].ask('start')).toEqual({ ok: true });
    await until(() => cs.every((c) => c.state?.view?.phase === 'matchOver'));
    expect(leaks).toEqual([]);
    expect(new Set(cs.map((c) => c.state.view.matchWinner)).size).toBe(1);
    expect(await cs[1].ask('again')).toEqual({ ok: true });
  });

  it('refuses moves out of turn, cards not held, made-up seats and junk', async () => {
    const [a, b, stranger] = [client(), client(), client()];
    const { code } = await a.ask('create', { name: 'A', players: 2, roundsToWin: 2 });
    await b.ask('join', { code, name: 'B' });
    await a.ask('start');
    await until(() => a.state?.view && b.state?.view);
    const [chooser, other] = a.state.view.turn === a.state.you ? [a, b] : [b, a];
    expect((await other.ask('choose', { suit: 'S' })).error).toBe('turn');
    expect((await chooser.ask('choose', { suit: 'X' })).error).toBe('suit');
    await chooser.ask('choose', { suit: 'S' });
    await until(() => chooser.state.view.phase === 'playing' && other.state.view.hand.length === 26);
    expect((await other.ask('play', { card: other.state.view.hand[0] })).error).toBe('turn');
    expect((await chooser.ask('play', { card: other.state.view.hand[0] })).error).toBe('card');
    const card = chooser.state.view.legal[0];
    const twice = await Promise.all([chooser.ask('play', { card }), chooser.ask('play', { card })]);
    expect(twice.map((r) => r.error)).toEqual([undefined, 'turn']);
    expect((await stranger.ask('play', { card })).error).toBe('seat');
    expect((await stranger.ask('resume', { code, token: 'guess' })).error).toBe('seat');
    expect((await stranger.ask('join', { code, name: 'C' })).error).toBe('started');
    expect((await stranger.ask('join', { code: 'ZZZZZ', name: 'C' })).error).toBe('room');
    expect((await stranger.ask('create', { name: 'C', players: 3, roundsToWin: 2 })).error).toBe('config');
    expect((await stranger.ask('look', 'junk')).error).toBe('room');
    expect((await stranger.ask('look', { code })).names).toEqual(['A', 'B']);
  });

  it('gives a dropped player their seat and cards back, and the newest screen wins', async () => {
    const [a, b] = [client(), client()];
    const { code } = await a.ask('create', { name: 'A', players: 2, roundsToWin: 2 });
    const { token } = await b.ask('join', { code, name: 'B' });
    await a.ask('start');
    await until(() => b.state?.view);
    const { you, view: { hand } } = b.state;
    b.close();
    await until(() => a.state.seats[you].away);
    const b2 = client();
    expect(await b2.ask('resume', { code, token })).toMatchObject({ ok: true });
    await until(() => b2.state && !a.state.seats[you].away);
    expect(b2.state).toMatchObject({ you, view: { hand } });
    let replaced = false;
    b2.on('replaced', () => { replaced = true; });
    const b3 = client();
    await b3.ask('resume', { code, token });
    await until(() => replaced);
    expect((await b3.ask('resume', { code, token })).ok).toBe(true);
    b2.close();
    await new Promise((r) => { setTimeout(r, 30); });
    expect(a.state.seats[you].away).toBe(false);
  });

  it('limits floods', async () => {
    clients.forEach((x) => x.close());
    await app.close();
    await start({ actionsPerSecond: 8 });
    const c = client();
    const flood = await Promise.all(Array.from({ length: 60 }, () => c.ask('look', { code: 'ZZZZZ' })));
    expect(flood.some((r) => r.error === 'slow')).toBe(true);
  });

  it('starts every mic off, and passes voice introductions only within a table', async () => {
    const [a, b, outsider] = [client(), client(), client()];
    const { code } = await a.ask('create', { name: 'A', players: 2, roundsToWin: 2 });
    const { token } = await b.ask('join', { code, name: 'B' });
    await outsider.ask('create', { name: 'X', players: 2, roundsToWin: 2 });
    await until(() => a.state?.seats[1] && b.state && outsider.state);
    expect(a.state.seats.map((s) => s.mic)).toEqual([false, false]);
    await b.ask('mic', { on: true });
    await until(() => a.state.seats[1].mic);

    const heard = [];
    b.on('signal', (m) => heard.push(m));
    const [va, vb] = a.state.seats.map((s) => s.voice);
    const data = { description: { type: 'offer', sdp: 'v=0', extra: 1 } };
    expect((await a.ask('signal', { to: vb, data })).ok).toBe(true);
    expect((await outsider.ask('signal', { to: vb, data })).error).toBe('voice');
    expect((await a.ask('signal', { to: vb, data: { junk: 1 } })).error).toBe('voice');
    expect((await client().ask('signal', { to: vb, data })).error).toBe('seat');
    expect((await client().ask('ice')).error).toBe('seat');
    expect(heard).toEqual([{ from: va, data: { description: { type: 'offer', sdp: 'v=0' } } }]);

    b.close();
    await until(() => a.state.seats[1].away);
    expect(a.state.seats[1]).toMatchObject({ mic: false, voice: null });
    const b2 = client();
    await b2.ask('resume', { code, token });
    await until(() => a.state.seats[1].voice);
    expect(a.state.seats[1].voice).not.toBe(vb);
    expect(a.state.seats[1].mic).toBe(false);
  });

  it('offers the voice relay only when it is configured, and copes when it is down', async () => {
    const relay = [{ urls: ['turn:relay'], username: 'u', credential: 'c' }];
    let calls = 0;
    const fetcher = async (url, { headers }) => { calls++; expect(headers.Authorization).toBe('Bearer t'); return { ok: true, json: async () => ({ iceServers: relay }) }; };
    const plain = await createIce()();
    expect(JSON.stringify(plain)).not.toContain('turn:');
    const ice = createIce({ keyId: 'k', keyToken: 't', fetcher });
    expect(await ice()).toEqual(relay);
    await ice();
    expect(calls).toBe(1);
    expect(await createIce({ keyId: 'k', keyToken: 't', fetcher: async () => ({ ok: false, status: 500 }) })()).toEqual(plain);
  });

  it('gives a player who left mid-game their seat back', async () => {
    const [a, b] = [client(), client()];
    const { code } = await a.ask('create', { name: 'A', players: 2, roundsToWin: 2 });
    const { token } = await b.ask('join', { code, name: 'B' });
    await a.ask('start');
    await b.ask('leave');
    await until(() => a.state.seats[1].standIn);
    expect((await b.ask('resume', { code, token })).ok).toBe(true);
    await until(() => !a.state.seats[1].standIn);
  });

  it('keeps one waiting table per person, and drops it when the last seat is given up', async () => {
    const a = client();
    for (let i = 0; i < 5; i++) await a.ask('create', { name: 'A', players: 2, roundsToWin: 2 });
    expect(app.rooms.rooms.size).toBe(1);
    await a.ask('leave');
    expect(app.rooms.rooms.size).toBe(0);
  });

  it('gives up a table that never started sooner than a game in progress', () => {
    const [waiting, playing] = [0, 1].map(() => app.rooms.create({ players: 2, roundsToWin: 2 }));
    playing.match = {};
    app.rooms.sweep(2 * 3600e3, Date.now() + 16 * 60e3);
    expect([...app.rooms.rooms.values()]).toEqual([playing]);
    expect(app.rooms.rooms.has(waiting.code)).toBe(false);
  });

  it('clears away tables nobody is at', async () => {
    const a = client();
    await a.ask('create', { name: 'A', players: 2, roundsToWin: 2 });
    app.rooms.sweep(0, Date.now() + 10);
    expect(app.rooms.rooms.size).toBe(1);
    a.close();
    await until(() => [...app.rooms.rooms.values()][0].emptySince !== null);
    app.rooms.sweep(0, Date.now() + 10);
    expect(app.rooms.rooms.size).toBe(0);
  });
});
