import { useState } from 'react';
import { Home } from './Home.jsx';
import { Friends } from './Friends.jsx';
import { Table } from './Table.jsx';
import { useMatch } from './useMatch.js';
import { codeInLink } from './useRoom.js';

// `npm run build:solo` makes a bots-only page for places without the game server.
const ONLINE = import.meta.env.MODE !== 'solo';

// A table link pasted into an open page changes only the address, so load it afresh.
if (ONLINE) addEventListener('hashchange', () => { if (codeInLink()) location.reload(); });

export function App() {
  const game = useMatch();
  const [friends, setFriends] = useState(ONLINE && codeInLink() !== null);
  if (friends) return <Friends onExit={() => { history.replaceState(null, '', location.pathname); setFriends(false); }} />;
  if (game.playing) return <Table game={game} />;
  return (
    <Home onPlay={game.start} onContinue={game.canContinue ? game.resume : null}
      onFriends={ONLINE ? () => setFriends(true) : null} />
  );
}
