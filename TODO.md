# To do

What is still open. Made 2026-12-20 from a full check of `main` (fdec381), updated the same day after the
first fix round (branch `fix/todo-round-1`). Items fixed in that round were removed; see
"Done in this round".

## What was checked

- Before the fix round, on `main` (fdec381): `npm test` 764 pass, 24 skipped; `npm run typecheck` and
  the client build clean. Two to four browser players on `?fixtures` and `?demo`: every feature in
  docs/PLAYING.md and docs/UI-ENHANCEMENTS.md worked, with no console errors, and hidden cards never
  reached another player's page or socket in normal play.
- The real sets (Tyler 330, Luke 280, Caelan 55, cards.xml 36,102) load in the browser in about 4 s,
  0.2 s the second time. Custom and Scryfall pictures, transform, meld, tokens and castable highlights
  work.
- 9 real-data tests failed on that check because they named the group's own sets, decks and counts. They
  now read whatever `COCKATRICE_DIR` holds and pass on the local copy (928 pass, 1 skipped).
- Not checked: sound by ear, touch, real Chrome folder window, Windows, the exe, play over a network.

## Done in this round

- **A, game rules and hidden information:** undo is final after a draw, look, mill, reveal or drawing pass;
  revealed cards stay revealed when drawn or put back; card ids are random; no-op closeLook and
  hideRevealed leave undo alone; a 400-card deck with its commander in the list is accepted; log lines and
  total log size are capped; log wording (heads/tails, passing for a disconnected player, face-down token).
- **C, server transport:** a refused or no-op message no longer sends everyone a full update; abandoned
  rooms can be evicted at the room limit; solo started games are kept 5 minutes; playmats have a per-room
  share and are freed when a room is empty; timers are injectable (`clock.ts`) and the timing tests use
  them; no seat countdowns after shutdown; a refused join restarts its timer; no dot-files or links out of
  `STATIC_DIR`; tests for a foreign seat key, X-Forwarded-For and a socket closing mid-broadcast.
- **D, card data, mana and pictures:** pictures for names with an apostrophe; Phyrexian hybrid costs
  (`{G/W/P}`, `{2/P}`, `{C/P}`) and hybrids written without braces; mana text read more carefully
  (`can not be spent`, "this artifact and a creature", short names, "Tap ~ for"); partly read sources make
  cards yellow and are listed in the Mana panel; no-cost spells are yellow; below 0 life is judged
  normally; "X of at least N"; one unreadable picture folder no longer hides the others; failed pictures
  are retried; unknown cards skip Scryfall; real-data tests no longer name the group's sets or decks.
- **E, client connection:** the table reconnects after sleep or a network return; a lost seat after a host
  restart is explained; an unsent chat message stays in the box; the seat key is forgotten only when the
  server confirms Leave; names are unique per room and a rejoin can rename; a refusal no longer shows
  next to "Joining room…"; a deck that cannot be read says to choose the folder again; the folder screen
  says an upload-style folder is a snapshot; tests for the lobby screens.
- **F, table UI:** Escape closes the pile viewer, look panel and token picker; opponent pile buttons stay
  usable; revealed cards sit beside an opponent's battlefield; the tax badge hangs below the commander;
  Leave stays on the header line; the reveal banner has a local close button; Mana panel and zoom
  buttons are no longer rebuilt on each update; Shift before or during the drag bottoms a card; a token
  you exile plays the exile sound.
- **B, game.ts split:** `game.ts` now routes messages and the rules live in `packages/server/src/game/`;
  a golden replay test and a hidden-information property test guard it; `game.test.ts` split to match.
- **G, docs:** PLAYING.md, UI-ENHANCEMENTS.md, START-HERE.html, HANDOFF.md, README.md, DECISIONS.md and
  design.md brought up to date; `npm ci` instead of `npm install`; two toolbar tooltips corrected.

## C. Server transport

1. Behind Tailscale Funnel every visitor arrives from 127.0.0.1, so all of them share the 20-socket and
   10-rooms-a-minute limits. Add TRUST_LOOPBACK_PROXY, an opt-in that trusts X-Forwarded-For when the
   connection comes from a loopback proxy. Source: tailscale `ipn/ipnlocal/serve.go`
   (`addProxyForwardedHeaders`). Test it with a real Funnel.
2. Env settings for the new options: `soloRoomTtlMs` (default 5 minutes) and `maxPlaymatBytesPerRoom`
   (about 1.4 MB). `main.ts` does not read them yet; add them to the Host settings table in PLAYING.md.
3. `applyMessage` could report whether anything changed, so the server need not hash each view to
   find out.

## D. Card data

1. 7 cost symbols in the joke sets still do not parse (those cards glow yellow).
2. Transforming to the original face by its ref leaves the card marked as transformed
   (`transform.ts`).

## F. Client

4. At 1366x768 with four players the "You are revealing" banner wraps and covers opponents' names and
   Attack buttons until closed (`ui/styles.css` `.reveal-banner`).
5. At 1366x768 the "tax N" badge wraps and is cut off in your own Command box (`.badge.tax`); it is
   fine on an opponent's commander.
6. After a refused action the log can stop following new lines until scrolled down (`ui/chat.ts:33`).
7. The look panel overlaps an opponent's pile buttons in the two-player layout.
1. The "tokens.xml was not found" warning shows on every join screen: show it once, less loudly.
2. An opponent's token leaving the battlefield plays "destroyed" even when exiled. The server log would
   have to say where it went.
3. The client demo imports server source (`?demo`).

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
- The copy of the group's data used for this check had no decks and no `tokens.xml`, so the real-data
  tests ran against stand-in decks only. Run them once against a full Cockatrice folder.
- Mickey Mouse Ring has no picture. Konahrik the Warlord 1 and 2 pictures look swapped.
- Tyler's Treasure, Food and Athlete tokens aren't linked from the cards that make them.

Hands-on:
- A real playtest; three or four people; sounds by ear; touch; Chrome's own folder window on
  Windows; building and running ProxyTable.exe; play over the Tailscale link; the new reconnect after
  sleep in a real browser.
