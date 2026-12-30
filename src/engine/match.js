import { DECK, SUITS, shuffle } from './cards.js';
import { legalCards, sideOf, turufsToWin, winningPlay } from './rules.js';

export class RuleError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'RuleError';
    this.code = code;
  }
}

/**
 * Rules the spec leaves open. Omar settled tiedRound; nextChooser is still a working choice.
 * Override either per match through `rules`.
 * nextChooser: who picks the power suit next within a rotation.
 *   'clockwise' = next seat round the table; 'random' = anyone who has not picked yet.
 * tiedRound: what a 13-13 two-player round does.
 *   'replay' = nobody scores; 'non-chooser' = chooser's opponent wins it;
 *   'last-turuf' = winner of the last Turuf wins it.
 */
export const DEFAULT_RULES = Object.freeze({ nextChooser: 'clockwise', tiedRound: 'last-turuf' });

/**
 * Starts a match and deals its first round.
 * @param {{players: 2|4, roundsToWin: 2|3, rules?: object}} config
 * @param {(n: number) => number} randomInt
 */
export function createMatch({ players, roundsToWin, rules = {} }, randomInt) {
  if (players !== 2 && players !== 4) throw new RuleError('config', 'Turuf needs two or four players.');
  if (roundsToWin !== 2 && roundsToWin !== 3) throw new RuleError('config', 'A match is won with two or three rounds.');
  const match = {
    players,
    roundsToWin,
    rules: { ...DEFAULT_RULES, ...rules },
    round: 0,
    rounds: [0, 0],
    chosen: [],
    chooser: null,
    matchWinner: null,
  };
  return dealRound(match, randomInt);
}

/** Who picks the power suit next, given the last chooser and who has picked this rotation. */
export function nextChooser({ players, chosen, chooser, rules }, randomInt) {
  const all = Array.from({ length: players }, (_, i) => i);
  const waiting = all.filter((s) => !chosen.includes(s));
  if (chooser === null || waiting.length === 0) return { chooser: randomInt(players), startsRotation: true };
  if (rules.nextChooser === 'random') return { chooser: waiting[randomInt(waiting.length)], startsRotation: false };
  let seat = chooser;
  do seat = (seat + 1) % players;
  while (chosen.includes(seat));
  return { chooser: seat, startsRotation: false };
}

function dealRound(match, randomInt) {
  const next = nextChooser(match, randomInt);
  const deck = shuffle(DECK, randomInt);
  const hands = Array.from({ length: match.players }, (_, i) => deck.slice(i * 4, i * 4 + 4));
  return {
    ...match,
    round: match.round + 1,
    chooser: next.chooser,
    chosen: next.startsRotation ? [next.chooser] : [...match.chosen, next.chooser],
    phase: 'choosing',
    power: null,
    hands,
    stock: deck.slice(match.players * 4),
    turn: next.chooser,
    trick: [],
    history: [],
    turufs: [0, 0],
    roundWinner: null,
  };
}

/** The chooser names the power suit; the rest of the deck is dealt and they lead. */
export function choosePower(match, seat, suit) {
  if (match.phase !== 'choosing') throw new RuleError('phase', 'The power suit is already chosen.');
  if (seat !== match.chooser) throw new RuleError('turn', 'Another player chooses the power suit.');
  if (!SUITS.includes(suit)) throw new RuleError('suit', 'That is not a suit.');
  const each = match.stock.length / match.players;
  return {
    ...match,
    phase: 'playing',
    power: suit,
    hands: match.hands.map((h, i) => [...h, ...match.stock.slice(i * each, (i + 1) * each)]),
    stock: [],
  };
}

export const legalFor = (match, seat) =>
  match.phase === 'playing' && match.turn === seat
    ? legalCards({
        hand: match.hands[seat],
        trick: match.trick,
        power: match.power,
        isFirstTuruf: match.history.length === 0,
      })
    : [];

/** Plays one card. A completed Turuf is scored at once and moved to `history`. */
export function playCard(match, seat, card) {
  if (match.phase !== 'playing') throw new RuleError('phase', 'No Turuf is being played.');
  if (seat !== match.turn) throw new RuleError('turn', 'It is not your turn.');
  if (!match.hands[seat].includes(card)) throw new RuleError('card', 'You do not hold that card.');
  if (!legalFor(match, seat).includes(card)) {
    throw match.trick.length
      ? new RuleError('follow', 'You must follow the led suit.')
      : new RuleError('power-lead', 'The first Turuf cannot be led with a power card.');
  }

  const hands = match.hands.map((h, i) => (i === seat ? h.filter((c) => c !== card) : h));
  const trick = [...match.trick, { seat, card }];
  if (trick.length < match.players) {
    return { ...match, hands, trick, turn: (seat + 1) % match.players };
  }

  const winner = winningPlay(trick, match.power).seat;
  const turufs = match.turufs.map((n, side) => n + (side === sideOf(winner) ? 1 : 0));
  const next = { ...match, hands, trick: [], history: [...match.history, { plays: trick, winner }], turufs, turn: winner };

  if (turufs[sideOf(winner)] === turufsToWin(match.players)) return endRound(next, sideOf(winner));
  if (hands.every((h) => h.length === 0)) return endRound(next, tiedRoundWinner(next, winner));
  return next;
}

function tiedRoundWinner(match, lastWinner) {
  if (match.rules.tiedRound === 'non-chooser') return 1 - sideOf(match.chooser);
  if (match.rules.tiedRound === 'last-turuf') return sideOf(lastWinner);
  return null;
}

function endRound(match, side) {
  const rounds = match.rounds.map((n, i) => n + (i === side ? 1 : 0));
  const won = side !== null && rounds[side] === match.roundsToWin;
  return {
    ...match,
    rounds,
    roundWinner: side,
    phase: won ? 'matchOver' : 'roundOver',
    matchWinner: won ? side : null,
    turn: null,
  };
}

export function startNextRound(match, randomInt) {
  if (match.phase !== 'roundOver') throw new RuleError('phase', 'The round is not over.');
  return dealRound(match, randomInt);
}

/**
 * Everything `seat` is allowed to know. Bots and screens get this, never the match
 * itself, so other hands and the undealt cards cannot leak.
 */
export function viewFor(match, seat) {
  const { players, roundsToWin, round, rounds, chooser, matchWinner, phase, power, turn, trick, history, turufs, roundWinner } = match;
  return {
    seat, players, roundsToWin, round, rounds, chooser, matchWinner, phase, power, turn, trick, history, turufs, roundWinner,
    hand: match.hands[seat],
    handCounts: match.hands.map((h) => h.length),
    legal: legalFor(match, seat),
  };
}
