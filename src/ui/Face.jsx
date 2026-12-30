// The people at the table. Drawn head and shoulders in a round frame, light from the top left.
/** Which face sits in each seat. */
export const SEAT_FACES = { 4: ['you', 'sami', 'noor', 'dana'], 2: ['you', 'sami'] };

export const PEOPLE = {
  you: { name: 'You', back: '#f2b134', skin: '#c98a5e', shade: '#ad7048', hair: '#2b1712', top: '#1f7a7a', style: 'short' },
  sami: { name: 'Sami', back: '#d9603b', skin: '#e0a878', shade: '#c58c5e', hair: '#3a2118', top: '#fff3dc', style: 'beard' },
  noor: { name: 'Noor', back: '#f7c9b0', skin: '#d79a6c', shade: '#bb7f53', hair: '#1f7a7a', top: '#155b5b', style: 'scarf' },
  dana: { name: 'Dana', back: '#fff3dc', skin: '#a96b45', shade: '#8f5636', hair: '#24120f', top: '#f2b134', style: 'curls' },
};

export function Face({ who, ...rest }) {
  const p = PEOPLE[who];
  const clip = `face-${who}`;
  return (
    <svg viewBox="0 0 80 80" aria-hidden="true" {...rest}>
      <clipPath id={clip}><circle cx="40" cy="40" r="37" /></clipPath>
      <circle cx="40" cy="40" r="40" fill="#fff3dc" />
      <g clipPath={`url(#${clip})`}>
        <rect width="80" height="80" fill={p.back} />
        {p.style === 'curls' && [[22, 34], [58, 34], [20, 46], [60, 46], [28, 22], [52, 22], [40, 17]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="11" fill={p.hair} />)}
        {p.style === 'scarf' && <path d="M40 10c-17 0-24 13-23 30 1 14-4 22-7 30h60c-3-8-8-16-7-30 1-17-6-30-23-30Z" fill={p.hair} />}
        <path d="M8 84c0-17 13-24 32-24s32 7 32 24Z" fill={p.top} />
        <path d="M33 50h14v11c-3 5-11 5-14 0Z" fill={p.shade} />
        {p.style === 'scarf' && <path d="M20 56c10 9 30 9 40 0l3 9c-12 9-34 9-46 0Z" fill={p.hair} />}
        <path d="M25 36c0-12 6-18 15-18s15 6 15 18-6 21-15 21-15-9-15-21Z" fill={p.skin} />
        <path d="M46 19c6 3 9 9 9 17 0 12-6 21-15 21 8-4 11-12 11-21 0-7-1-13-5-17Z" fill={p.shade} />
        {p.style === 'short' && <path d="M23 36c-2-16 6-23 18-23 11 0 18 7 16 23-2-7-5-10-9-11-7 2-16 2-21 0-2 3-3 6-4 11Z" fill={p.hair} />}
        {p.style === 'beard' && <>
          <path d="M24 34c-3-14 6-21 17-21 10 0 17 7 15 21-2-5-4-8-7-9-6 1-13 1-18-1-4 2-6 5-7 10Z" fill={p.hair} />
          <path d="M25 40c3 5 8 5 15 5s12 0 15-5c0 11-6 19-15 19s-15-8-15-19Z" fill={p.hair} />
        </>}
        {p.style === 'curls' && <path d="M25 33c2-10 8-14 15-14s13 4 15 14c-6-2-10-5-13-8-4 4-10 7-17 8Z" fill={p.hair} />}
        {p.style === 'scarf' && <path d="M24 38c0-14 6-21 16-21s16 7 16 21c-1-9-6-14-16-14s-15 5-16 14Z" fill="#155b5b" />}
        <circle cx="34" cy="37" r="2" fill="#22131a" /><circle cx="46" cy="37" r="2" fill="#22131a" />
        <path d="M34.500 47c3 3 8 3 11 0" fill="none" stroke={p.style === 'beard' ? '#e0a878' : '#7d3a2a'} strokeWidth="2.200" strokeLinecap="round" />
      </g>
    </svg>
  );
}
