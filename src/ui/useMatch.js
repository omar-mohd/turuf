import { useEffect, useState } from 'react';
import { choosePower, createMatch, playCard, secureRandomInt, startNextRound, viewFor } from '../engine/index.js';
import { botChoosePower, botPlayCard } from '../bots/index.js';

const ME = 0;
const SEATS = { 4: ['You', 'Sami', 'Noor', 'Dana'], 2: ['You', 'Sami'] };
const KEY = 'turuf-match-v1';
const PAUSE = { choose: 1300, announce: 1900, play: 750, collect: 1500 };

const load = () => {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
};
const save = (game) => {
  try { game ? localStorage.setItem(KEY, JSON.stringify(game)) : localStorage.removeItem(KEY); } catch { /* storage is optional */ }
};

/** Runs a match on this device: keeps it saved, moves the bots, and paces the table. */
export function useMatch() {
  const [game, setGame] = useState(load); // { match, level, collected }
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => save(game?.match.phase === 'matchOver' ? null : game), [game]);

  const update = (change) => setGame((g) => ({ ...g, match: change(g.match) }));
  const match = game?.match;
  const finished = match && match.history.length > game.collected ? match.history.at(-1) : null;

  useEffect(() => {
    if (!match || !playing || paused) return undefined;
    let wait;
    let act;
    if (finished) {
      wait = PAUSE.collect;
      act = () => setGame((g) => ({ ...g, collected: g.match.history.length }));
    } else if (match.turn !== null && match.turn !== ME) {
      const seat = match.turn;
      if (match.phase === 'choosing') {
        wait = PAUSE.choose;
        act = () => update((m) => choosePower(m, seat, botChoosePower(viewFor(m, seat), game.level, secureRandomInt)));
      } else {
        const opening = match.history.length === 0 && match.trick.length === 0;
        wait = opening ? PAUSE.announce : PAUSE.play;
        act = () => update((m) => playCard(m, seat, botPlayCard(viewFor(m, seat), game.level, secureRandomInt)));
      }
    } else return undefined;
    const timer = setTimeout(act, wait);
    return () => clearTimeout(timer);
  }, [game, playing, paused]);

  return {
    view: match && viewFor(match, ME),
    finished,
    seats: match && SEATS[match.players].map((name) => ({ name })),
    playing,
    canContinue: Boolean(match) && match.phase !== 'matchOver',
    setPaused,
    start({ level, ...setup }) {
      setGame({ match: createMatch(setup, secureRandomInt), level, collected: 0 });
      setPaused(false);
      setPlaying(true);
    },
    resume() { setPaused(false); setPlaying(true); },
    leave: () => setPlaying(false),
    choose: (suit) => update((m) => choosePower(m, ME, suit)),
    play: (card) => update((m) => playCard(m, ME, card)),
    nextRound: () => setGame((g) => ({ ...g, match: startNextRound(g.match, secureRandomInt), collected: 0 })),
    again: () => setGame((g) => ({
      ...g, collected: 0,
      match: createMatch({ players: g.match.players, roundsToWin: g.match.roundsToWin }, secureRandomInt),
    })),
  };
}
