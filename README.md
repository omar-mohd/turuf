# Turuf

A trick-taking card game with a power suit, for phones and computers. Play the bots, or play with friends from a link. The full specification is in `docs/TURUF.md`.

## Run it

Needs Node 22 or newer.

    npm install
    npm run build
    npm start          # http://localhost:3000, page and games together

    npm run dev        # development: game server plus live-reloading page
    npm test           # rules, bots and online tables
    npm run test:browser # joining, voice and leaving, in your installed Chrome
    npm run build:solo # bots-only page in dist-solo, needs no server

`PORT` sets the port. No secrets are needed to run it; voice has two optional ones, below.

## Host it

`render.yaml` describes one small server for Render: connect the repository there as a Blueprint. Any host that runs Node and allows WebSockets works. Run a single instance, because games live in its memory. A restart, or a free server going to sleep, ends the games in progress.

## Voice

Players at an online table can talk by tapping the mic. Microphones start off, nothing is recorded, and the sound goes straight between browsers, so players' browsers learn each other's network addresses. A pair only connects once one of them turns a mic on.

- Browsers allow microphones only on an https address (or localhost). Render provides https.
- Some networks block direct connections. To relay sound for those, create a TURN key in Cloudflare Realtime and set `TURN_KEY_ID` and `TURN_KEY_TOKEN` on the server. Never commit them.
- Phones may cut the sound when the screen locks or the player switches apps. The screen is kept on while the mic is on, where the browser allows it.

## How it is built

- `src/engine`: pure rules, used by both the browser and the server.
- `src/bots`: bots, which see only their own hand and public play.
- `server/rooms.js`: private tables. The server shuffles, deals and checks every move, and sends each person only their own cards.
- `server/app.js`: connections, seat keys and limits.
- `server/ice.js`: addresses for voice, and the optional relay.
- `src/ui/voice.js`: live voice between browsers.
- `src/ui`: screens. `useMatch.js` runs a bots game on the device; `useRoom.js` plays at an online table.

## Rules the specification left open

Confirmed by Omar:
- A leader holding only power cards may lead one to the first Turuf.
- A 13-13 two-player round goes to the winner of the last Turuf.
- When someone drops out, the game waits. Anyone may let a bot play for them, and they get the seat back when they return.

Working choices:
- Within a rotation, the next seat clockwise picks the power suit (`DEFAULT_RULES` in `src/engine/match.js`).
- No accounts: a nickname plus an eight-character code or link.
- The host can start with two or more people, and bots fill the empty seats.
- There is no turn timer.
