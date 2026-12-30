import { useEffect, useRef, useState } from 'react';
import { SUITS, SUIT_NAMES, sideOf, sortHand, suitOf, turufsToWin, winningPlay } from '../engine/index.js';
import { Card, Suit } from './Card.jsx';
import { Face, SEAT_FACES } from './Face.jsx';
import { MicButton, MuteButton, isTalking } from './Mic.jsx';

// Seats are absolute; places are where they appear, with this player always at the bottom.
const PLACE = { 4: ['me', 'left', 'top', 'right'], 2: ['me', 'top'] };

function statusText(view, finished, name, seats) {
  const ME = view.seat;
  const { phase, turn, power, trick, chooser, history } = view;
  const says = (seat, mine, theirs) => (seat === ME ? `You ${mine}` : `${name(seat)} ${theirs}`);
  if (finished) return `${says(finished.winner, 'win', 'wins')} the Turuf`;
  if (turn !== null && turn !== ME && seats[turn].away && !seats[turn].standIn) return `Waiting for ${name(turn)} to come back`;
  if (phase === 'choosing') return turn === ME ? 'Choose the power suit' : `${name(turn)} is choosing the power suit`;
  if (phase !== 'playing') return '';
  const opening = history.length === 0 && trick.length === 0;
  if (turn !== ME) return opening ? `${name(chooser)} chose ${SUIT_NAMES[power]} and leads` : `${name(turn)} is playing`;
  if (opening) {
    return view.legal.some((c) => suitOf(c) === power)
      ? 'You only hold power cards, so lead one'
      : `Your turn. Lead any card except ${SUIT_NAMES[power]}`;
  }
  if (!trick.length) return 'Your turn. Lead any card';
  const led = suitOf(trick[0].card);
  return suitOf(view.legal[0]) === led ? `Your turn. Follow ${SUIT_NAMES[led]}` : `You have no ${SUIT_NAMES[led]}. Play any card`;
}

export function Table({ game }) {
  const { view, finished, seats } = game;
  const [menu, setMenu] = useState(false);
  const { players, power, turn, phase } = view;
  const ME = view.seat;
  const name = (seat) => (seat === ME ? 'You' : seats[seat].name);
  const place = (seat) => PLACE[players][(seat - ME + players) % players];
  const team = (side) => seats.map((_, s) => s).filter((s) => sideOf(s) === side).sort((a, b) => (b === ME) - (a === ME)).map(name);
  const mySide = sideOf(ME);
  const trick = finished ? finished.plays : view.trick;
  const best = winningPlay(trick, power);
  const active = finished ? null : turn;
  const roundEnded = !finished && (phase === 'roundOver' || phase === 'matchOver');

  const missing = active !== null && active !== ME && seats[active].away && !seats[active].standIn ? active : null;

  const openMenu = (open) => { setMenu(open); game.setPaused?.(open); };

  return (
    <main className="table">
      <div className="score">
        {[mySide, 1 - mySide].map((side, i) => (
          <div key={side} className={`side side${i}`}>
            <span className="team">{team(side).join(' & ')}</span>
            <b>{view.turufs[side]}<small> of {turufsToWin(players)}</small></b>
            <span className="rounds" role="img" aria-label={`${view.rounds[side]} of ${view.roundsToWin} rounds won`}>
              {Array.from({ length: view.roundsToWin }, (_, n) => <i key={n} className={n < view.rounds[side] ? 'won' : ''} />)}
            </span>
          </div>
        ))}
        <div className="power" aria-label={power ? `Power suit: ${SUIT_NAMES[power]}` : 'Power suit not chosen yet'}>
          {power ? <Suit suit={power} /> : <b>?</b>}<span>Power</span>
        </div>
        <button className="menu" id="menu" onClick={() => openMenu(true)}>Menu</button>
      </div>

      <div className="rugbox">
        <svg className="medallion" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M50 3L97 50L50 97L3 50Z" fill="#f2b134" /><path d="M50 5L95 50L50 95L5 50Z" fill="#0f4a35" />
          <path d="M50 10L90 50L50 90L10 50Z" fill="none" stroke="#fff3dc" strokeWidth="1.300" />
        </svg>
        {seats.map((s, seat) => seat !== ME && (
          <div key={seat} className={`seat ${place(seat)} ${active === seat ? 'active' : ''} ${s.away ? 'away' : ''} ${isTalking(s, game.voice) ? 'talking' : ''}`}>
            <Face who={SEAT_FACES[players][seat]} /><span>{s.name}</span>
            <i aria-label={`${view.handCounts[seat]} cards left`}>{view.handCounts[seat]}</i>
            {s.away && <small>{s.standIn ? 'bot playing' : 'away'}</small>}
            {game.voice && <MuteButton seat={s} voice={game.voice} />}
          </div>
        ))}
        <div className={`trick of${players} ${finished ? `to-${place(finished.winner)}` : ''}`}>
          {trick.map((p) => (
            <div key={p.card} className={`played ${place(p.seat)} ${best.card === p.card ? 'best' : ''}`}>
              <Card card={p.card} />
            </div>
          ))}
        </div>
        {game.voice && <MicButton voice={game.voice} />}
        {phase === 'choosing' && turn === ME && (
          <div className="suits">
            {SUITS.map((s) => <button key={s} id={`power-${s}`} disabled={game.lost} onClick={() => game.choose(s)}><Suit suit={s} />{SUIT_NAMES[s]}</button>)}
          </div>
        )}
        {missing !== null && !game.lost && <button className="fill" onClick={() => game.standIn(missing)}>Let a bot play for {name(missing)}</button>}
      </div>

      <p className={`status ${active === ME ? 'mine' : ''}`} role="status">{game.lost ? 'Connection lost. Reconnecting' : statusText(view, finished, name, seats)}</p>
      <Hand view={view} canPlay={phase === 'playing' && active === ME && !game.lost} onPlay={game.play} />

      {menu && <Menu onClose={() => openMenu(false)} onLeave={game.leave} players={players} code={game.code} />}
      {roundEnded && <RoundEnd view={view} game={game} team={team} />}
    </main>
  );
}

function useWide() {
  const query = '(min-width: 600px)';
  const [wide, setWide] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query);
    const on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
}

function Hand({ view, canPlay, onPlay }) {
  const wide = useWide();
  const cards = sortHand(view.hand, view.power);
  const rows = Math.ceil(cards.length / (wide ? 13 : cards.length > 14 ? 9 : 7)) || 1;
  const size = Math.ceil(cards.length / rows);
  return (
    <div className="hand" role="group" aria-label="Your cards">
      {Array.from({ length: rows }, (_, r) => (
        <div className="row" key={r}>
          {cards.slice(r * size, (r + 1) * size).map((card, i) => {
            const legal = view.legal.includes(card);
            return (
              <button key={card} disabled={!canPlay || !legal} onClick={() => onPlay(card)}
                className={canPlay ? (legal ? 'legal' : 'blocked') : ''} style={{ '--i': i + r * size }}>
                <Card card={card} />
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function Sheet({ children, onClose, label }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  // Browsers can close a dialog even when cancel is refused; one with no way out must reopen.
  return (
    <dialog ref={ref} aria-label={label} onCancel={(e) => { e.preventDefault(); onClose?.(); }}
      onClose={() => (onClose ? onClose() : ref.current?.showModal())}>{children}</dialog>
  );
}

function Menu({ onClose, onLeave, players, code }) {
  return (
    <Sheet label="Menu" onClose={onClose}>
      <h2>How to play</h2>
      <ul>
        <li>One player sees four cards and picks the power suit, then leads.</li>
        <li>Follow the led suit if you can. If you can't, play any card.</li>
        <li>The highest power card wins. With no power card, the highest card of the led suit wins.</li>
        <li>The first Turuf can't be led with a power card, unless that is all you hold.</li>
        <li>Win {turufsToWin(players)} Turufs to win the round.{players === 2 && ' At 13 each, the last Turuf decides it.'}</li>
      </ul>
      {code && <p>To talk, tap the mic on the table. Tap the mic beside someone's face to mute them for yourself.</p>}
      <button className="big" onClick={onClose}>Back to game</button>
      <button className="big second" onClick={onLeave}>Leave table</button>
      <p>{code ? `If you leave, a bot plays for you. Come back with code ${code}.` : 'Your game is saved on this device.'}</p>
    </Sheet>
  );
}

function RoundEnd({ view, game, team }) {
  const { players, seat, roundWinner, turufs, rounds, phase } = view;
  const over = phase === 'matchOver';
  const winners = team(roundWinner);
  const mine = sideOf(seat);
  const title = `${winners.join(' and ')} ${winners.length > 1 || roundWinner === mine ? 'win' : 'wins'} the ${over ? 'match' : 'round'}`;
  const score = (pair) => `${pair[mine]} to ${pair[1 - mine]}`;
  return (
    <Sheet label={title}>
      <div className="faces">{SEAT_FACES[players].map((who, s) => sideOf(s) === roundWinner && <Face key={who} who={who} />)}</div>
      <h2>{title}</h2>
      <dl>
        <div><dt>Turufs</dt><dd>{score(turufs)}</dd></div>
        <div><dt>Rounds</dt><dd>{score(rounds)}</dd></div>
      </dl>
      {turufs[0] === turufs[1] && <p>{turufs[0]} each, so the last Turuf decided it.</p>}
      {over
        ? <><button className="big" disabled={game.lost} onClick={game.again}>Play again</button><button className="big second" onClick={game.leave}>Home</button></>
        : <button className="big" disabled={game.lost} onClick={game.nextRound}>Next round</button>}
    </Sheet>
  );
}
