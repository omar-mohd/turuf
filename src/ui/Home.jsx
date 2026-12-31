import { useState } from 'react';
import { Rug } from './Rug.jsx';

export const PLAYERS = { key: 'players', label: 'Players', options: [[4, 'Four', 'You and Noor'], [2, 'Two', 'You against Sami']] };
export const OPTIONS = [
  { key: 'roundsToWin', label: 'Match', options: [[2, 'Best of three', 'Win two rounds'], [3, 'First to three', 'Win three rounds']] },
  { key: 'level', label: 'Bots', options: [['easy', 'Easy', 'Play any card'], ['normal', 'Normal', 'Play to win']] },
];

export function Choice({ choice: { key, label, options }, value, onChange }) {
  // Not a fieldset: iPhone browsers keep its legend out of the grid, which squeezes the choices.
  return (
    <div className="choice" role="radiogroup" aria-label={label}>
      <b>{label}</b>
      <div className="pair">
        {options.map(([v, title, detail]) => (
          <label key={v}>
            <input type="radio" name={key} id={`${key}-${v}`} checked={value === v} onChange={() => onChange(key, v)} />
            <span><b>{title}</b><small>{detail}</small></span>
          </label>
        ))}
      </div>
    </div>
  );
}

export function Home({ onPlay, onContinue, onFriends }) {
  const [setup, setSetup] = useState({ players: 4, roundsToWin: 2, level: 'normal' });
  const change = (key, value) => setSetup({ ...setup, [key]: value });
  const summary = OPTIONS.map(({ key, options }) => options.find(([v]) => v === setup[key])[1]);

  return (
    <main className="home">
      <header>
        <h1>Turuf</h1>
        <p>Pick the power suit. Win the most Turufs.</p>
      </header>
      <Rug players={setup.players} />
      <form onSubmit={(e) => { e.preventDefault(); onPlay(setup); }}>
        {onContinue && <button className="big" type="button" onClick={onContinue}>Continue game</button>}
        <Choice choice={PLAYERS} value={setup.players} onChange={change} />
        <button className={onContinue ? 'big second' : 'big'} type="submit">{onContinue ? 'New game' : 'Play the bots'}</button>
        {onFriends && <button className="big second" id="friends" type="button" onClick={onFriends}>Play with friends</button>}
        <details>
          <summary>{summary[0]}, {summary[1].toLowerCase()} bots <u>Change</u></summary>
          {OPTIONS.map((c) => <Choice key={c.key} choice={c} value={setup[c.key]} onChange={change} />)}
        </details>
      </form>
    </main>
  );
}
