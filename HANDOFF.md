# Handoff: Proxy Table

For whoever picks this up. Last updated: 2026-12-20.

## What this is

An online browser tabletop for Tyler and friends to play their homemade Magic proxy cards. It reads
each player's own Cockatrice folder, does bookkeeping (draw, untap, turns, life, counters) and
highlights castable cards. It never judges or blocks a play. Original name and look, not a copy of
any existing product.

## Get going

1. Install [Git](https://git-scm.com) and [Node.js](https://nodejs.org) 22 or newer. Building
   `ProxyTable.exe` needs Windows and Node 25.5 or newer.
2. Clone and check:
   ```
   git clone https://github.com/CEO-Tyler/proxy-table
   cd proxy-table
   npm ci
   npm test
   npm run typecheck
   ```
   Every test should pass; those that need a real Cockatrice folder are skipped.
3. See it with no Cockatrice folder: run `npm run server` and `npm run client` in two terminals, then
   open the Vite address with `?demo` (sample table) or `?fixtures` (real multiplayer with invented
   decks; open two tabs and join the same room code).
4. Play for real: have Cockatrice with its card database downloaded (run Oracle), the group's custom
   sets in `customsets\`, their pictures in `pics\CUSTOM\<Set>\`, and decks in `decks\`. **The
   sets, pictures and decks are not in this repo**: get them from the group. Then follow
   [docs/PLAYING.md](docs/PLAYING.md).

Tyler's public game link (Tailscale Funnel from Tyler's PC) is https://gametable.tail947478.ts.net.
It works only while Tyler's server is running. Pushing code here does not update it.

## State

Everything in [docs/PLAYING.md](docs/PLAYING.md) and [docs/UI-ENHANCEMENTS.md](docs/UI-ENHANCEMENTS.md)
is built, covered by automated tests, and was driven in a headless browser with two to four players
and with the group's real sets. It has **not** been played in a full real game.

Not tried yet: a real playtest with friends, hearing the sounds, touch screens, Windows and
`ProxyTable.exe` since the last round of fixes, Chrome's own folder window, and play over the
internet link.

Open work, decisions waiting on Tyler and known limits are in [TODO.md](TODO.md).

**Rules engine (in progress, branch `feature/rules-engine`).** The table is manual today. A
Commander-only rules engine that also reads card text is being built in stages as a new pure package,
`packages/rules`, with the manual table kept as a room setting. The architecture, the stages and the
decisions still open are in [docs/RULES-ENGINE.md](docs/RULES-ENGINE.md).

## Map

- `packages/shared`: pure logic (Cockatrice XML, mana costs and sources, affordability, decks,
  picture paths, protocol types). `fixtures/` holds invented sets and decks for tests.
- `packages/rules`: the rules engine being built (pure, no Node or DOM). So far the contract:
  state and ability types, card library, prompts, actions, seeded generator, the test DSL in
  `src/testing/scenario.ts`, and `src/contracts.ts`, which says what each module still to be
  written must export. The modules themselves are stubs that throw "not implemented".
- `packages/server`: authoritative WebSocket server.
  - `src/game.ts` routes messages; the rules are in `src/game/` (view, cards, seats, library, moves,
    lobby, turns, undo). `game/view.ts` decides what each seat may see.
  - `src/server.ts`, `rooms.ts`, `playmats.ts`, `rateLimit.ts`: transport, rooms and limits.
  - `src/clock.ts`: injectable timers (`realTimers`, `ManualClock`).
- `packages/client`: Vite, plain DOM, no framework. `data/` reads the folder, `net/` is the
  connection, `ui/` the screens. New table features register through `ui/features.ts`,
  `ui/tableFeatures.ts` and `ui/settingsDialog.ts`. `testing/` has the fake DOM and file system.
- `design.md`: the approved design. `docs/DECISIONS.md`: judgment calls made while building.
  `docs/superpowers/plans/`: the original plan. `START-HERE.html`: the illustrated player guide.

## Working notes

- Commands and the rules that must not be broken are in [CLAUDE.md](CLAUDE.md).
- Real-data tests run when `COCKATRICE_DIR` points at a Cockatrice folder. They read whatever it
  holds and skip when `decks/` or `tokens.xml` is missing.
- `game/golden.test.ts` compares a scripted game against a saved snapshot. If a rule change is meant
  to alter it, update the snapshot on purpose and say so in the commit.
- Listening on the network can raise a Windows Firewall prompt; use `HOST=127.0.0.1` for checks.
- The main line of work is `main` on GitHub. `fix/todo-round-1` holds the December 2026 fix round
  and is waiting to be merged.
