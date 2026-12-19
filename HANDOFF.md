# Handoff: Proxy Table

For any Claude (or person) picking this up. Last updated: 2026-12-19, during Task 12.

## What this is
An online browser tabletop for Tyler and friends to play their homemade Magic proxy cards. It reads their Cockatrice data folder, does bookkeeping (draw, untap, turns, life, counters) and highlights castable cards. It never judges or blocks a play. Original name and look, not a copy of any existing product.

## Read these, in order
1. `design.md` - the approved design (binding).
2. `docs/superpowers/plans/2026-12-18-proxy-table.md` - 12-task plan.
3. `.superpowers/sdd/2026-12-18-proxy-table/progress.md` - ledger: rulings and every deferred minor. Git-ignored, so it exists only on this PC.
4. Per-task `task-N-brief.md` / `task-N-report.md` in the same folder (reports document the public APIs).

## State
- Repo `F:\Claude Cockatrice`, branch `2026-12-18-proxy-table`. Never commit on main.
- Tasks 1-9: done, reviewed, committed (shared logic, game server, WebSocket server, browser data layer).
- Task 10 (table UI): done, reviewed, committed (0f4bfa3, 784a160). `?demo` in the Vite dev server shows a sample game.
- Task 11 (lobby + networking): done, reviewed, committed (1f5f8e0, c5de63a).
- Task 12 (packaging + `docs/PLAYING.md`): in progress. Brief: `task-12-brief.md`, extra requirements: `task-12-rulings.md`.
- Final whole-branch review and its one fix round: not started (see `references/final-review.md` in the subagent-driven-development skill).
- If an agent died mid-task, its work is uncommitted in the tree: run `git status`, treat it as unreviewed, finish it.

## How to work on it
- Node 26 is installed (winget, approved by Tyler). If a shell can't find it: add `C:\Program Files\nodejs` to PATH.
- `npm test`, `npm run typecheck`, `npm run server`, `npm run client`, `npm run build -w @proxytable/client`.
- `npm test -w shared` does not work; use root `npm test`.
- Real-data tests run when `COCKATRICE_DIR=C:\Users\tlert\AppData\Local\Cockatrice\Cockatrice`.
- Process used: superpowers:subagent-driven-development (builder, then reviewer, per task). Tyler chose this.

## Rules
- Cockatrice data (`%LOCALAPPDATA%\Cockatrice\Cockatrice`) and `F:\Card anvil` are read-only. Never upload card art or card data.
- Ask Tyler before installing or downloading anything, or publishing/pushing anywhere. Nothing has a git remote.

## Notes for Task 11 (client networking)
Join only once the user clicks join (server closes unjoined sockets after 10 s, code 4000). Never auto-reconnect on close code 4001 (seat taken over). Back off on 1008. `view.turn` is null in the lobby. A deck that parses to 0 cards is an error.

Friends open `http://HOST:8787`, which is not a secure context (no `showDirectoryPicker`, Cache Storage or `crypto.randomUUID`), and Chrome likely refuses AppData folders in that picker anyway. So an `<input webkitdirectory>` folder choice must always be offered, and the server should serve `packages/client/dist` by default.

## Notes for Task 12
`server/main.ts` should read MAX_ROOMS, ROOM_TTL_MS, MAX_SOCKETS_PER_ADDRESS, MAX_ROOM_CREATES_PER_MINUTE from env and pass them to `startServer`. `tsx` is only a dev dependency, so packaging must bundle or compile.

## Needs Tyler (no agent can do these)
- In real Chrome: pick the Cockatrice folder through the picker, confirm Chrome allows the AppData folder, check load times and card art.
- Playtest with a friend (SGA Deck and Reality Fracture Jace).
- Set mana overrides for cards the app can't read: 5g Tower, Command Tower, Skaal VIllage, All Star Arena, Windhelm, Nordic Barrow, Apocrypha, Red Mountain, Skyrim Map, Soul Cairn, Sovngarde, Arcane Signet, Championship Champagne, Jarl Balgruuf, NBA Finals Ring, Ring of Sol Rings, Soul Gem.
- Confirm the guess that a bare `{P}` cost means one mana of any color or 2 life.
