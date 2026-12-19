 # Handoff: Proxy Table

For any Claude (or person) picking this up. Last updated: 2026-12-19, after the final review.

## What this is
An online browser tabletop for Tyler and friends to play their homemade Magic proxy cards. It reads their Cockatrice data folder, does bookkeeping (draw, untap, turns, life, counters) and highlights castable cards. It never judges or blocks a play. Original name and look, not a copy of any existing product.

## State: built, not yet played for real
All 12 planned tasks, their reviews, a whole-project review and one fix round are done. 714/714 tests pass with the real Cockatrice folder, typecheck is clean, and `npm run package` builds `release/ProxyTable.exe`.

Code is on branch `2026-12-18-proxy-table`. There is no `main` branch and no git remote; nothing has been pushed or published.

**The next step is the real playtest (Tyler and one friend).** Fix what it turns up.

## Read these
0. `START-HERE.html` - Tyler's illustrated guide: hosting, joining, internet links, updating. Keep it in step with the app. Its fact sheets are `guide-facts-*.md` in the build folder. Tyler wants to send friends a link; a tunnel needs no code change and is untried. Do not build anything for it unless Tyler asks.
1. `design.md` - the approved design.
2. `docs/PLAYING.md` - how to host and play, "Known issues" and "Still to do (not tried yet)".
3. `docs/DECISIONS.md` - calls made on Tyler's behalf, and leftover minor issues.
4. `docs/superpowers/plans/2026-12-18-proxy-table.md` - the 12-task plan.
5. `.superpowers/sdd/2026-12-18-proxy-table/` - build ledger, per-task reports and screenshots. Git-ignored, so only on this PC.

## How to work on it 
- Node 26 is installed (winget, approved by Tyler). If a shell can't find it: add `C:\Program Files\nodejs` to PATH.
- `npm test`, `npm run typecheck`, `npm run server`, `npm run client`, `npm run package`.
- `npm test -w shared` does not work; use root `npm test`.
- Real-data tests run when `COCKATRICE_DIR=C:\Users\tlert\AppData\Local\Cockatrice\Cockatrice`.
- `?demo` and `?fixtures` on the Vite dev server show the app without a Cockatrice folder.
- `packages/server/src/game.ts` is large; split it before adding much to it.

## Rules
- Cockatrice data (`%LOCALAPPDATA%\Cockatrice\Cockatrice`) and `F:\Card anvil` are read-only. Never upload card art or card data.
- Ask Tyler before installing or downloading anything, or publishing or pushing anywhere.
- Launching the server or the exe on the network can raise a Windows Firewall prompt on Tyler's screen. For automated checks use `HOST=127.0.0.1`.

## Needs Tyler
- In real Chrome: choose the Cockatrice folder with each button; check load time and card pictures.
- Playtest with a friend (SGA Deck and Reality Fracture Jace).
- Set mana overrides for the cards listed in `docs/PLAYING.md`.
- Confirm the guess that a bare `{P}` cost means any one mana or 2 life.
- Decide whether "room code + your name takes back a disconnected seat" is acceptable. It also lets anyone with the code see that hand while you are away (the log says so).
