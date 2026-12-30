import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { RuleError } from '../src/engine/index.js';
import { createIce } from './ice.js';
import { Rooms, cleanName } from './rooms.js';

const HOUR = 60 * 60 * 1000;

/** Only the two message kinds browsers need to set up audio, with only their expected fields. */
function cleanSignal(data) {
  const { description: d, candidate: c } = data ?? {};
  if (d && ['offer', 'answer'].includes(d.type) && typeof d.sdp === 'string') return { description: { type: d.type, sdp: d.sdp } };
  if (c && typeof c.candidate === 'string') {
    return { candidate: { candidate: c.candidate, sdpMid: c.sdpMid ?? null, sdpMLineIndex: c.sdpMLineIndex ?? null, usernameFragment: c.usernameFragment ?? null } };
  }
  throw new RuleError('voice', 'That is not a voice message.');
}

/** Allows `burst` calls at once, refilling at `perSecond`. */
function limiter(burst, perSecond) {
  let left = burst;
  let last = Date.now();
  const refill = () => {
    const now = Date.now();
    left = Math.min(burst, left + ((now - last) / 1000) * perSecond);
    last = now;
    return left >= 1;
  };
  return { ready: refill, take: () => refill() && Boolean(left--) };
}

export function createApp({ pace, maxRooms, emptyRoomMs = 2 * HOUR, badCodesPerMinute = 600, actionsPerSecond = 8, iceServers = createIce() } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.get('/health', (_, res) => res.send('ok'));
  app.use(express.static(fileURLToPath(new URL('../dist', import.meta.url))));

  const http = createServer(app);
  const io = new Server(http, { maxHttpBufferSize: 16384, serveClient: false });
  const sockets = new Map(); // seat token -> the one socket playing it
  // Shared by everyone, so scanning for open tables is slow however many connections are used.
  const badCodes = limiter(badCodesPerMinute, badCodesPerMinute / 60);

  const send = (room) => {
    for (const seat of room.seats) if (seat?.token) sockets.get(seat.token)?.emit('state', room.stateFor(seat.token));
  };
  const rooms = new Rooms({ onChange: send, maxRooms, ...(pace && { pace }) });
  const sweeper = setInterval(() => rooms.sweep(emptyRoomMs), 5 * 60 * 1000);
  sweeper.unref();

  io.on('connection', (socket) => {
    const allowed = limiter(30, actionsPerSecond);
    const signalsAllowed = limiter(200, 30);
    let here = null; // { room, token }

    const findRoom = (code) => {
      if (!badCodes.ready()) throw new RuleError('slow', 'Too many wrong codes. Wait a minute and try again.');
      try { return rooms.get(code); } catch (e) { badCodes.take(); throw e; }
    };
    const stepAway = () => {
      if (here && sockets.get(here.token) === socket) {
        sockets.delete(here.token);
        try { here.room.setConnected(here.token, false); } catch { /* seat already given up */ }
      }
      here = null;
    };
    const takeSeat = (room, token) => {
      const other = sockets.get(token);
      if (other && other !== socket) { other.emit('replaced'); sockets.delete(token); }
      here = { room, token };
      sockets.set(token, socket);
      room.setConnected(token, true);
      return { code: room.code, token };
    };
    const seated = (act) => (data) => {
      if (!here) throw new RuleError('seat', 'You are not at a table.');
      act(here.room, here.token, data);
    };

    const actions = {
      create({ name, players, roundsToWin }) {
        cleanName(name); // check before making a room
        stepAway();
        const room = rooms.create({ players, roundsToWin });
        return takeSeat(room, room.join(name));
      },
      look({ code }) {
        const room = findRoom(code);
        return {
          code: room.code, players: room.players, started: Boolean(room.match),
          names: room.seats.filter((s) => s?.token).map((s) => s.name), full: room.seats.every(Boolean),
        };
      },
      join({ code, name }) {
        const room = findRoom(code);
        const token = room.join(name);
        stepAway();
        return takeSeat(room, token);
      },
      resume({ code, token }) {
        // Needs the secret key, so it skips the guess limit and never says which part was wrong.
        let room;
        try { room = rooms.get(code); room.seatOf(token); } catch { throw new RuleError('seat', 'That game has ended.'); }
        if (here?.token !== token) stepAway();
        return takeSeat(room, token);
      },
      sit: seated((room, token, { seat }) => room.sit(token, seat)),
      start: seated((room, token) => room.start(token)),
      choose: seated((room, token, { suit }) => room.choose(token, suit)),
      play: seated((room, token, { card }) => room.play(token, card)),
      next: seated((room, token) => room.nextRound(token)),
      again: seated((room, token) => room.again(token)),
      standIn: seated((room, token, { seat }) => room.standIn(token, seat)),
      mic: seated((room, token, { on }) => room.setMic(token, on)),
      signal: seated((room, token, { to, data }) => {
        const route = room.voiceRoute(token, to);
        sockets.get(route.token)?.emit('signal', { from: route.from, data: cleanSignal(data) });
      }),
      async ice() {
        if (!here) throw new RuleError('seat', 'You are not at a table.');
        return { iceServers: await iceServers() };
      },
      leave: seated((room, token) => {
        sockets.delete(token);
        here = null;
        room.leave(token);
      }),
    };

    for (const [name, act] of Object.entries(actions)) {
      socket.on(name, async (data, reply) => {
        const answer = typeof reply === 'function' ? reply : () => {};
        if (!(name === 'signal' ? signalsAllowed : allowed).take()) return answer({ error: 'slow', message: 'Slow down a little.' });
        try {
          return answer({ ok: true, ...(await act(data && typeof data === 'object' ? data : {})) });
        } catch (e) {
          if (e instanceof RuleError) return answer({ error: e.code, message: e.message });
          console.error(name, e);
          return answer({ error: 'server', message: 'Something went wrong. Try again.' });
        }
      });
    }
    socket.on('disconnect', stepAway);
  });

  return {
    http,
    rooms,
    close: () => { clearInterval(sweeper); rooms.close(); return io.close(); },
  };
}
