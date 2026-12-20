# Handoff: Proxy Table

For any Claude (or person) picking this up. Last updated: 2026-12-19.

## What this is

An online browser tabletop for Tyler and friends to play their homemade Magic proxy cards. It reads
each player's own Cockatrice folder, does bookkeeping (draw, untap, turns, life, counters) and
highlights castable cards. It never judges or blocks a play. Original name and look, not a copy of
any existing product.

## Get going

1. Install [Git](https://git-scm.com) and [Node.js](https://nodejs.org) 22 or newer. Building
   `ProxyTable.exe` needs Windows and Node 25.5 or newer (built here with Node 26).
2. Clone and check:
   ```
   git clone https://github.com/CEO-Tyler/proxy-table
   cd proxy-table
   npm ci
   npm test
   npm run typecheck
   ```
   Expect every test to pass (those that need a real Cockatrice folder are skipped).
3. See it with no Cockatrice folder: run `npm run server` and `npm run client` in two terminals, then
   open the Vite address with `?demo` (sample table) or `?fixtures` (real multiplayer with invented
   decks; open two tabs and join the same room code).
4. Play for real: have Cockatrice with its card database downloaded (run Oracle), the group's custom
   sets in `customsets\`, their pictures in `pics\CUSTOM\<Set>\`, and decks in `decks\`. **The full
   sets, pictures and decks are not in this repo** (only a few sample cards): get them from the group.
   Then follow [docs/PLAYING.md](docs/PLAYING.md).

Tyler's public game link (Tailscale Funnel from Tyler's PC) is https://gametable.tail947478.ts.net.
It works only while Tyler's server is running. Pushing code here does not update it.

## State

Built and tested by machine, not yet played in a full real game. The original 12 tasks, then
resizable panels, hover magnify, opponent card backs, sounds with custom files and volumes, shared
playmats, an Attack button and commander-colour mana are all in.
[docs/UI-ENHANCEMENTS.md](docs/UI-ENHANCEMENTS.md) says how to check the newer ones.

**Not tried yet:** a real playtest with friends, three or four players, hearing the sounds, touch
screens, play over the internet link, and choosing the real Cockatrice folder through Chrome's
folder window.

**Loose ends**
- Cards the app can't read need "Set what this taps for…" (list in `docs/PLAYING.md`).
- A bare `{P}` cost is guessed to mean any one mana or 2 life. Tyler has not confirmed it.
- "Room code + your name takes back a disconnected seat" also lets anyone with the code see that
  hand while you are away (the log says so).
- Playmats: someone with the link could fill the server's 64 MB allowance with throwaway rooms, and
  swapping pictures repeatedly could slow another player's connection.
- A token leaving the battlefield plays the "destroyed" sound even if it was exiled.
- There is no licence file, so the code is all rights reserved until Tyler adds one.

## Map

- `packages/shared`: pure logic (Cockatrice XML, mana, affordability, decks, protocol types).
- `packages/server`: authoritative WebSocket server. It holds hidden information; never send a
  client what its player may not see. `src/game.ts` is large: split it before adding much.
- `packages/client`: Vite, plain DOM, no framework. New table features register through
  `ui/features.ts`, `ui/tableFeatures.ts` and `ui/settingsDialog.ts`.
- `design.md`: approved design. `docs/DECISIONS.md`: judgment calls and minor leftovers.
  `docs/superpowers/plans/`: the original plan. `START-HERE.html`: the illustrated player guide
  (it does not cover the newest features yet).

## Working notes

- `npm test -w shared` does not work; use the root `npm test`.
- Real-data tests run when `COCKATRICE_DIR` points at a Cockatrice folder. Some expect this group's
  own cards, so they may fail on another PC's data.
- The app must work over plain `http://` (no secure-context-only browser APIs).
- Treat the Cockatrice folder as read-only.
- For automated checks start the server with `HOST=127.0.0.1`; listening on the network can raise
  a Windows Firewall prompt.
- The main line of work is the `main` branch on GitHub.
