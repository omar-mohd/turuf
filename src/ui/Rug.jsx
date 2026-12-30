import { Card, Suit } from './Card.jsx';
import { Face, PEOPLE } from './Face.jsx';

const W = 400;
const H = 330;
const diamond = (x, y, rx, ry) => `M${x} ${y - ry}L${x + rx} ${y}L${x} ${y + ry}L${x - rx} ${y}Z`;

/** Seats around the rug, clockwise from the player: each with where they sit and where their card lands. */
const SEATS = {
  4: [
    { who: 'you', x: 200, y: 294, card: '3D', cx: 200, cy: 204, turn: 4 },
    { who: 'sami', x: 42, y: 165, card: '8C', cx: 146, cy: 170, turn: -82 },
    { who: 'noor', x: 200, y: 36, card: 'JC', cx: 198, cy: 126, turn: -6 },
    { who: 'dana', x: 358, y: 165, card: 'KC', cx: 254, cy: 160, turn: 80 },
  ],
  2: [
    { who: 'you', x: 200, y: 294, card: '3D', cx: 226, cy: 176, turn: 7 },
    { who: 'sami', x: 200, y: 36, card: 'KC', cx: 170, cy: 154, turn: -8 },
  ],
};

/** The rug from above, mid-Turuf: diamonds are the power suit, so the three beats every club. */
export function Rug({ players }) {
  const seats = SEATS[players];
  const winner = seats[0];
  return (
    <svg className="rug" viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={`${players} players around a rug. Diamonds are the power suit, and your 3 of diamonds is winning the Turuf.`}>
      <defs>
        <pattern id="weave" width="20" height="20" patternUnits="userSpaceOnUse" x="30" y="36">
          <rect width="20" height="20" fill="#f2b134" />
          <path d={diamond(10, 10, 9, 9)} fill="#0f4a35" /><path d={diamond(10, 10, 4, 4)} fill="#fff3dc" />
        </pattern>
        <pattern id="field" width="28" height="28" patternUnits="userSpaceOnUse">
          <path d={diamond(14, 14, 3, 3)} fill="#2f8f68" />
        </pattern>
      </defs>
      {Array.from({ length: 35 }, (_, i) => (
        <path key={i} d={`M${33 + i * 9.800} 24v282`} stroke="#fff3dc" strokeWidth="2.500" strokeLinecap="round" />
      ))}
      <rect x="34" y="42" width="340" height="264" rx="3" fill="#072a1d" opacity=".5" />
      <rect x="30" y="36" width="340" height="260" rx="3" fill="#fff3dc" />
      <rect x="30" y="36" width="340" height="260" rx="3" fill="url(#weave)" />
      <rect x="50" y="56" width="300" height="220" fill="#fff3dc" />
      <rect x="57" y="63" width="286" height="206" fill="#1d7350" />
      <rect x="57" y="63" width="286" height="206" fill="url(#field)" />
      <path d={diamond(200, 166, 136, 98)} fill="#f2b134" />
      <path d={diamond(200, 166, 129, 92)} fill="#0f4a35" />
      <path d={diamond(200, 166, 116, 82)} fill="none" stroke="#fff3dc" strokeWidth="5" />
      {[[80, 86], [320, 86], [80, 246], [320, 246]].map(([x, y]) => (
        <g key={`${x}${y}`}><path d={diamond(x, y, 17, 17)} fill="#f2b134" /><path d={diamond(x, y, 11, 11)} fill="#fff3dc" /><path d={diamond(x, y, 5, 5)} fill="#fff3dc" /></g>
      ))}
      {[...seats.slice(1), winner].map((s) => (
        <g key={s.who} className="dealt" transform={`translate(${s.cx} ${s.cy}) rotate(${s.turn})`}>
          <rect x="-24" y="-32" width="54" height="75" rx="6" fill="#06231a" opacity=".45" />
          {s === winner && <rect x="-31" y="-41" width="62" height="82" rx="9" fill="#f2b134" />}
          <Card card={s.card} x="-27" y="-37.800" width="54" height="75.600" />
        </g>
      ))}
      {seats.map((s) => (
        <g key={s.who}>
          <circle cx={s.x + 2} cy={s.y + 4} r="34" fill="#06231a" opacity=".45" />
          <Face who={s.who} x={s.x - 33} y={s.y - 33} width="66" height="66" />
          <rect x={s.x - 25} y={s.y + 17} width="50" height="19" rx="9.500" fill="#06231a" />
          <text x={s.x} y={s.y + 31} textAnchor="middle" fontSize="13.500" fontWeight="650" fill="#fff3dc">{PEOPLE[s.who].name}</text>
        </g>
      ))}
      <g transform="translate(292 38)">
        <rect width="104" height="28" rx="14" fill="#fff3dc" />
        <Suit suit="D" x="9" y="6" width="16" height="16" />
        <text x="30" y="19" fontSize="13.500" fontWeight="650" fill="#22131a">is power</text>
      </g>
    </svg>
  );
}
