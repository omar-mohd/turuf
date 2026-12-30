import { useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';

const COLLECT = 1500;
const KEY = 'turuf-seat-v1'; // { code, token, left }: the private key to this browser's seat
const NAME = 'turuf-name';

const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const write = (key, value) => {
  try { value ? localStorage.setItem(key, JSON.stringify(value)) : localStorage.removeItem(key); } catch { /* optional */ }
};

export const codeInLink = () => (/^#[a-z0-9]{8}$/i.test(location.hash) ? location.hash.slice(1).toUpperCase() : null);
const showInLink = (code) => history.replaceState(null, '', code ? `#${code}` : location.pathname);
export const linkTo = (code) => `${location.origin}${location.pathname}#${code}`;

/** A seat at an online table: connects, keeps the seat through drops, and sends moves. */
export function useRoom() {
  const [state, setState] = useState(null);
  const [status, setStatus] = useState('connecting'); // connecting | online | lost | replaced
  const [collected, setCollected] = useState(null); // how many finished Turufs the screen has cleared
  const seat = useRef(null);

  const socket = useMemo(() => io({ autoConnect: false }), []);
  const ask = async (event, data) => {
    try { return await socket.timeout(8000).emitWithAck(event, data ?? {}); } catch {
      return { error: 'offline', message: 'No answer from the server. Check your connection and try again.' };
    }
  };
  const forget = () => { seat.current = null; write(KEY, null); setState(null); setCollected(null); };

  useEffect(() => {
    const saved = read(KEY);
    // A link to another table wins over a saved seat. After leaving, only that table's link or code brings them back.
    if (saved && (codeInLink() ? codeInLink() === saved.code : !saved.left)) seat.current = saved;
    socket.on('connect', async () => {
      if (seat.current) {
        const answer = await ask('resume', seat.current);
        if (answer.error === 'seat') forget();
      }
      setStatus('online');
    });
    socket.on('state', setState);
    socket.on('disconnect', () => setStatus((s) => (s === 'replaced' ? s : 'lost')));
    socket.on('replaced', () => { setStatus('replaced'); socket.disconnect(); });
    socket.connect();
    return () => { socket.off(); socket.disconnect(); };
  }, [socket]);

  // Hold each finished Turuf on the table for a moment, even if play has moved on.
  const view = state?.view ?? null;
  const total = view?.history.length ?? 0;
  const cleared = !view || collected === null ? total : collected.round === view.round ? collected.n : 0;
  const finished = total > cleared ? view.history.at(-1) : null;
  useEffect(() => {
    if (!view) return undefined;
    const clear = () => setCollected({ round: view.round, n: total });
    if (!finished) { if (collected?.round !== view.round) clear(); return undefined; }
    const timer = setTimeout(clear, COLLECT);
    return () => clearTimeout(timer);
  }, [view?.round, total, cleared]);

  const sitDown = async (event, data) => {
    write(NAME, data.name.trim());
    const answer = await ask(event, data);
    if (answer.ok) {
      seat.current = { code: answer.code, token: answer.token };
      write(KEY, seat.current);
      showInLink(answer.code);
    }
    return answer;
  };

  return {
    state, status, view, finished, socket, ask,
    code: state?.code,
    seats: state?.seats,
    lost: status === 'lost',
    savedName: read(NAME) ?? '',
    create: (setup) => sitDown('create', setup),
    async join(code, name) {
      const saved = read(KEY);
      if (saved?.code === code.trim().toUpperCase()) {
        const back = await sitDown('resume', { ...saved, name });
        if (back.error !== 'seat') return back;
      }
      return sitDown('join', { code, name });
    },
    look: (code) => ask('look', { code }),
    sit: (to) => ask('sit', { seat: to }),
    start: () => ask('start'),
    choose: (suit) => ask('choose', { suit }),
    play: (card) => ask('play', { card }),
    nextRound: () => ask('next'),
    again: () => ask('again'),
    standIn: (s) => ask('standIn', { seat: s }),
    takeBack: () => { setStatus('lost'); socket.connect(); },
    async leave() {
      const kept = view && { ...seat.current, left: true }; // a started game keeps their seat
      await ask('leave');
      forget();
      write(KEY, kept);
      showInLink(null);
    },
  };
}
