# Turuf

A trick-taking card game with a power suit, for phones and computers. Play the bots, or play with friends from a link. The full specification is in `docs/TURUF.md`.

## Run it

Needs Node 22 or newer.

    npm install
    npm run build
    npm start          # http://localhost:3000, page and games together

    npm run dev        # development: game server plus live-reloading page
    npm test           # rules, bots and online tables
    npm run build:solo # bots-only page in dist-solo, needs no server

`PORT` sets the port. There are no secrets to configure.

## Host it

`render.yaml` describes one small server for Render: connect the repository there as a Blueprint. Any host that runs Node and allows WebSockets works. Run a single instance, because games live in its memory. A restart, or a free server going to sleep, ends the games in progress.

## How it is built

- `src/engine`: pure rules, used by both the browser and the server.
- `src/bots`: bots, which see only their own hand and public play.
- `server/rooms.js`: private tables. The server shuffles, deals and checks every move, and sends each person only their own cards.
- `server/app.js`: connections, seat keys and limits.
- `src/ui`: screens. `useMatch.js` runs a bots game on the device; `useRoom.js` plays at an online table.

## Rules the specification left open

Confirmed by Omar:
- A leader holding only power cards may lead one to the first Turuf.
- A 13-13 two-player round goes to the winner of the last Turuf.
- When someone drops out, the game waits. Anyone may let a bot play for them, and they get the seat back when they return.

Working choices:
- Within a rotation, the next seat clockwise picks the power suit (`DEFAULT_RULES` in `src/engine/match.js`).
- No accounts: a nickname plus a six-character code or link.
- The host can start with two or more people, and bots fill the empty seats.
- There is no turn timer.
