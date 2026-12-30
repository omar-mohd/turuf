import { useEffect, useState } from 'react';
import { Choice, OPTIONS, PLAYERS } from './Home.jsx';
import { Face, SEAT_FACES } from './Face.jsx';
import { MicButton, MuteButton, isTalking, useVoice } from './Mic.jsx';
import { Table } from './Table.jsx';
import { codeInLink, linkTo, useRoom } from './useRoom.js';

const SIZES = { ...PLAYERS, options: [[4, 'Four', 'Two teams of two'], [2, 'Two', 'One against one']] };

/** Everything between "Play with friends" and the table. */
export function Friends({ onExit }) {
  const room = useRoom();
  const voice = useVoice(room);
  const leave = async () => { await room.leave(); onExit(); };

  if (room.status === 'replaced') {
    return (
      <main className="friends">
        <header><h1>Open somewhere else</h1><p>You are playing this seat in another tab or on another screen.</p></header>
        <button className="big" onClick={room.takeBack}>Play here instead</button>
      </main>
    );
  }
  if (room.view) return <Table game={{ ...room, leave, voice }} />;
  if (room.state) return <Lobby room={room} voice={voice} onLeave={leave} />;
  if (room.status === 'connecting') {
    return (
      <main className="friends">
        <header><h1>Turuf</h1><p role="status">Connecting. This can take a minute if nobody has played for a while.</p></header>
        <button className="plain" onClick={onExit}>Back</button>
      </main>
    );
  }
  return <Entry room={room} onExit={onExit} />;
}

function Entry({ room, onExit }) {
  const [name, setName] = useState(room.savedName);
  const [code, setCode] = useState(codeInLink() ?? '');
  const [invited, setInvited] = useState(null);
  const [setup, setSetup] = useState({ players: 4, roundsToWin: 2 });
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const change = (key, value) => setSetup({ ...setup, [key]: value });

  useEffect(() => {
    if (!codeInLink()) return;
    room.look(codeInLink()).then((r) => {
      if (r.error) { setProblem(r.message); setCode(''); } else if (r.started || r.full) { setProblem(r.started ? 'That game has already started.' : 'That table is full.'); setCode(''); } else setInvited(r);
    });
  }, []);

  const go = async (action) => {
    if (!name.trim()) { setProblem('Type a nickname first.'); document.getElementById('name').focus(); return; }
    setBusy(true);
    setProblem('');
    const answer = await action();
    if (answer.error) { setProblem(answer.message); setBusy(false); }
  };
  const nickname = (
    <label className="field">Your nickname
      <input id="name" value={name} maxLength={14} autoComplete="nickname" onChange={(e) => setName(e.target.value)} />
    </label>
  );
  const trouble = problem && <p className="problem" role="alert">{problem}</p>;

  if (invited) {
    return (
      <main className="friends">
        <header><h1>Join the table</h1><p>{invited.names.length ? `${invited.names.join(', ')} ${invited.names.length > 1 ? 'are' : 'is'} waiting for you.` : 'Nobody has sat down yet.'}</p></header>
        <form onSubmit={(e) => { e.preventDefault(); go(() => room.join(invited.code, name)); }}>
          {nickname}{trouble}
          <button className="big" disabled={busy}>Join</button>
        </form>
        <button className="plain" onClick={onExit}>Back to home</button>
      </main>
    );
  }
  return (
    <main className="friends">
      <header><h1>Play with friends</h1><p>Create a table, then send your friends the link.</p></header>
      {nickname}{trouble}
      <form onSubmit={(e) => { e.preventDefault(); go(() => room.create({ ...setup, name })); }}>
        <Choice choice={SIZES} value={setup.players} onChange={change} />
        <Choice choice={OPTIONS[0]} value={setup.roundsToWin} onChange={change} />
        <button className="big" id="create" disabled={busy}>Create table</button>
      </form>
      <p className="or">or join with a code</p>
      <form className="join" onSubmit={(e) => { e.preventDefault(); go(() => room.join(code, name)); }}>
        <label className="field"><input id="code" aria-label="Table code" placeholder="Eight-letter code" value={code} maxLength={8} autoCapitalize="characters" autoComplete="off" onChange={(e) => setCode(e.target.value)} /></label>
        <button className="big second" disabled={busy || code.trim().length !== 8}>Join table</button>
      </form>
      <button className="plain" onClick={onExit}>Back to home</button>
    </main>
  );
}

const SPOTS = { 4: ['bottom', 'left', 'top', 'right'], 2: ['bottom', 'top'] };

function Lobby({ room, voice, onLeave }) {
  const { code, seats, you, host, players } = room.state;
  const [note, setNote] = useState('');
  const link = linkTo(code);
  const here = seats.filter(Boolean).length;
  const bots = players - here;
  const isHost = you === host;

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Turuf', text: 'Join my Turuf table', url: link });
      else { await navigator.clipboard.writeText(link); setNote('Link copied.'); }
    } catch (e) { if (e.name !== 'AbortError') setNote(`Copy this link: ${link}`); }
  };
  const act = async (promise) => { const r = await promise; setNote(r.error ? r.message : ''); };

  return (
    <main className="lobby">
      <header><p>Table code <b>{code}</b></p></header>
      <div className="rugbox">
        {seats.map((s, i) => {
          const canSit = i !== you && (!s || isHost);
          const label = s ? (i === you ? 'You' : s.name) : 'Sit here';
          return (
            <div key={i} className={`seat ${SPOTS[players][i]} ${s ? 'taken' : ''} ${s?.away ? 'away' : ''} ${isTalking(s, voice) ? 'talking' : ''}`}>
              <button className="spot" disabled={!canSit} onClick={() => act(room.sit(i))}
                aria-label={s && canSit ? `Swap seats with ${s.name}` : label}>
                <Face who={SEAT_FACES[players][i]} /><span>{label}</span>
              </button>
              {s && (s.away || i === host) && <small>{s.away ? 'away' : 'host'}</small>}
              {i !== you && <MuteButton seat={s} voice={voice} />}
            </div>
          );
        })}
        <MicButton voice={voice} />
        <div className="middle">
          <b>{here} of {players} here</b>
          {players === 4 && <span>Players facing each other are a team. {isHost ? 'Tap a seat to swap.' : 'Tap an empty seat to move.'}</span>}
        </div>
      </div>
      <div className="actions">
        <p role="status" className="or">{room.lost ? 'Connection lost. Reconnecting' : note || 'Send the link to your friends.'}</p>
        <div className="share">
          <a href={`https://wa.me/?text=${encodeURIComponent(`Join my Turuf table: ${link}`)}`} target="_blank" rel="noreferrer">WhatsApp</a>
          <button id="share" onClick={share}>{navigator.share ? 'Share link' : 'Copy link'}</button>
        </div>
        {isHost
          ? <button className="big" id="start" disabled={here < 2 || room.lost} onClick={() => act(room.start())}>
              {here < 2 ? 'Waiting for a friend' : bots ? `Start with ${bots} bot${bots > 1 ? 's' : ''}` : 'Start'}
            </button>
          : <button className="big" disabled>{seats[host]?.name ?? 'The host'} will start the game</button>}
        <button className="plain" onClick={onLeave}>Leave table</button>
      </div>
    </main>
  );
}
