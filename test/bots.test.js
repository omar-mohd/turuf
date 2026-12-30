import { describe, expect, it } from 'vitest';
import { botChoosePower, botPlayCard } from '../src/bots/index.js';
import { DECK, choosePower, createMatch, legalFor, playCard, seededRandomInt, startNextRound, viewFor } from '../src/engine/index.js';

/** Plays a whole match; the engine throws if a bot ever tries something illegal. */
function playMatch({ players, roundsToWin, levels, seed, onMove }) {
  const rnd = seededRandomInt(seed);
  let m = createMatch({ players, roundsToWin }, rnd);
  while (m.phase !== 'matchOver') {
    if (m.phase === 'roundOver') { m = startNextRound(m, rnd); continue; }
    const seat = m.turn;
    const view = viewFor(m, seat);
    m = m.phase === 'choosing'
      ? choosePower(m, seat, botChoosePower(view, levels[seat % 2], rnd))
      : playCard(m, seat, botPlayCard(view, levels[seat % 2], rnd));
    onMove?.(m);
  }
  return m;
}

const view = (over) => ({
  seat: 0, players: 4, power: 'D', history: [], trick: [], phase: 'playing', turn: 0, chooser: 0,
  hand: over.legal, handCounts: [], turufs: [0, 0], rounds: [0, 0], ...over,
});
const rnd = seededRandomInt(5);

describe('bots', () => {
  it.each([[2, 2], [2, 3], [4, 2], [4, 3]])('%i players, first to %i: 100 full matches stay legal and keep every card', (players, roundsToWin) => {
    for (let seed = 0; seed < 100; seed++) {
      const end = playMatch({
        players, roundsToWin, levels: ['normal', 'easy'], seed,
        onMove: (m) => {
          const all = [...m.hands.flat(), ...m.stock, ...m.trick.map((p) => p.card), ...m.history.flatMap((t) => t.plays.map((p) => p.card))];
          if (all.length !== 52 || new Set(all).size !== 52) throw new Error('cards lost or repeated');
          if (m.phase === 'playing' && !legalFor(m, m.turn).length) throw new Error('no legal move');
        },
      });
      expect(end.rounds[end.matchWinner]).toBe(roundsToWin);
    }
  });

  it.each([2, 4])('%i players: normal bots clearly beat easy ones', (players) => {
    let wins = 0;
    for (let seed = 0; seed < 200; seed++) {
      const normalSide = seed % 2;
      const levels = normalSide ? ['easy', 'normal'] : ['normal', 'easy'];
      if (playMatch({ players, roundsToWin: 2, levels, seed }).matchWinner === normalSide) wins++;
    }
    expect(wins).toBeGreaterThan(150);
  });

  it('picks its strongest suit as power', () => {
    expect(botChoosePower({ hand: ['AH', 'KH', '3S', '2C'] }, 'normal', rnd)).toBe('H');
  });

  it('does not waste a high card when its partner has already won the Turuf', () => {
    const trick = [{ seat: 1, card: '3H' }, { seat: 2, card: 'AH' }, { seat: 3, card: '4H' }];
    expect(botPlayCard(view({ trick, legal: ['KH', '5H'] }), 'normal', rnd)).toBe('5H');
  });

  it('wins as cheaply as possible when playing last', () => {
    const trick = [{ seat: 1, card: '10H' }, { seat: 2, card: '3H' }, { seat: 3, card: '4H' }];
    expect(botPlayCard(view({ trick, legal: ['AH', 'JH', '2H'] }), 'normal', rnd)).toBe('JH');
    expect(botPlayCard(view({ trick, legal: ['AD', '2D', '3C'] }), 'normal', rnd)).toBe('2D');
  });

  it('throws its lowest card when it cannot win', () => {
    const trick = [{ seat: 1, card: 'AH' }, { seat: 2, card: '3H' }, { seat: 3, card: '4H' }];
    expect(botPlayCard(view({ trick, legal: ['KH', '2H'] }), 'normal', rnd)).toBe('2H');
  });

  it('decides from its view alone', () => {
    const v = view({ legal: DECK.slice(0, 13) });
    expect(botPlayCard(Object.freeze(v), 'normal', seededRandomInt(1))).toBe(botPlayCard(v, 'normal', seededRandomInt(1)));
  });
});
