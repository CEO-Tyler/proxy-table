# To do

Open work as of 2026-12-21. Remove an item when it is done; the history is in git.

## From playtests (20 and 21 December 2026)

Taken from the group's own notes. Priorities are theirs where they gave one. Causes marked "guess"
have not been looked into yet.

Bugs in a rules game:
1. Planeswalkers go straight to the graveyard when they resolve. Guess: they enter without their
   loyalty counters (CR 306.5b), so the 0-loyalty rule (CR 704.5i) removes them.
2. "Each other creature you control that's a Fungus or Saproling gets +1/+1" gave a Saproling
   nothing. The static ability is not applied; check how the line is read.
3. A Treasure token could not be sacrificed for mana.
4. A trigger that adds X mana "in any combination of colors", restricted to casting spells and kept
   until end of turn, gave no mana and did not ask for it to be done by hand.
5. Once in the attack step, the fix tool cannot take the game back to an earlier step. A fix must
   always be able to.
6. A token made by a real Magic card (a 3/3 Beast) was drawn by the app instead of using the
   token's own picture from the card database.

Bugs when watching:
7. Playmats do not update live for a watcher.
8. A watcher sees their own playmat instead of the watched player's.
9. Opening the watched player's graveyard or exile labels the window as "yours".

Wanted, in the group's order:
10. Very high: a bell button to ding another player.
11. A played card should pop up large enough that nobody skips past it by mistake.
12. A compendium: hovering a keyword says what it does.
13. Watchers may see players' hands, at least as a room setting.
14. Low: make it obvious which card was just drawn.
15. Low: house rules in the room settings, starting with how many free mulligans.
16. Very low: suggest "keep" or "mulligan" for an opening hand (lands and ramp).
17. Ideas: a playmat slideshow from a folder of pictures; see the table from another player's side
    by clicking their board, or follow whoever's turn it is.

Already there: a Commander deck check (asked for as "super low priority"). The waiting room of a
rules table and the deck editor both list what makes a deck illegal, including colour identity.
It is advice only and does not yet run for a free table.

## Rules engine

State and design are in `docs/RULES-ENGINE.md`; what the text reader cannot read yet is counted in
`packages/rules/src/text/gaps.ts`.

- Needs a playtest by people. Only scripted browser games have been played.
- Not built: crew, cascade, storm, kicker, convoke, copying spells, extra turns and combats, casting
  without paying a mana cost (suspend-style cards), state triggers, "becomes a ..." and "loses all
  abilities" effects, monarch, dice, control exchange, enchant player. Each resolves by hand.
- Simplified on purpose (see the stage notes in the design doc): dependencies between continuous
  effects (CR 613.8), choosing between replacement effects (616.1), prevention shields (615),
  distinct targets (601.2c), sagas (714.4), "choose another player" read as "choose an opponent".
- Prompt kinds never seen in a real browser: divide, replacement, choosePlayer, chooseColor,
  chooseNumber, chooseType, legend, confirmReading. Unit tests cover them.
- A long random run once reported "newId: the generator keeps repeating itself" while casting
  (seed 144 of a 300-game scan, before the last fixes). Not reproduced since; not explained.
- Client: after a whole-library look fix the search panel returns on every library change until a
  shuffle fix; no yield action ("pass until something happens" stands in); the lobby summary and
  the deck report use different words; spectators' life buttons look active; little animation.
- `npm test` takes about 25 s now, up from about 7 s. The property tests are the bulk.

## Server

1. Behind Tailscale Funnel every visitor reaches the server from 127.0.0.1, so everyone on the public
   link shares the 20-socket and 10-rooms-a-minute limits. Add `TRUST_LOOPBACK_PROXY`, an opt-in
   that trusts `X-Forwarded-For` when the connection comes from loopback (tailscale sets it in
   `ipn/ipnlocal/serve.go`, `addProxyForwardedHeaders`). Check it with a real Funnel.
2. `soloRoomTtlMs` (5 minutes) and `maxPlaymatBytesPerRoom` (about 1.4 MB) have no environment
   setting. Add them to `config.ts` and to the Host settings table in docs/PLAYING.md.
3. `applyMessage` could report whether anything changed, so the server need not hash every view.
4. Transforming to the original face by its ref leaves the card marked as transformed
   (`transform.ts`).
5. Someone with the link can still fill the 64 MB playmat allowance with dozens of open rooms.
6. The server log does not say where a token went, so an opponent's exiled token plays the
   "destroyed" sound.

## Client

1. At 1366x768 with four players the "You are revealing" banner covers opponents' names and Attack
   buttons until closed (`ui/styles.css`, `.reveal-banner`).
2. At 1366x768 the "tax N" badge is cut off in your own Command box (`.badge.tax`).
3. The look panel overlaps an opponent's pile buttons in the two-player layout.
4. After a refused action the log can stop following new lines until scrolled down (`ui/chat.ts`).
5. The "tokens.xml was not found" warning shows on every join screen: show it once, less loudly.
6. The demo (`?demo`) imports server source.

## Card data

1. Seven cost symbols from joke sets do not parse; those cards glow yellow.
2. Cards whose mana the app can't read need "Set what this taps for…" (list in docs/PLAYING.md).

## Needs a person

Decisions for Tyler:
- May a player act on an opponent's public cards (tap, take control)? The server refuses today,
  which the design's "never say no" rule forbids.
- Pass turn: the design says anyone may pass with the active player's confirmation; the code lets
  only the active player pass (anyone, if that player is disconnected).
- What a bare `{P}` cost means. Today: any one mana, or 2 life.
- Whether a name alone should stay enough to take back a disconnected seat (it shows that hand). With the
  room list, anyone who can open the address sees every room and its players' names.
- Watching a free table: the watcher's table is the ordinary one with the own area and the controls
  hidden by CSS; a rules table watched in a 480-pixel window is cramped.
- Whether uploaded playmats break the "no art on the server" rule.
- Whether the client should be hostable apart from the server.

Data:
- The real-data tests have only run against stand-in decks and without `tokens.xml`. Run them once
  against a full Cockatrice folder.
- Mickey Mouse Ring has no picture. Konahrik the Warlord 1 and 2 pictures look swapped.
- Tyler's Treasure, Food and Athlete tokens aren't linked from the cards that make them.

Hands-on:
- A real playtest with three or four people; sounds by ear; touch; Chrome's own folder window on
  Windows; building and running `ProxyTable.exe`; play over the Tailscale link; reconnect after a
  real sleep.
