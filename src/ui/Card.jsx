import { SUIT_NAMES, rankOf, suitOf } from '../engine/index.js';

// Suit shapes on a 24 x 24 box, drawn rather than typed so phones never swap in emoji.
const SHAPES = {
  S: 'M12 1.5C9 6 2.5 9.6 2.5 14.6c0 3 2.200 4.900 4.700 4.900 1.500 0 2.800-.7 3.700-1.900-.2 2-1 3.500-2.600 4.900h7.400c-1.600-1.400-2.400-2.900-2.600-4.900.9 1.200 2.200 1.900 3.700 1.900 2.500 0 4.700-1.900 4.700-4.900C21.500 9.600 15 6 12 1.500Z',
  H: 'M12 22C7 17.500 2 13.500 2 8.200 2 5 4.300 2.800 7.200 2.800c2 0 3.800 1.100 4.800 2.900 1-1.800 2.800-2.900 4.800-2.900C19.700 2.800 22 5 22 8.200c0 5.300-5 9.300-10 13.800Z',
  C: 'M12 1.800a4.700 4.700 0 0 0-3.900 7.300A4.800 4.800 0 1 0 10.900 17c-.2 2.200-1 3.900-2.600 5.400h7.400c-1.600-1.500-2.400-3.200-2.600-5.400a4.800 4.800 0 1 0 2.800-7.900A4.700 4.700 0 0 0 12 1.800Z',
  D: 'M12 1.500C14.500 5.500 17.300 9 20.500 12 17.300 15 14.500 18.500 12 22.500 9.500 18.500 6.700 15 3.500 12 6.700 9 9.500 5.500 12 1.500Z',
};

export const suitColour = (suit) => (suit === 'H' || suit === 'D' ? '#c8102e' : '#22131a');

/** A suit symbol. Extra props (x, y, width...) place it inside another drawing. */
export const Suit = ({ suit, fill = suitColour(suit), ...rest }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...rest}><path d={SHAPES[suit]} fill={fill} /></svg>
);

/** One face-up card, 60 x 84. Works on its own or nested in a larger drawing. */
export function Card({ card, ...rest }) {
  const suit = suitOf(card);
  const rank = rankOf(card);
  return (
    <svg viewBox="0 0 60 84" role="img" aria-label={`${rank} of ${SUIT_NAMES[suit]}`} {...rest}>
      <rect x=".5" y=".5" width="59" height="83" rx="6" fill="#fffaf0" stroke="#d9c7ad" />
      <text x="13" y="24" textAnchor="middle" fontSize="23" letterSpacing={rank === '10' ? -2 : 0} fill={suitColour(suit)} className="rank">{rank}</text>
      <Suit suit={suit} x="6" y="28" width="14" height="14" />
      <Suit suit={suit} x="24" y="44" width="30" height="30" />
    </svg>
  );
}
