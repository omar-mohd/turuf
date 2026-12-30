import { describe, expect, it } from 'vitest';
import {
  DECK, choosePower, createMatch, legalCards, nextChooser, playCard, seededRandomInt, secureRandomInt,
  shuffle, sortHand, startNextRound, viewFor, winningPlay,
} from '../src/engine/index.js';

const plays = (...cards) => cards.map((card, seat) => ({ seat, card }));
const begin = (players, seed = 1, extra = {}) => createMatch({ players, roundsToWin: 2, ...extra }, seededRandomInt(seed));
/** A match in mid-round with hands set by hand. */
const table = (over) => ({ ...choosePower(begin(over.hands.length), begin(over.hands.length).chooser, 'D'), chooser: 0, turn: 0, ...over });
const codeOf = (fn) => { try { fn(); } catch (e) { return e.code; } return null; };

describe('deck and deal', () => {
  it('has 52 unique cards, 13 per suit', () => {
    expect(new Set(DECK).size).toBe(52);
    for (const s of 'SHCD') expect(DECK.filter((c) => c.endsWith(s))).toHaveLength(13);
  });

  it('shuffles without losing or repeating a card, and repeatably for a seed', () => {
    const a = shuffle(DECK, seededRandomInt(9));
    expect([...a].sort()).toEqual([...DECK].sort());
    expect(a).toEqual(shuffle(DECK, seededRandomInt(9)));
    expect(a).not.toEqual(DECK);
  });

  it('keeps secure random integers in range', () => {
    for (let i = 0; i < 500; i++) expect([0, 1, 2]).toContain(secureRandomInt(3));
  });

  it.each([[2, 26], [4, 13]])('%i players: four cards each, then %i each after the power suit', (players, full) => {
    const m = begin(players);
    expect(m.phase).toBe('choosing');
    expect(m.hands.map((h) => h.length)).toEqual(Array(players).fill(4));
    const p = choosePower(m, m.chooser, 'H');
    expect(p.hands.map((h) => h.length)).toEqual(Array(players).fill(full));
    expect([...p.hands.flat()].sort()).toEqual([...DECK].sort());
    p.hands.forEach((h, i) => expect(h.slice(0, 4)).toEqual(m.hands[i]));
    expect(p.turn).toBe(m.chooser);
  });

  it('sorts a hand with the power suit first', () => {
    expect(sortHand(['2S', 'AH', '3D', 'KD'], 'D')).toEqual(['KD', '3D', '2S', 'AH']);
  });
});

describe('choosing the power suit', () => {
  it('only accepts the chooser, a real suit, and one choice', () => {
    const m = begin(4);
    expect(codeOf(() => choosePower(m, (m.chooser + 1) % 4, 'H'))).toBe('turn');
    expect(codeOf(() => choosePower(m, m.chooser, 'X'))).toBe('suit');
    const p = choosePower(m, m.chooser, 'H');
    expect(codeOf(() => choosePower(p, m.chooser, 'H'))).toBe('phase');
    expect(codeOf(() => playCard(m, m.chooser, m.hands[m.chooser][0]))).toBe('phase');
  });

  it.each([[2, 'clockwise'], [4, 'clockwise'], [4, 'random']])(
    '%i players, %s: nobody repeats until everyone has chosen', (players, order) => {
      for (let seed = 0; seed < 40; seed++) {
        const rnd = seededRandomInt(seed);
        let s = { players, chosen: [], chooser: null, rules: { nextChooser: order } };
        const seats = [];
        for (let i = 0; i < players * 3; i++) {
          const n = nextChooser(s, rnd);
          s = { ...s, chooser: n.chooser, chosen: n.startsRotation ? [n.chooser] : [...s.chosen, n.chooser] };
          seats.push(n.chooser);
        }
        for (let i = 0; i < seats.length; i += players) expect(new Set(seats.slice(i, i + players)).size).toBe(players);
      }
    });

  it('picks the first chooser and each new rotation at random from all seats', () => {
    const first = new Set();
    const again = new Set();
    for (let seed = 0; seed < 80; seed++) {
      first.add(begin(4, seed).chooser);
      again.add(nextChooser({ players: 4, chosen: [0, 1, 2, 3], chooser: 3, rules: {} }, seededRandomInt(seed)).chooser);
    }
    expect(first.size).toBe(4);
    expect(again.size).toBe(4);
  });
});

describe('legal cards', () => {
  it('must follow suit when able', () => {
    expect(legalCards({ hand: ['2H', 'AD', 'KS'], trick: plays('5H'), power: 'D' })).toEqual(['2H']);
  });
  it('may play anything when void, power or not', () => {
    expect(legalCards({ hand: ['2C', 'AD', 'KS'], trick: plays('5H'), power: 'D' })).toEqual(['2C', 'AD', 'KS']);
  });
  it('a void player may play power even on the first Turuf', () => {
    expect(legalCards({ hand: ['2C', 'AD'], trick: plays('5H'), power: 'D', isFirstTuruf: true })).toContain('AD');
  });
  it('cannot lead power to the first Turuf, but can later', () => {
    expect(legalCards({ hand: ['2C', 'AD'], trick: [], power: 'D', isFirstTuruf: true })).toEqual(['2C']);
    expect(legalCards({ hand: ['2C', 'AD'], trick: [], power: 'D', isFirstTuruf: false })).toEqual(['2C', 'AD']);
  });
  it.each([2, 4])('%i players: a leader holding only power may lead it to the first Turuf', (players) => {
    const hands = Array.from({ length: players }, (_, i) => (i === 0 ? ['AD', '2D'] : [`${i + 2}H`, `${i + 2}S`]));
    expect(playCard(table({ hands }), 0, '2D').trick).toEqual([{ seat: 0, card: '2D' }]);
  });
  it('rejects wrong turn, cards not held, revokes and early power leads', () => {
    const m = table({ hands: [['2H', 'AD'], ['3H', 'KS'], ['4H', '5S'], ['5H', '6S']] });
    expect(codeOf(() => playCard(m, 1, '3H'))).toBe('turn');
    expect(codeOf(() => playCard(m, 0, '3H'))).toBe('card');
    expect(codeOf(() => playCard(m, 0, 'AD'))).toBe('power-lead');
    const n = playCard(m, 0, '2H');
    expect(codeOf(() => playCard(n, 0, '2H'))).toBe('turn');
    expect(codeOf(() => playCard(n, 1, 'KS'))).toBe('follow');
  });
});

describe('winning a Turuf (power = diamonds)', () => {
  it.each([
    [['3H', '4H', '5H', '6H'], '6H'],
    [['JC', 'KC', '3D', '8C'], '3D'],
    [['JC', 'KC', '3D', 'AD'], 'AD'],
    [['5H', 'KH', '2D', 'AS'], '2D'],
    [['2H', 'AS', 'AC', '3S'], '2H'],
    [['9H', '10H', '8H', '2S'], '10H'],
  ])('%j is won by %s', (cards, winner) => {
    expect(winningPlay(plays(...cards), 'D').card).toBe(winner);
  });

  it('goes clockwise, and the winner scores for their side and leads next', () => {
    let m = table({ hands: [['5H', '2S'], ['KH', '3S'], ['2D', '4S'], ['AS', '5S']] });
    for (const [seat, card] of [[0, '5H'], [1, 'KH'], [2, '2D'], [3, 'AS']]) {
      expect(m.turn).toBe(seat);
      m = playCard(m, seat, card);
    }
    expect(m).toMatchObject({ turn: 2, turufs: [1, 0], trick: [] });
    expect(m.history).toHaveLength(1);
  });
});

describe('rounds and matches', () => {
  const lastTuruf = (players, turufs, over = {}) => {
    const hands = players === 4 ? [['AH'], ['2H'], ['3H'], ['4H']] : [['AH'], ['2H']];
    return hands.reduce((m, [c], seat) => playCard(m, seat, c), table({ hands, turufs, history: [{ plays: [], winner: 0 }], ...over }));
  };

  it('four players: seven Turufs win the round, including from 6-6', () => {
    expect(lastTuruf(4, [6, 6])).toMatchObject({ turufs: [7, 6], roundWinner: 0, phase: 'roundOver', rounds: [1, 0] });
  });

  it('stops as soon as the threshold is met, with cards still in hand', () => {
    const hands = [['AH', '2S'], ['2H', '3S'], ['3H', '4S'], ['4H', '5S']];
    let m = table({ hands, turufs: [6, 2], history: [{ plays: [], winner: 0 }] });
    ['AH', '2H', '3H', '4H'].forEach((c, seat) => { m = playCard(m, seat, c); });
    expect(m.phase).toBe('roundOver');
    expect(codeOf(() => playCard(m, 0, '2S'))).toBe('phase');
  });

  it('two players: thirteen is not enough, fourteen wins', () => {
    let m = table({ hands: [['AH', '2S'], ['2H', '3S']], turufs: [12, 0], history: [{ plays: [], winner: 0 }] });
    m = playCard(playCard(m, 0, 'AH'), 1, '2H');
    expect(m).toMatchObject({ phase: 'playing', turufs: [13, 0] });
    expect(lastTuruf(2, [13, 12])).toMatchObject({ roundWinner: 0, turufs: [14, 12] });
  });

  it('two players: a 13-13 round follows the configured policy', () => {
    const tie = (tiedRound) => lastTuruf(2, [12, 13], { rules: { nextChooser: 'clockwise', tiedRound } });
    expect(tie('replay')).toMatchObject({ phase: 'roundOver', roundWinner: null, rounds: [0, 0] });
    expect(tie('non-chooser').roundWinner).toBe(1);
    expect(tie('last-turuf').roundWinner).toBe(0);
  });

  it('two players: by default the last Turuf decides a 13-13 round', () => {
    expect(lastTuruf(2, [12, 13]).roundWinner).toBe(0);
    expect(lastTuruf(2, [12, 13]).rounds).toEqual([1, 0]);
  });

  it.each([2, 3])('the match is won with %i rounds', (roundsToWin) => {
    const before = lastTuruf(4, [6, 0], { roundsToWin, rounds: [roundsToWin - 2, roundsToWin - 1] });
    expect(before).toMatchObject({ phase: 'roundOver', matchWinner: null });
    const after = lastTuruf(4, [6, 0], { roundsToWin, rounds: [roundsToWin - 1, roundsToWin - 1] });
    expect(after).toMatchObject({ phase: 'matchOver', matchWinner: 0 });
    expect(codeOf(() => startNextRound(after, seededRandomInt(1)))).toBe('phase');
  });

  it('a new round resets Turufs, keeps round wins and deals four fresh cards', () => {
    const n = startNextRound(lastTuruf(4, [6, 0]), seededRandomInt(3));
    expect(n).toMatchObject({ phase: 'choosing', turufs: [0, 0], rounds: [1, 0], round: 2, history: [], power: null });
    expect([...n.hands.flat(), ...n.stock].sort()).toEqual([...DECK].sort());
  });

  it('never changes the match it is given', () => {
    const freeze = (o) => { Object.values(o).forEach((v) => v && typeof v === 'object' && freeze(v)); return Object.freeze(o); };
    const m = freeze(table({ hands: [['5H'], ['KH'], ['2D'], ['AS']] }));
    expect(() => playCard(m, 0, '5H')).not.toThrow();
  });
});

describe('private hands', () => {
  it.each([2, 4])('%i players: a view holds no other hand and no undealt card', (players) => {
    const m = begin(players);
    for (const state of [m, choosePower(m, m.chooser, 'S')]) {
      for (let seat = 0; seat < players; seat++) {
        const text = JSON.stringify(viewFor(state, seat));
        const hidden = DECK.filter((c) => !state.hands[seat].includes(c));
        for (const c of hidden) expect(text).not.toContain(`"${c}"`);
      }
    }
  });
});
