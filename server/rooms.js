import { randomBytes } from 'node:crypto';
import {
  RuleError, choosePower, createMatch, playCard, secureRandomInt, startNextRound, viewFor,
} from '../src/engine/index.js';
import { botMove } from '../src/bots/index.js';

// Codes avoid letters and digits that look or sound alike.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const BOT_NAMES = ['Zaid', 'Sami', 'Noor', 'Dana'];
const UNSTARTED = 15 * 60 * 1000; // how long a table that never began waits for someone to return
const PACE = { choose: 1300, announce: 1900, play: 750, afterTuruf: 2300 };

const fail = (code, message) => { throw new RuleError(code, message); };

export function cleanName(raw) {
  const name = String(raw ?? '').normalize('NFC').replace(/[\p{C}\s]+/gu, ' ').trim();
  return [...name].slice(0, 14).join('').trim() || fail('name', 'Type a nickname first.');
}

/**
 * One private table. It owns the real match; people only ever get stateFor(their seat).
 * `onChange(room)` runs after every change so the caller can send new state out.
 */
export class Room {
  constructor(code, { players, roundsToWin }, { onChange = () => {}, pace = PACE, randomInt = secureRandomInt } = {}) {
    if (![2, 4].includes(players) || ![2, 3].includes(roundsToWin)) fail('config', 'Those game settings are not available.');
    Object.assign(this, { code, players, roundsToWin, onChange, pace, randomInt });
    this.seats = Array(players).fill(null); // { token, name, connected, standIn, voice, mic } or { bot, name }
    this.hostToken = null;
    this.match = null;
    this.timer = null;
    this.emptySince = Date.now();
  }

  // ---- people

  join(rawName) {
    const cleaned = cleanName(rawName);
    if (this.match) fail('started', 'That game has already started.');
    const seat = this.openSeat();
    if (seat === undefined) fail('full', 'That table is full.');
    this.seats[seat] = null;
    const name = this.freeName(cleaned);
    const token = randomBytes(16).toString('hex');
    this.seats[seat] = { token, name, connected: true, standIn: false, voice: null, mic: false };
    this.hostToken ??= token;
    this.changed();
    return token;
  }

  /** Where the next person sits. A full table gives up the seat of someone away, but never the creator's. */
  openSeat() {
    // Fill the seat opposite first, so two friends begin as teammates.
    const order = this.players === 4 ? [0, 2, 1, 3] : [0, 1];
    return order.find((s) => !this.seats[s])
      ?? order.find((s) => !this.seats[s].connected && this.seats[s].token !== this.hostToken);
  }

  freeName(name) {
    const taken = this.seats.map((s) => s?.name.toLowerCase());
    let out = name;
    for (let n = 2; taken.includes(out.toLowerCase()); n++) out = `${name} ${n}`;
    return out;
  }

  seatOf(token) {
    const seat = typeof token === 'string' ? this.seats.findIndex((s) => s?.token === token) : -1;
    return seat < 0 ? fail('seat', 'You no longer have a seat at this table.') : seat;
  }

  /** Marks a person here or away. Coming back takes the seat back from a stand-in bot. */
  setConnected(token, connected) {
    const seat = this.seats[this.seatOf(token)];
    // A fresh voice address per connection tells everyone to drop the old audio link.
    // Microphones always start off.
    seat.voice = connected ? randomBytes(8).toString('hex') : null;
    seat.mic = false;
    seat.connected = connected;
    if (connected) seat.standIn = false;
    this.changed();
  }

  leave(token) {
    const seat = this.seatOf(token);
    if (this.match) Object.assign(this.seats[seat], { connected: false, standIn: true, voice: null, mic: false });
    else this.seats[seat] = null;
    this.changed();
  }

  /** The creator, or while they are away the first person still here. */
  hostSeat() {
    const creator = this.seats.findIndex((s) => s?.token === this.hostToken && s.connected);
    return creator >= 0 ? creator : this.seats.findIndex((s) => s?.connected);
  }

  /** Move to an empty seat. The host may also swap with someone, which picks their teammate. */
  sit(token, to) {
    const from = this.seatOf(token);
    if (this.match) fail('started', 'The game has already started.');
    if (!Number.isInteger(to) || to < 0 || to >= this.players) fail('seat', 'There is no such seat.');
    if (this.seats[to] && from !== this.hostSeat()) fail('seat', 'Someone is sitting there.');
    [this.seats[from], this.seats[to]] = [this.seats[to], this.seats[from]];
    this.changed();
  }

  /** Lets a bot play for someone who is away, until they return. */
  standIn(token, seat) {
    this.seatOf(token);
    const away = this.seats[seat];
    if (!this.match || !away?.token || away.connected) fail('seat', 'That player is still here.');
    away.standIn = true;
    this.changed();
  }

  // ---- voice: the server only introduces browsers to each other; sound never passes through it

  setMic(token, on) {
    this.seats[this.seatOf(token)].mic = on === true;
    this.onChange(this); // not changed(): that would restart a waiting bot's timer
  }

  /** Checks a voice introduction stays inside this table. Returns who it is from and for. */
  voiceRoute(token, to) {
    const from = this.seats[this.seatOf(token)];
    const target = typeof to === 'string' ? this.seats.find((s) => s?.voice === to) : null;
    if (!target || target === from) fail('voice', 'That player is not here.');
    return { from: from.voice, token: target.token };
  }

  // ---- play

  start(token) {
    if (this.seatOf(token) !== this.hostSeat()) fail('host', 'Only the host can start the game.');
    if (this.match) fail('started', 'The game has already started.');
    if (this.seats.filter(Boolean).length < 2) fail('players', 'Wait for a friend to join first.');
    this.seats = this.seats.map((s, i) => s ?? { bot: true, name: this.freeName(BOT_NAMES[i]) });
    this.deal();
  }

  again(token) {
    this.seatOf(token);
    if (this.match?.phase !== 'matchOver') fail('phase', 'The match is not over.');
    this.deal();
  }

  deal() {
    this.match = createMatch({ players: this.players, roundsToWin: this.roundsToWin }, this.randomInt);
    this.changed();
  }

  choose(token, suit) { this.move((m) => choosePower(m, this.seatOf(token), suit)); }
  play(token, card) { this.move((m) => playCard(m, this.seatOf(token), card)); }
  nextRound(token) { this.seatOf(token); this.move((m) => startNextRound(m, this.randomInt)); }

  move(change) {
    if (!this.match) fail('phase', 'The game has not started.');
    this.match = change(this.match);
    this.changed();
  }

  // ---- after every change

  changed() {
    const someoneHere = this.seats.some((s) => s?.connected);
    this.emptySince = someoneHere ? null : (this.emptySince ?? Date.now());
    this.scheduleBot(someoneHere);
    this.onChange(this);
  }

  scheduleBot(someoneHere) {
    clearTimeout(this.timer);
    const m = this.match;
    const seat = m?.turn ?? null;
    if (!someoneHere || seat === null || !(this.seats[seat].bot || this.seats[seat].standIn)) return;
    const wait = m.phase === 'choosing' ? this.pace.choose
      : m.trick.length ? this.pace.play
        : m.history.length ? this.pace.afterTuruf : this.pace.announce;
    this.timer = setTimeout(() => this.move((now) => botMove(now, seat, 'normal', this.randomInt)), wait);
  }

  /** What one person may see: public table facts and their own cards. Never tokens. */
  stateFor(token) {
    const you = this.seatOf(token);
    return {
      code: this.code,
      players: this.players,
      roundsToWin: this.roundsToWin,
      you,
      host: this.hostSeat(),
      seats: this.seats.map((s) => s && { name: s.name, bot: Boolean(s.bot), away: !s.bot && !s.connected, standIn: Boolean(s.standIn), voice: s.voice ?? null, mic: Boolean(s.mic) }),
      view: this.match && viewFor(this.match, you),
    };
  }

  close() { clearTimeout(this.timer); }
}

export class Rooms {
  constructor({ maxRooms = 2000, ...options } = {}) {
    this.rooms = new Map();
    this.maxRooms = maxRooms;
    this.options = options;
  }

  create(config) {
    if (this.rooms.size >= this.maxRooms) fail('busy', 'The server is busy. Try again in a few minutes.');
    let code;
    do code = Array.from({ length: 8 }, () => ALPHABET[secureRandomInt(ALPHABET.length)]).join('');
    while (this.rooms.has(code));
    const room = new Room(code, config, this.options);
    this.rooms.set(code, room);
    return room;
  }

  get(code) {
    return this.rooms.get(String(code ?? '').trim().toUpperCase()) ?? fail('room', 'No game has that code. It may have ended.');
  }

  /** Removes tables nobody has been at for a while. */
  sweep(maxEmptyMs, now = Date.now()) {
    for (const room of this.rooms.values()) {
      const wait = room.match ? maxEmptyMs : Math.min(maxEmptyMs, UNSTARTED);
      if (room.emptySince !== null && now - room.emptySince > wait) this.remove(room);
    }
  }

  remove(room) { room.close(); this.rooms.delete(room.code); }

  close() { this.rooms.forEach((r) => r.close()); this.rooms.clear(); }
}
