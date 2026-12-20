# Proxy Table — design (working title)

Status: draft for approval. Marked **[you]** = decided by Tyler in conversation; **[my call]** = chosen by me, change freely.

## Intent and why
Tyler and friends play Magic: The Gathering with homemade proxy cards (sets "Tyler", "Luke", "Caelan", made in Card Anvil, played in Cockatrice). Cockatrice lets them load any card image but makes them do all the bookkeeping by hand. Moxgate does the bookkeeping (auto-draw, untap, "what can I afford") but only knows real cards. This project is a **simplified, original browser tabletop** that does Moxgate's bookkeeping for *their* cards, played online with friends. It is not a copy of Moxgate's design or branding. **[my call]** It gets its own name and look.

## Goals
- Load the group's Cockatrice data as-is: custom sets, the full card database, and `.cod` deck files. **[you]**
- Online multiplayer, 2–4 players, one game room per game, joined with a room code. **[you]**
- Bookkeeping help: setup and shuffle, opening hand and mulligan, draw step, untap step, turn and phase tracker, life totals, commander zone and commander tax. **[you]**
- Affordability: highlight which cards in hand can be cast with your currently untapped mana. **[you]**
- Manual play otherwise: players move, tap, flip, and tuck cards themselves.

## Non-goals

> 2026-12-20: the first non-goal below no longer holds. A Commander-only rules engine is being built
> beside the manual table; see `docs/RULES-ENGINE.md`. The manual table keeps every rule in this document.

- No rules engine: no stack, priority, triggers or targeting. Forge and XMage need each custom card scripted, which is out of scope. **[you]**
- No AI opponents, no deck builder, no accounts or matchmaking, no card creation (Card Anvil does that).
- No mobile layout in v1. **[my call]**

## Anti-goals (failure even if it "works")
- The app blocks or "corrects" a legal-but-weird play. Homebrew cards break normal rules; the app must never say no.
- Custom card art or the group's card data gets uploaded to or hosted on a server.
- Setup takes more than a minute of clicking once the folder is chosen.

## Constraints and facts found (read from Tyler's machine)

_Note, 2026-12-20: these facts date from the first reading of the data. `Tyler.xml` now has 330 cards, not 287. The image code looks in both `pics\CUSTOM\<Set>\` and the nested `pics\CUSTOM\<Set>\<Set>\`, so either layout works whatever Caelan's folder holds today. Tests no longer depend on these numbers. The approved design below is otherwise unchanged._
- Data root: `C:\Users\tlert\AppData\Local\Cockatrice\Cockatrice\` (path is in `settings\paths.ini`).
- `customsets\Tyler.xml` (287 cards), `Luke.xml` (280), `Caelan.xml` (55): Cockatrice card database v4 XML. Per card: name, text, `type`, `maintype`, `manacost` (e.g. `1WU`, or `{B/R}{B/R}`, `1{P}{P}{P}{P}{P}`, `{X}`), `cmc`, `colors`, `coloridentity`, `pt`, `loyalty`, rarity, set number.
- Layouts: normal (all of Tyler/Caelan), transform (30 in Luke), meld (2 in Luke). Back faces and token makers use `<related attach="transform">Name</related>` or `<related>Name</related>`. Tokens have `<token>1</token>`.
- `cards.xml` (60 MB, 36,102 cards, MTGJSON-based) is the real-card database, same schema. `tokens.xml` has real tokens. Players say they always keep these up to date. **[you]**
- Custom card images: `pics\CUSTOM\<Set>\<name>.jpg|png` (mixed formats; Caelan's are nested one level deeper at `pics\CUSTOM\Caelan\Caelan\`). Filenames replace characters illegal on Windows with `_` (deck card "Buzzer Beater_ Final Possession").
- Real-card images are **not** readable as named files: Cockatrice keeps them in an opaque Qt disk cache (`cache\downloaded\data8\...`).
- Decks: `decks\*.cod` XML, cards listed as `name` + `setShortName` + `collectorNumber`, plus format (e.g. commander) and a `main`/side zone. Currently two decks.
- What a land or artifact taps for exists only as rules text (`{T}: Add {C}.`), not as data. Some are conditional ("any color in your commander's color identity").
- Python and Node are not installed on this machine; the dev tooling must either bring its own or avoid them. The server will be run by a friend, so it must be easy to start (single command / single executable).

## Approaches considered
1. **Browser app reading Cockatrice files directly + small relay server** — chosen. Least work, no install for players, files stay in Cockatrice format so everyone can still play in Cockatrice.
2. Fork Cockatrice (C++/Qt) — networking and image handling exist, but adding the mana/turn logic to a large foreign codebase is slow, and the server (Servatrice) is where hidden-zone authority lives.
3. Web app with a one-time converter — same as 1 plus an import step; rejected because it adds a re-import whenever a set is edited.

## Design

### Pieces
1. **Client (browser, Chrome or Edge).** **[my call]** Needs the File System Access API to read the Cockatrice folder once (player picks it; the handle is remembered). Firefox/Safari unsupported in v1.
2. **Game server (Node/TypeScript, one process, WebSocket).** **[my call]** Authoritative for hidden information: libraries, hands, shuffles (server-side RNG), turn state, life, counters, positions. Hosted by one friend on their PC to start (run command + share an address); it can move to a free cloud host later without changing the client.
3. **Shared card-data module** (parser for Cockatrice XML, mana cost parser, affordability solver). Used by the client for display and highlights; the server only needs card *names/ids* plus a few facts (mana value, type) it is told by clients.

### Data flow
- Players choose their Cockatrice folder. Client parses `cards.xml`, `tokens.xml`, `customsets\*.xml` into an in-browser index (cached in IndexedDB; re-parsed when file modified time changes).
- Player picks a `.cod` deck from the `decks\` folder. Client resolves each line to a card record by set + collector number, falling back to name.
- On joining a room, the client sends the server the **deck as a list of card ids/names** (not images, not rules text). Everyone's client already has every set (all friends have all sets and the full database **[you]**), so each client resolves any card id it receives from its own local index and its own images.
- **Images:** custom cards load from the local `pics\CUSTOM` folder. Real cards load from Scryfall's public image API by set + collector number, then cached in the browser. **[my call]** Needs internet; a missing image shows a text card face built from the card data.
- If a card id is unknown on a player's machine (set out of date), show a placeholder face with the name and a "missing in your database" marker; the game continues.

### Table and rules of the app
- **Zones:** library, hand, battlefield, graveyard, exile, command zone, plus a "revealed/looking at" overlay for scry, search and reveal. Moving cards between zones is drag and drop or a right-click menu; no move is ever rejected (except the obvious: you cannot touch another player's hidden cards).
- **Setup:** shuffle, draw 7, London mulligan (draw 7, put N on the bottom) as a button. Commander: choose commander(s) from the deck at setup; commander tax counter; commander damage counters per opponent.
- **Turn tracker:** active player, phase (Untap ▸ Upkeep ▸ Draw ▸ Main 1 ▸ Combat ▸ Main 2 ▸ End). Entering a turn auto-untaps that player's permanents and auto-draws (both can be toggled off in room settings; first-turn draw skip is a room setting). Passing the turn is a button anyone can press for the active player with the active player's confirmation.
- **Life, counters, dice:** life total with +/-, poison/energy/experience counters, +1/+1 and other counters on cards, d6/d20/coin, tokens created from a card's `related` entries or from `tokens.xml`.
- **Card details:** hover/zoom shows the image and the rules text; transform and meld cards flip from the `related` link; manual "flip face-down".
- **Visibility:** opponents see your battlefield, graveyard, exile and command zone; they see only a count for your hand and library. Reveals are explicit actions.
- **Undo:** the last move by a player can be undone by that player before the next action by anyone. **[my call]**
- **Chat:** a simple text log of game actions plus a chat box.

### Affordability (the "what can I cast" feature)
- A **mana source** is any untapped permanent you control whose rules text matches a mana ability pattern, e.g. `{T}: Add {G}.`, `{T}: Add {C}{C}.`, `Add one mana of any color`, "any color" lands, treasure-like `Sacrifice`. A parser extracts the colors each source can produce. Sources that cannot be parsed (conditional or odd text) are listed in a small panel; the player can set what they produce for the turn (override stored per card name, in the browser, and exportable). **[my call]**
- A **cost** is parsed from `manacost`: generic `{N}`, colored `W U B R G`, colorless `{C}`, hybrid `{U/B}`, 2-hybrid `{2/W}`, Phyrexian `{P}` (payable with 2 life), snow, and `{X}`.
- The solver decides if the multiset of sources can pay the cost (small bipartite/backtracking match, since hand sizes and source counts are small). Result per card in hand: **castable**, **castable with Phyrexian life**, **not enough colors**, **not enough mana**, or **needs X (max X = n)**. Commander tax is added to the commander's cost. Cost reductions and increases from rules text are **not** computed. **[my call]**
- Summoning sickness is ignored for mana abilities; the UI tooltip says so. Lands with "enters tapped" text are a manual tap, not detected.
- Unparsed things are shown, never hidden: if the app cannot tell, the card glows yellow ("check manually") rather than grey.

### Security and fairness
- Server never sends another player's hand, library order, or face-down card identity. Shuffles use server-side randomness.
- Room code is the only access control; no accounts. **[my call]**

### Hosting and distribution **[my call]**
- Client is a static web page that can be hosted for free (e.g. GitHub Pages) or opened from the server itself. The server ships as a single command or a packaged executable for Windows. Because no Node is installed, the packaging step is part of the build task.
- Image rights: the app hosts no art. Custom art stays on players' machines; real card art comes straight from Scryfall in each player's browser.

## Testing / done means
- Parser: all of `Tyler.xml`, `Luke.xml`, `Caelan.xml`, `cards.xml` load without errors; every manacost string in the sets parses (unit tests over the real files, including hybrid and `{P}` forms).
- Affordability solver: table-driven tests (hybrid, Phyrexian, X, any-color source, colorless-only costs).
- Server: two simulated clients play a scripted game (setup, mulligan, turn pass, zone moves); hidden info never reaches the wrong client (test asserts payloads).
- Manual: Tyler and a friend load SGA Deck and Reality Fracture Jace in a real room and play a few turns.

## Left to the builder
Visual design and name, drag and drop details, exact layout, IndexedDB cache format, server packaging tool, reconnect handling (a player who drops can rejoin the same seat by room code + seat), and any refinement of mana-ability text patterns found in the real data.

## Defaults I assumed (Tyler can change any of these)
1. Up to 4 players per room (Commander pods); 2-player games work the same. **[my call]**
2. A friend's PC hosts the server for the first games; a free cloud host later if wanted. **[my call]**
3. Caelan's PNG images in the nested folder are read as-is, along with the flat layout used by the other sets. **[my call]**
