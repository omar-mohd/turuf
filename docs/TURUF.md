# TURUF — Game Development Specification

## Instructions for Claude
Build Turuf as a complete, playable, mobile-first card game. Use this document as the persistent source of truth. Read it before implementing or changing features. Work in milestones, test each milestone, and keep a progress checklist. Ask before inventing unresolved game rules. Do not claim unfinished features are working.

## Platform recommendation
Start with a responsive Progressive Web App (PWA) that works on phones and desktop and can be installed on supported devices. Design the game engine separately so a native mobile client can be added later. Prioritize a working web version before native apps.

## Suggested stack
- Frontend: React, Vite, JavaScript, responsive CSS, PWA manifest and service worker.
- Backend: Node.js, Express, Socket.IO for real-time game events.
- Database: PostgreSQL for accounts, match history and results; server-side room state with persistence for reconnection.
- Voice: WebRTC audio-only with signaling through the backend; STUN/TURN infrastructure for connectivity. Use a maintained voice service or SFU if scaling requires it.
- Testing: unit tests for game rules and integration tests for multiplayer.
- Local development: documented setup, environment variables, seed data where needed, and deployment instructions. Never commit secrets.

## Game overview
Turuf is a trick-taking card game using a standard 52-card deck without jokers. A 'Turuf' is one trick. A round contains multiple Turufs. A match contains multiple rounds.

## Players and teams
- Four-player mode: two teams of two. Teammates sit opposite each other. Players take turns clockwise.
- Two-player mode: two individual opponents. Each receives 26 cards.
- Hands are private, including between teammates. Never send another player's hand to a client.
- Both modes support bots and online play.

## Deck and ranking
Use exactly 52 unique cards, 13 in each suit: hearts, diamonds, clubs and spades.
Rank from weakest to strongest: 2, 3, 4, 5, 6, 7, 8, 9, 10, J, Q, K, A. Ace is highest. No jokers.

## Dealing and power suit
1. Shuffle the deck fairly on the server.
2. Randomly select the first power-suit chooser.
3. Deal four cards to each player.
4. The chooser selects one power suit (hearts, diamonds, clubs or spades).
5. Deal all remaining cards evenly: nine additional cards each in four-player mode, or 22 additional cards each in two-player mode.
6. The chooser leads the first Turuf.
7. A player cannot choose the power suit again until all other players have had a turn. After everyone has chosen once, randomly choose the next chooser from all players and begin a new rotation. The player who selected the power suit starts that round.
8. Only the first Turuf of each round cannot be led with a power card. Subsequent Turufs may be led with a power card.

## Playing a Turuf
1. The leader plays one legal card. Its suit is the led suit.
2. Other players play one card each, clockwise.
3. A player holding any card of the led suit MUST play that suit.
4. If a player has no card of the led suit, they may play ANY card. They are not required to play a power card, even if they have one.
5. If any power cards are played, the highest power card wins. Otherwise the highest card of the led suit wins. Off-suit non-power cards cannot win.
6. The winner earns one Turuf for their team (or themselves in two-player mode).
7. The winner leads the next Turuf.

### Examples
Power = diamonds:
- 3H, 4H, 5H, 6H: 6H wins.
- JC, KC, 3D, 8C: 3D wins, provided the player who played 3D had no clubs.
- JC, KC, 3D, AD: AD wins, provided both diamond players were void in clubs.
- 5H, KH, 2D, AS: 2D wins, provided the diamond and spade players had no hearts.

## Round and match scoring
- Four players: the first team to win seven Turufs wins the round immediately. At 6–6, the final Turuf decides the round.
- Two players: the first player to win 14 Turufs wins the round immediately.
- Stop the round as soon as the winning threshold is reached; do not require remaining cards to be played.
- Match formats: best of three rounds (first to two round wins), or first to three round wins.
- Display Turuf totals and round wins separately. Reset Turuf counts and deal a fresh deck for each new round.
- The next round begins with the player selected by the power-suit rotation.

## Features
### Game modes
- Offline: play against AI bots, with no internet required after the app is available locally.
- Private online: create or join a room using a short code; support two or four seats.
- Public online: matchmaking by player count and match format.
- Allow the host to configure mode and format before starting; lock settings once play begins.

### Interface
- Home screen, mode selection, lobby, table, results and settings.
- Mobile-first landscape and portrait layouts; clear readable cards and suit symbols.
- Four seats around a virtual table, with teammates opposite.
- Highlight the active player, led suit, power suit, legal cards and winning Turuf.
- Animate dealing, card play and collection. Include optional sound effects, avatars, scoreboard and turn countdown.
- Allow selecting a power suit after the initial four cards are dealt.
- Show only the local player's cards; show card backs for opponents and teammates.
- Provide a clear round-end and match-end screen.

### Live voice
- Audio only, no camera or video.
- Each player has a microphone toggle; when enabled, all other players in the room can hear them.
- Start muted; request microphone permission only when the user enables voice.
- Show microphone and speaking status. Allow local muting of other players.
- Handle denied permission, connection loss and reconnection gracefully.
- Keep voice restricted to the current room; do not record audio by default.
- Explain HTTPS and microphone permission requirements, plus TURN deployment for reliable connections.

### Reliability and security
- Server is authoritative for shuffle, deal, turn order, legal moves, winners and scores.
- Validate every action, room membership, turn and card ownership. Reject duplicate or illegal moves.
- Do not expose hidden cards, deck order or secrets in network messages.
- Use secure room tokens, rate limits, and authenticated reconnect tokens.
- Restore a disconnected player's seat and private hand securely. Show connection status.
- Define and confirm timeout and abandonment policies before implementing competitive matchmaking.

## AI bots
- Start with a legal-move bot, then add basic strategy.
- Bots must follow the same rules and see only their own cards and public game history.
- In team mode, bots should consider teammates and avoid wasting high cards when possible.
- Never let bots access hidden hands or deck order.

## Development milestones
1. Implement pure, deterministic game-rule functions and automated tests.
2. Build a local playable table with bots and power-suit selection.
3. Add responsive design, animations, sound settings and PWA installation.
4. Implement private rooms, authoritative real-time multiplayer and reconnection.
5. Add public matchmaking, accounts and match history.
6. Add audio-only voice rooms and microphone controls.
7. Test on mobile browsers and deploy with secure configuration.

## Acceptance tests
- Every card appears exactly once; hands are dealt evenly.
- Initial deal is four cards per player before power selection.
- Rotation prevents repeat selectors until all have selected.
- Following suit is mandatory; discarding any card is allowed only when void.
- Highest power card wins; otherwise highest led-suit card wins.
- First Turuf cannot be led with power; later Turufs can.
- Winner leads next Turuf; round ends at seven or fourteen Turufs as appropriate.
- Best-of-three and first-to-three match scoring work correctly.
- Clients cannot inspect other hands or submit illegal moves.
- Reconnection restores the correct seat without duplicating cards.
- Voice is muted by default and only reaches room members.

## Rules to confirm before finalizing edge cases
- In two-player mode, if the first player has only power cards after the initial deal, may they lead one, or should the deck be redealt?
- If the first leader has no non-power card after the full deal, what is the exception to the first-Turuf restriction?
- What should happen when a turn timer expires or a player leaves permanently?
- Are bots allowed to replace disconnected players in online matches?
- Should public matchmaking require accounts, and can guests play?
- Should voice be enabled in public matchmaking as well as private rooms?

## Working instructions
Build incrementally. First inspect the repository, propose the folder structure, and implement the rule engine with tests. Keep a README with setup and deployment instructions. Do not silently change confirmed rules. Use configurable settings for unresolved policies and ask the owner before making them permanent.
