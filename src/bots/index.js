import { DECK, SUITS, beats, choosePower, playCard, sideOf, strength, suitOf, viewFor, winningPlay } from '../engine/index.js';

// Bots only ever decide from a view from viewFor(): their own hand and what the table has seen.

/** Makes the bot's move for `seat` and returns the changed match. */
export function botMove(match, seat, level, randomInt) {
  const view = viewFor(match, seat);
  return match.phase === 'choosing'
    ? choosePower(match, seat, botChoosePower(view, level, randomInt))
    : playCard(match, seat, botPlayCard(view, level, randomInt));
}

const pick = (list, randomInt) => list[randomInt(list.length)];
const lowest = (list, value) => list.reduce((a, b) => (value(b) < value(a) ? b : a));

export function botChoosePower(view, level, randomInt) {
  if (level === 'easy') return pick(SUITS, randomInt);
  const worth = (s) => view.hand.filter((c) => suitOf(c) === s).reduce((sum, c) => sum + 10 + strength(c), 0);
  const best = Math.max(...SUITS.map(worth));
  return pick(SUITS.filter((s) => worth(s) === best), randomInt);
}

export function botPlayCard(view, level, randomInt) {
  if (view.legal.length === 1) return view.legal[0];
  if (level === 'easy') return pick(view.legal, randomInt);
  const know = readTable(view);
  return view.trick.length ? follow(view, know) : lead(view, know);
}

/** What can be worked out from public play: cards not yet seen, and who is out of which suit. */
function readTable(view) {
  const turufs = [...view.history.map((t) => t.plays), view.trick];
  const seen = new Set([...view.hand, ...turufs.flat().map((p) => p.card)]);
  const unseen = DECK.filter((c) => !seen.has(c));
  const voids = Array.from({ length: view.players }, () => new Set());
  for (const plays of turufs) {
    for (const p of plays) if (suitOf(p.card) !== suitOf(plays[0].card)) voids[p.seat].add(suitOf(plays[0].card));
  }
  const outOf = (seat, suit) => voids[seat].has(suit) || !unseen.some((c) => suitOf(c) === suit);
  return {
    outOf,
    isTop: (card) => !unseen.some((c) => suitOf(c) === suitOf(card) && strength(c) > strength(card)),
    canRuff: (seat, suit) => suit !== view.power && outOf(seat, suit) && !outOf(seat, view.power),
    rivals: voids.map((_, s) => s).filter((s) => sideOf(s) !== sideOf(view.seat)),
    partner: view.players === 4 ? (view.seat + 2) % 4 : null,
  };
}

function lead(view, { isTop, canRuff, outOf, rivals, partner }) {
  const { power, hand } = view;
  const count = (suit) => hand.filter((c) => suitOf(c) === suit).length;
  const rivalsHavePower = rivals.some((r) => !outOf(r, power));

  const score = (card) => {
    const suit = suitOf(card);
    const rank = strength(card);
    if (suit === power) {
      if (!rivalsHavePower) return 60 - rank;
      if (isTop(card)) return count(power) >= 4 ? 110 : 25;
      return (count(power) >= 5 ? 35 : 5) - rank;
    }
    const atRisk = rivals.some((r) => canRuff(r, suit));
    if (isTop(card)) return atRisk ? 12 : 100 + rank;
    const partnerRuffs = partner !== null && canRuff(partner, suit) && !atRisk;
    return 30 - rank + count(suit) * 2 + (partnerRuffs ? 25 : 0) - (atRisk ? 8 : 0);
  };
  return lowest(view.legal, (c) => -score(c));
}

function follow(view, { isTop, canRuff, outOf, rivals }) {
  const { power, trick, legal, players, seat } = view;
  const led = suitOf(trick[0].card);
  const best = winningPlay(trick, power);
  const cost = (c) => strength(c) + (suitOf(c) === power ? 20 : 0);
  const cheapest = (list) => lowest(list, cost);

  const played = trick.map((p) => p.seat);
  const rivalsAfter = rivals.filter((r) => !played.includes(r));
  const partnerAfter = players - trick.length - 1 > rivalsAfter.length;

  /** Can no rival still to play beat this card? */
  const holds = (card) => {
    const s = suitOf(card);
    if (s === power && led !== power) return isTop(card) || rivalsAfter.every((r) => !canRuff(r, led));
    return rivalsAfter.length === 0 || (isTop(card) && rivalsAfter.every((r) => !canRuff(r, led)));
  };

  const winners = legal.filter((c) => beats(c, best.card, power));
  if (!winners.length) return cheapest(legal);
  const sure = winners.filter(holds);

  if (sideOf(best.seat) === sideOf(seat)) {
    // Partner is ahead: step in only when that is safe, cheap, and their card looks weak.
    const plainSure = sure.filter((c) => suitOf(c) !== power);
    const weak = suitOf(best.card) !== power && strength(best.card) < 9;
    return !holds(best.card) && weak && plainSure.length ? cheapest(plainSure) : cheapest(legal);
  }
  if (sure.length) return cheapest(sure);
  if (outOf(seat, led) || suitOf(winners[0]) !== led) return cheapest(winners);
  // Not certain to hold: leave it to a partner still to play, otherwise make the rival spend.
  return partnerAfter ? cheapest(legal) : lowest(winners, (c) => -strength(c));
}
