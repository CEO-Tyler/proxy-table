# Proxy Table

An online browser tabletop for a group's homemade Magic cards. It reads each player's Cockatrice
folder and does the bookkeeping. Read `HANDOFF.md` for setup, state and the code map; open work is
in `TODO.md`.

## Commands

- `npm ci` to install (not `npm install`: it rewrites the lockfile).
- `npm test` and `npm run typecheck` from the root; both must pass before a commit.
  `npm test -w <package>` does not work. One file: `npx vitest run <path>`.
- `COCKATRICE_DIR=<folder> npm test` also runs the tests that read a real Cockatrice folder.
- `npm run server` and `npm run client`; open the Vite address with `?fixtures` or `?demo`.
  For automated checks start the server with `HOST=127.0.0.1`.

## Rules

- The manual table never blocks or corrects a play. Do not add refusals of game actions to it.
  The rules engine (`packages/rules`, see `docs/RULES-ENGINE.md`) may refuse, but every game state
  must stay correctable by the players.
- `packages/rules` is pure: no Node or DOM APIs, state is plain JSON, randomness comes from the
  seeded generator in the state. Cite Comprehensive Rules numbers in comments (`CR 704.5g`); never
  copy rules text into the repo.
- The server never sends a player what they may not see (hands, library order, face-down cards).
  `game/golden.test.ts` and `game/hiddenInfo.test.ts` guard this: keep both passing.
- Card art stays on the player's machine. In the manual table only card name, set and number go to
  the server. In rules mode the rules text of a player's own deck is sent too; the server keeps it in
  memory for the room's lifetime and never writes it to disk or logs.
- The app is for one friend group of about ten people, never public. Prefer simple and correctable
  over hardened.
- The client must work over plain `http://`: no secure-context-only browser APIs.
- Treat any Cockatrice folder as read-only.
- Tests never name the group's own sets, decks, cards or counts; use the invented files in
  `packages/shared/fixtures/`. Server timing tests use the manual clock, never real waits.
- Docs for players (`docs/PLAYING.md`, `START-HERE.html`) are written for non-programmers.
