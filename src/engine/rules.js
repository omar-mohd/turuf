import { strength, suitOf } from './cards.js';

/**
 * Cards a player may play now.
 * - Following: must follow the led suit if able, otherwise any card.
 * - Leading the first Turuf: no power card, unless the hand is nothing but power cards.
 * - Leading any later Turuf: any card.
 */
export function legalCards({ hand, trick, power, isFirstTuruf }) {
  if (trick.length > 0) {
    const led = suitOf(trick[0].card);
    const following = hand.filter((c) => suitOf(c) === led);
    return following.length ? following : [...hand];
  }
  if (isFirstTuruf) {
    const plain = hand.filter((c) => suitOf(c) !== power);
    return plain.length ? plain : [...hand];
  }
  return [...hand];
}

/** Would `card` take the Turuf from `best`, the card winning it so far? */
export function beats(card, best, power) {
  if (suitOf(card) === suitOf(best)) return strength(card) > strength(best);
  return suitOf(card) === power;
}

/** The winning play of a complete or partial Turuf, or null when it is empty. */
export function winningPlay(trick, power) {
  return trick.reduce((best, p) => (!best || beats(p.card, best.card, power) ? p : best), null);
}

/** Seats 0 and 2 against 1 and 3; with two players each seat is its own side. */
export const sideOf = (seat) => seat % 2;
export const turufsToWin = (players) => (players === 4 ? 7 : 14);
