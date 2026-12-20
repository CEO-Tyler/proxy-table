# To do

Made 2026-12-20 from a full check of `main` (fdec381). Each work package owns its own files, so
packages can run in parallel except where "after" says otherwise.

## What was checked

- `npm test`: 764 pass, 24 skipped. `npm run typecheck` and the client build are clean.
- Two to four browser players on `?fixtures` and `?demo`: every feature in docs/PLAYING.md and
  docs/UI-ENHANCEMENTS.md works. No console errors. Hidden cards never reached another player's page
  or socket in normal play.
- The real sets (Tyler 330, Luke 280, Caelan 55, cards.xml 36,102) load in the browser in about 4 s,
  0.2 s the second time. Every custom mana cost parses. Custom and Scryfall pictures, transform,
  meld, tokens and castable highlights work.
- Real-data tests (`COCKATRICE_DIR`): 9 fail. Causes are in packages D and H.
- Not checked: sound by ear, touch, real Chrome folder window, Windows, the exe, play over a network.

## A. Game rules and hidden information (server `game.ts`, `transform.ts`) — strongest model

1. Undo leaks hidden cards: undoing a mill puts the logged cards back on top; draw then undo is a
   free peek. Make mill, draw, look, reveal and an auto-drawing pass final, or drop the undo step
   whenever hidden cards were shown.
2. A revealed card left in the library vanishes from `revealed` when drawn, giving away the draw.
3. Card ids count up (`c1, c2…`), so an opponent can tell which draw a played card was. Use random ids.
4. A no-op `closeLook` / `hideRevealed` wipes another player's Undo (game.ts:322, 353).
5. A 400-card commander deck is refused: the server counts commanders twice (game.ts:442).
6. Reveal and mill log lines have no size limit; one player can push every update to about 1.5 MB
   and get the others disconnected. Cap line length and total log size.
7. Transform to the face already showing takes the undo step (transform.ts:22).
8. Turning a looked-at library card face down loses it from the looking list.
9. Log wording: passing for a disconnected player, coin shown as "d2", face-down token line.
10. Undoing a lobby deck change after a settings change shows the old starting life until Start.

Proof scripts for 1 to 4: `~/.cache/proxy-table-check/audit/main-audit/leaks.test.ts`.

## B. Split `game.ts` (791 lines) — after A

Add a seeded golden replay test first (about 200 messages, every view recorded), then move out
`view`, `cards`, `library`, `moves`, `lobby`, `turns`, `seats`, `undo` one at a time with the replay
unchanged. Split `game.test.ts` the same way and drop its duplicated attack block (691-769).

## C. Server transport (`server.ts`, `rooms.ts`, `playmats.ts`, `staticFiles.ts`, their tests)

1. A refused or no-op message still broadcasts a full update to everyone (server.ts:256).
2. Started rooms with nobody in them can't be evicted; two addresses can fill all 500 rooms.
3. Playmats share one 64 MB allowance with no per-room or per-address share.
4. Timing tests race under load (join timeout failed once; ping, TTL and strike tests are the same
   kind). Inject a clock or timers into `startServer`.
5. Lobby grace timers run again after shutdown; a refused join leaves its 10 s timer running.
6. Static files: follow no symlinks, serve no dot-files.
7. Missing tests: foreign seat key, X-Forwarded-For ignored, socket closing mid-broadcast.
8. Find out what address Tailscale Funnel visitors arrive from. If it is one shared address, the
   20-socket and 10-rooms-a-minute limits are shared by everyone on the public link.

## D. Card data, mana and pictures (`packages/shared`, `client/ui/castable.ts`, `client/data`)

1. **Pictures missing for 26 cards with an apostrophe in the name** (text face, no warning; hits
   commanders such as Shaquille O'Neal). Files on disk use `_`. Try both forms (imagePaths.ts:6).
2. Real-data tests (the `COCKATRICE_DIR` blocks) are hardcoded to a snapshot of the group's data.
   Make them pass on any current Cockatrice folder:
   - Read set names from `customsets/` and deck names from `decks/` instead of naming
     Tyler/Luke/Caelan (manaCost, manaSources, imagePaths tests) or the two decks.
   - Replace exact counts (Tyler 287, Luke 280 with 30 transform, Caelan 55, the exact pics folder
     list) with structural checks.
   - Move the specific-deck and specific-card assertions (deck.test.ts:316-336,
     online.node.test.ts:283-303, the Ahzidal and `Sol Ring  ` checks) onto invented fixtures in
     `packages/shared/fixtures/`.
   - Skip, not fail, when `decks/` is empty or `tokens.xml` is absent.
3. Mana text read wrongly as known: "Sacrifice this artifact and a creature", short-name prefix
   ("Sacrifice Food" on Food Chain), "can not be spent"; "Tap ~ for" not read (manaSources.ts:177-235).
4. A second mana ability with an extra cost gives a wrong "missing a color" (Mystic Gate).
5. Below 0 life every card glows yellow (affordability.ts:330).
6. A non-land with no mana cost glows green; it should be yellow (castable.ts:194).
7. 13 real-card cost forms don't parse (`{G/W/P}`, `{2/P}`, `{C/P}`…).
8. One unreadable picture folder stops the whole lookup; a failed picture never retries.
9. A card missing from the database still asks Scryfall for a picture (404).
10. Small: `imageFileName('..')`, basic-land check not limited to lands, duplicated loops, the wrong
    `{P}` comment in manaCost.ts:15, "X up to N" is a lower bound.

## E. Client connection (`client/net`, `lobby.ts`, `chat.ts`)

1. A chat message typed while disconnected is lost: clear the box only when it was sent.
2. No liveness ping: the table looks frozen after sleep.
3. After a host restart the player lands in an empty waiting room with no explanation.
4. Start landing just before Leave forgets the kept seat's key (roomClient.ts:107).
5. Duplicate names are allowed and a new name on rejoin is ignored (server side: done in A).
6. A refused fifth player sees "Joining room…" and "The room is full." together.
7. File-input folder is a snapshot: a new deck needs a re-pick and shows a raw error.

## F. Client table UI (`client/ui` except castable, `client/audio`)

1. Escape doesn't close the graveyard, exile or scry panels; an open panel blocks other pile buttons.
2. At 1366x768 the revealed strip clips opponents' battlefields, the tax badge covers the commander,
   and Leave wraps to its own line.
3. Hide on a reveal banner ends the reveal for everyone; add a local dismiss.
4. The Mana panel's "Import failed" note never clears; its buttons are rebuilt on every update and
   can swallow clicks (also zoom.ts).
5. The "tokens.xml was not found" warning shows on every join screen: show it once, less loudly.
6. Shift must be pressed after the drag starts to bottom a card; fix or document.
7. Token leaving the battlefield plays "destroyed" even when exiled.
8. No tests for lobby screen changes; demo imports server source.

## G. Docs (cheapest model)

1. docs/UI-ENHANCEMENTS.md names a branch and an `F:\` path that no longer exist.
2. START-HERE.html lacks playmats, sounds, Attack, magnification and resizing.
3. PLAYING.md: the "needs setting" list is wrong once a commander is chosen (5g Tower, Command
   Tower, Arcane Signet, Path of Ancestry now work); the 400-card line; "hold Shift".
4. design.md and tests say Tyler has 287 cards and Caelan's pictures are nested; both changed.
5. README says `npm install`; it should say `npm ci`. DECISIONS.md cites a missing report.
6. Discard the uncommitted package-lock.json change (npm-version noise only).

## H. Needs a person

Decisions:
- May a player act on an opponent's public cards (tap, take control)? The server refuses today,
  which the design's "never say no" rule forbids.
- Pass turn: design says anyone may pass with the active player's confirmation; the code lets only
  the active player pass.
- What a bare `{P}` cost means. Licence. Whether uploaded playmats break the "no art on the
  server" rule. Whether name + room code should keep being enough to take a seat.
- Whether the client should be hostable apart from the server (it always uses its own origin).

Data and assets:
- `SGA Deck.cod`, `Reality Fracture Jace.cod` and `tokens.xml` are not in
  `~/claudestuff/projects/MTG`; the real-deck tests can't run without them.
- Mickey Mouse Ring has no picture. Konahrik the Warlord 1 and 2 pictures look swapped.
- Tyler's Treasure, Food and Athlete tokens aren't linked from the cards that make them.

Hands-on:
- A real playtest; three or four people; sounds by ear; touch; Chrome's own folder window on
  Windows; building and running ProxyTable.exe; play over the Tailscale link.
