# Tidecrown

An isometric turn-based strategy game for the browser. Twenty tribes, 58 techs across five branches, five ages, nine kinds of terrain, five climates, maps up to 30×30, land and sea units, monuments and diplomacy. All art is drawn in code.

**Play:** https://plzgimmeaname.github.io/tidecrown/

## Modes

- **Pass and play:** up to six humans and bots on one device, with a handoff screen between humans.
- **Online:** host a room, share the six-character code, and fill empty seats with bots.

## Controls

Tap a unit, then a marked tile. Drag to pan, scroll or pinch to zoom. `N` next unit, `T` tech tree, `E` end turn, `Esc` close.

## Develop

```sh
npm install
npm run dev
npm test
```

Pushing to `main` tests, builds and deploys to GitHub Pages.

## Online play

Rooms live in Firestore (project `tidecrown-c954e8`) with anonymous sign-in. A game is its setup plus an append-only log of moves, which every client replays. Deploy rule changes with `firebase deploy --only firestore,auth`.

Limits:

- Every client holds the full game state, so fog of war can be bypassed by someone who reads it in developer tools. Play with people you trust.
- Bot turns are run by the host, or by another player's browser after 20 seconds. Someone has to be connected.
- A seat belongs to one browser. Clearing its site data loses the seat.
