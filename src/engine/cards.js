// A card is a string: rank followed by a suit letter, such as "10H" or "AS".
export const SUITS = ['S', 'H', 'C', 'D'];
export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const SUIT_NAMES = { S: 'spades', H: 'hearts', C: 'clubs', D: 'diamonds' };
export const DECK = Object.freeze(SUITS.flatMap((s) => RANKS.map((r) => r + s)));

export const suitOf = (card) => card.slice(-1);
export const rankOf = (card) => card.slice(0, -1);
/** 0 for a two, up to 12 for an ace. */
export const strength = (card) => RANKS.indexOf(rankOf(card));

/** Fisher-Yates. `randomInt(n)` must return a uniform integer in [0, n). */
export function shuffle(cards, randomInt) {
  const out = [...cards];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Groups suits (power suit first, colours alternating) and sorts each high to low. */
export function sortHand(hand, power = null) {
  const start = power ? SUITS.indexOf(power) : 0;
  const place = (c) => (SUITS.indexOf(suitOf(c)) - start + 4) % 4;
  return [...hand].sort((a, b) => place(a) - place(b) || strength(b) - strength(a));
}
