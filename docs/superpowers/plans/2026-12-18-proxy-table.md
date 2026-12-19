# Proxy Table Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An online browser tabletop that loads the group's Cockatrice custom sets and decks, does Magic bookkeeping (draw, untap, turns, life, counters) and highlights which cards in hand are castable.

**Architecture:** TypeScript monorepo of three packages. `shared` holds pure logic (Cockatrice XML parsing, mana cost/source parsing, affordability, deck parsing, protocol types) and is fully unit-tested. `server` is an authoritative WebSocket game server that keeps hidden zones private. `client` is a Vite web app that reads the Cockatrice folder through the File System Access API and renders the table.

**Tech Stack:** TypeScript, Node 22 LTS, npm workspaces, Vitest, `ws`, `fast-xml-parser`, Vite, plain DOM/Canvas-free UI (no framework), IndexedDB (`idb-keyval`).

**Spec:** `design.md` (same folder tree as this plan: `../../../design.md`). Read it first; this plan only records decisions the spec leaves open.

## Global Constraints

- Players use Chrome or Edge (File System Access API). Firefox/Safari unsupported in v1.
- The app never rejects a card move or blocks a play. The only refusals are touching another player's hidden cards.
- No custom card art or card data is ever uploaded to the server; the deck is sent as card names plus set and collector number only.
- Real-card art comes from Scryfall in each player's browser; missing art falls back to a text face.
- 2–4 players per room; room code is the only access control; no accounts.
- Cockatrice data format: card database v4 XML (`customsets\*.xml`, `cards.xml`, `tokens.xml`) and `.cod` decks. Cockatrice root default: `C:\Users\tlert\AppData\Local\Cockatrice\Cockatrice\`, discoverable from `settings\paths.ini`.
- Own name and look; not a copy of any existing product's branding or layout. Working title "Proxy Table".
- Unparseable mana sources/costs show as "check manually" (yellow), never hidden or grey.

## Review Focus

1. **Mixed mana cost notation.** Real custom data mixes bare and braced symbols in one string (`1WU{U/B}`, `{B/R}{B/R}`, `1{P}{P}{P}{P}{P}`, `8U`); expected: all parse to the same symbols. Tested in Task 3.
2. **Card name vs image filename.** `Buzzer Beater: Final Possession` is stored on disk as `Buzzer Beater_ Final Possession.jpg`; Caelan's art is `.png` one folder deeper. Expected: found anyway. Tested in Task 2 (`imagePaths`).
3. **Deck references a card missing from this player's index** (out-of-date database). Expected: placeholder card, game continues. Tested in Task 5 and Task 8.
4. **Player disconnects or refreshes mid-game.** Expected: rejoin same seat with room code + seat key; others see "disconnected", game state kept. Tested in Task 7.
5. **A player sends an action on a card they do not own, or peeks at an opponent's hand/library via payloads.** Expected: refused and never leaked. Tested in Task 7.

---

### Task 1: Workspace and tooling

**Files:**
- Create: `package.json` (npm workspaces `packages/*`), `tsconfig.base.json`, `packages/{shared,server,client}/package.json`, `packages/shared/src/index.ts`, `vitest.config.ts`, `.gitignore`, `README.md`

**Interfaces:** Produces: workspace scripts `npm test` (Vitest, all packages), `npm run server`, `npm run client`.

- [ ] **Step 1:** Ask Tyler for the project folder (use the folder-request tool), then confirm Node 22 is installed (`node -v`). It is not on this machine today; with Tyler's OK run `winget install OpenJS.NodeJS.LTS`, then reopen the shell.
- [ ] **Step 2:** `git init`, scaffold the workspace files above with strict TypeScript. Add a trivial passing test `packages/shared/src/smoke.test.ts` (`expect(1).toBe(1)`).
- [ ] **Step 3:** Run `npm install && npm test`. Expected: 1 passing test.
- [ ] **Step 4:** Commit `chore: scaffold workspace`.

### Task 2: Cockatrice card database parser and image paths

**Files:**
- Create: `packages/shared/src/types.ts`, `cockatriceXml.ts`, `imagePaths.ts`; tests `cockatriceXml.test.ts`, `imagePaths.test.ts`; `fixtures/mini-set.xml` (6 cards: normal, transform pair with `<related attach="transform">`, token, land, planeswalker, hybrid cost)

**Interfaces — Produces:**
```ts
export interface Printing { set: string; num: string; rarity?: string }
export interface Card {
  name: string; text: string; typeLine: string; mainType: string;
  manaCost: string; cmc: number; colors: string[]; colorIdentity: string[];
  pt?: string; loyalty?: string; layout: string; side: 'front' | 'back';
  isToken: boolean; related: { name: string; attach?: string }[]; printings: Printing[];
}
export function parseCardDatabase(xml: string): Card[]          // cockatriceXml.ts
export function customImageCandidates(cardName: string, set: string): string[] // imagePaths.ts
```
`customImageCandidates("Buzzer Beater: Final Possession","Tyler")` returns relative paths in try-order: `Tyler/Buzzer Beater_ Final Possession.{jpg,png,jpeg,webp}` then the nested form `Tyler/Tyler/...`.

- [ ] **Step 1: Write failing tests** — `parseCardDatabase(fixture)` returns 6 cards; transform front has `related[0]` = `{name:"Ahzidal 2",attach:"transform"}`; token has `isToken===true`; `"1WU"` stays the raw `manaCost` string; `customImageCandidates("Buzzer Beater: Final Possession","Tyler")[0] === "Tyler/Buzzer Beater_ Final Possession.jpg"` and the list includes `Tyler/Tyler/…png`. Also a real-file test, skipped unless `COCKATRICE_DIR` is set: parses `customsets/Tyler.xml` to 287 cards, `Luke.xml` to 280, `Caelan.xml` to 55, and `cards.xml` without throwing.
- [ ] **Step 2:** Run `npm test -w shared`; expect FAIL (not defined).
- [ ] **Step 3:** Implement with `fast-xml-parser` (force `card`, `related`, `set` to arrays; keep attribute `attach`). Replace characters `<>:"/\|?*` with `_` in image names.
- [ ] **Step 4:** Run tests; expect PASS. Then run with `COCKATRICE_DIR=C:\Users\tlert\AppData\Local\Cockatrice\Cockatrice` and expect PASS on real counts.
- [ ] **Step 5:** Commit `feat(shared): parse Cockatrice card databases`.

### Task 3: Mana cost parser

**Files:** Create `packages/shared/src/manaCost.ts`, `manaCost.test.ts`

**Interfaces — Produces:**
```ts
export type Color = 'W'|'U'|'B'|'R'|'G';
export type CostSymbol =
  | { kind:'generic'; n:number } | { kind:'color'; c:Color } | { kind:'colorless' }
  | { kind:'hybrid'; options:(Color|'C'|number)[] }   // number = {2/W}-style generic option
  | { kind:'phyrexian'; c?:Color }                     // bare {P}: any one color of mana or 2 life
  | { kind:'snow' } | { kind:'x' };
export function parseManaCost(raw: string): CostSymbol[] | null   // null when any token is unrecognized; never throws
```
Decision recorded here: bare `{P}` (seen in `1{P}{P}{P}{P}{P}`) means one mana of any color or 2 life.

- [ ] **Step 1: Write failing tests** — `parseManaCost("1WU")` = generic1, W, U; `"8U"` = generic 8, U; `"{B/R}{B/R}"` = two hybrids; `"1WU{U/B}"` mixes bare and braced; `"1{P}{P}{P}{P}{P}"` = generic 1 + five phyrexian; `"{X}{X}R"` = two x + R; `"{2/W}"`; `""` and `"{0}"` = empty cost; `parseManaCost("{ZZZ}")` is `null`.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement a tokenizer: `{…}` groups first, then bare characters; digits group into multi-digit generic (`"10"` = 10, not 1 and 0).
- [ ] **Step 4:** Add a real-data test (skipped without `COCKATRICE_DIR`): every `manaCost` in the three custom sets parses (non-null). Run; expect PASS.
- [ ] **Step 5:** Commit `feat(shared): parse mana costs`.

### Task 4: Mana source parser

**Files:** Create `packages/shared/src/manaSources.ts`, `manaSources.test.ts`

**Interfaces — Consumes:** `Card` (Task 2), `Color` (Task 3). **Produces:**
```ts
export type ManaChoice = ('W'|'U'|'B'|'R'|'G'|'C')[];      // mana produced by one tap
export type SourceProfile = { kind:'known'; choices: ManaChoice[] } | { kind:'unknown' } | { kind:'none' };
export function parseManaSource(card: Card): SourceProfile
```
`none` = cards with no `{T}: Add` ability.

- [ ] **Step 1: Write failing tests** (text in, profile out): `"{T}: Add {C}."` → known `[["C"]]`; `"{T}: Add {G}{G}."` → `[["G","G"]]`; `"{T}: Add {W} or {U}."` → `[["W"],["U"]]`; `"{T}: Add one mana of any color."` → 5 single-color choices; `"{T}: Add one mana of any color in your commander's color identity."` → `unknown`; `"{T}: Add {C}.\n{1}, {T}, Sacrifice this land: Search…"` → `[["C"]]` (extra abilities ignored); text without `{T}: Add` → `none`; basic land types (`Basic Land — Forest`) with empty text → `[["G"]]`.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement with regexes over the rules text; basic land types map Plains/Island/Swamp/Mountain/Forest to colors.
- [ ] **Step 4:** Real-data test (skipped without `COCKATRICE_DIR`): across all custom lands, print the count of `unknown` and assert it is below 25% so overrides stay manageable; list unknown names to the test output for Tyler to review.
- [ ] **Step 5:** Commit `feat(shared): detect mana abilities`.

### Task 5: Affordability solver

**Files:** Create `packages/shared/src/affordability.ts`, `affordability.test.ts`

**Interfaces — Consumes:** `CostSymbol[]`, `SourceProfile`. **Produces:**
```ts
export interface PayInput { cost: CostSymbol[]; sources: SourceProfile[]; life: number; extraGeneric?: number }
export type CastVerdict =
  | { status:'castable'; lifeCost: number; maxX?: number }
  | { status:'short-colors' } | { status:'short-mana' } | { status:'check' };
export function evaluateCast(input: PayInput): CastVerdict
```
`check` is returned when the cost is `null`/unparseable or any untapped source is `unknown` and without it the cost would be unpayable. `extraGeneric` carries commander tax.

- [ ] **Step 1: Write failing tests** — Table-driven: `{1}{W}` with [Plains, Island] castable; `{W}{W}` with [Plains, Island] `short-colors`; `{3}` with two lands `short-mana`; hybrid `{U/B}` with a Swamp castable; `{P}` with no sources and life 20 → castable with lifeCost 2, with life 1 → `short-mana`; `{X}{R}` with 4 Mountains → castable maxX 3; any-color source pays any single color; `[["G","G"]]` source pays `{G}{G}`; commander tax `extraGeneric:2` on `{1}{W}` with three Plains castable, with two not; unknown source and unpayable → `check`. Performance: 40 any-color sources against a 10-symbol cost completes in under 50 ms.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement memoized backtracking over sources (collapse identical profiles; pay colored/hybrid symbols first, generic last).
- [ ] **Step 4:** Run; expect PASS including the performance test.
- [ ] **Step 5:** Commit `feat(shared): affordability solver`.

### Task 6: Deck parsing and card resolution

**Files:** Create `packages/shared/src/deck.ts`, `deck.test.ts`, `fixtures/sample.cod`

**Interfaces — Consumes:** `Card`. **Produces:**
```ts
export interface DeckEntry { name: string; set: string; num: string; count: number; zone: 'main'|'side' }
export interface DeckList { name: string; format: string; bannerCard?: string; entries: DeckEntry[] }
export function parseCod(xml: string): DeckList
export function resolveDeck(deck: DeckList, byName: Map<string, Card>): { resolved: Card[]; missing: DeckEntry[] }
```
`resolved` repeats a card `count` times.

- [ ] **Step 1: Write failing tests** — `parseCod(sample)` gives name, format `commander`, correct entry count, `bannerCard`; `resolveDeck` with a map missing one name returns that entry in `missing` and the rest in `resolved`; real-file test (skipped without `COCKATRICE_DIR`): both decks in `decks/` parse and resolve against the three custom sets plus `cards.xml` with zero `missing`.
- [ ] **Step 2:** Run; expect FAIL. **Step 3:** Implement. **Step 4:** Run; expect PASS.
- [ ] **Step 5:** Commit `feat(shared): parse Cockatrice decks`.

### Task 7: Server game state

**Files:** Create `packages/shared/src/protocol.ts`, `packages/server/src/game.ts`, `game.test.ts`

**Interfaces — Produces (protocol.ts, used by Tasks 8–11):**
```ts
export type Zone = 'library'|'hand'|'battlefield'|'graveyard'|'exile'|'command';
export interface CardRef { name: string; set: string; num: string }   // all the server ever knows about a card
export type ClientMsg =
  | { t:'join'; room:string; name:string; seatKey?:string }
  | { t:'deck'; cards: CardRef[]; commanders: CardRef[] }
  | { t:'start' } | { t:'draw'; n:number } | { t:'mulligan' } | { t:'shuffle' }
  | { t:'move'; iid:string; to:Zone; pos?:{x:number;y:number}; index?:number }
  | { t:'tap'; iid:string; tapped:boolean } | { t:'faceDown'; iid:string; down:boolean }
  | { t:'life'; delta:number } | { t:'counter'; iid:string|null; kind:string; delta:number }
  | { t:'token'; ref:CardRef } | { t:'passTurn' } | { t:'undo' } | { t:'chat'; text:string } | { t:'die'; sides:number };
export type ServerMsg = { t:'state'; view: PlayerView } | { t:'log'; text:string } | { t:'error'; text:string } | { t:'seat'; seatKey:string };
export interface PlayerView { /* own zones fully; opponents: hand/library as counts only; face-down cards without ref */ }
```
`game.ts` exports `class Game { applyMessage(seat:number, msg:ClientMsg): void; viewFor(seat:number): PlayerView; }` with an injectable RNG: `new Game({ rng: () => number, settings })`.

- [ ] **Step 1: Write failing tests** — with a seeded RNG: `start` shuffles each library and deals 7; `mulligan` redraws 7 and requires choosing cards to bottom (London); `passTurn` untaps the next player's permanents, then draws one card (skipping the first player's first draw when `settings.skipFirstDraw`); `move` between any zones is never rejected for the owner; `move` of an opponent's card is rejected with an `error`; `life` +/- and commander tax increments on `move command→battlefield`; `undo` reverses only the requester's last action and only before another player acts; disconnect then `join` with the same `seatKey` restores the seat and keeps state; `viewFor(1)` contains no card refs for seat 0's hand or library and no ref for seat 0's face-down cards (assert on the JSON string).
- [ ] **Step 2:** Run; expect FAIL. **Step 3:** Implement as a plain in-memory state machine (no networking); shuffles use the injected RNG; undo keeps a one-step snapshot per seat. **Step 4:** Run; expect PASS.
- [ ] **Step 5:** Commit `feat(server): authoritative game state`.

### Task 8: WebSocket server and rooms

**Files:** Create `packages/server/src/server.ts`, `rooms.ts`, `server.test.ts`

**Interfaces — Consumes:** `Game`, `ClientMsg`, `ServerMsg`. **Produces:** `startServer(opts:{ port:number; staticDir?:string }): { close(): Promise<void> }`; rooms keyed by 4-letter code, max 4 seats, created on first `join`.

- [ ] **Step 1: Write failing test** — start the server on a random port, connect two `ws` clients, join one room, send decks, `start`, play a scripted sequence (draw, move to battlefield, tap, passTurn); assert each client's received payloads never contain the other's hand `CardRef`s; a fifth client joining a full room gets an `error`.
- [ ] **Step 2:** Run; expect FAIL. **Step 3:** Implement routing and broadcast of per-seat `viewFor`. Serves `staticDir` over HTTP when given. **Step 4:** Run; expect PASS.
- [ ] **Step 5:** Commit `feat(server): rooms and websocket transport`.

### Task 9: Client data layer (folder, index, images)

**Files:** Create `packages/client/src/fs/cockatriceFolder.ts`, `data/cardIndex.ts`, `data/imageResolver.ts`, tests for the pure parts (`cardIndex.test.ts`)

**Interfaces — Consumes:** `parseCardDatabase`, `parseCod`, `resolveDeck`, `customImageCandidates`. **Produces:**
```ts
export async function pickCockatriceFolder(): Promise<FileSystemDirectoryHandle>      // remembers handle in IndexedDB
export async function loadIndex(root: FileSystemDirectoryHandle, onProgress:(s:string)=>void): Promise<CardIndex>
export interface CardIndex { byName: Map<string, Card>; listDecks(): Promise<{file:string; name:string}[]>; loadDeck(file:string): Promise<DeckList> }
export async function imageUrl(index: CardIndex, ref: CardRef): Promise<string | null>  // local custom pic -> object URL; else Scryfall by set+num; else null
```
`loadIndex` parses `cards.xml` (60 MB) in a Web Worker, caches the parsed index in IndexedDB keyed by file modified time, and re-parses only when it changes.

- [ ] **Step 1: Write failing tests** for the pure parts: the cache-key function changes when `lastModified` changes; `imageUrl` falls back to the Scryfall URL form `https://api.scryfall.com/cards/<set>/<num>?format=image` when no local candidate exists (inject a fake directory handle).
- [ ] **Step 2:** Run; expect FAIL. **Step 3:** Implement. **Step 4:** Run; expect PASS.
- [ ] **Step 5:** Manual check in Chrome: pick Tyler's folder; the index loads in under 15 s on first run and under 3 s on second; a Tyler card shows its local art. Commit `feat(client): load Cockatrice folder`.

### Task 10: Table UI

**Files:** Create `packages/client/src/ui/table.ts`, `hand.ts`, `turnBar.ts`, `sourcesPanel.ts`, `zoom.ts`, `styles.css`, `ui.test.ts` (pure view-model parts)

**Interfaces — Consumes:** `PlayerView`, `evaluateCast`, `parseManaSource`, `imageUrl`. **Produces:** `renderTable(view: PlayerView, ctx:{ index:CardIndex; send:(m:ClientMsg)=>void; overrides: Overrides }): void` and `castableMap(view, index, overrides): Map<string /*iid*/, CastVerdict>`.

- [ ] **Step 1: Write failing tests** for `castableMap`: with a view whose battlefield has two untapped Plains and a hand card costing `{1}{W}` → `castable`; tapping one Plains → `short-mana`; a hand card whose cost fails to parse → `check`; an unknown source with a stored override treats it as known.
- [ ] **Step 2:** Run; expect FAIL. **Step 3:** Implement the UI: zones, drag and drop + context menu for moves, tap by click, hand cards glow green/yellow/grey by verdict, turn bar with phases, life and counters, card zoom with rules text and flip for transform/meld, source-override panel (stores per card name in IndexedDB, with export to JSON). **Step 4:** Run; expect PASS.
- [ ] **Step 5:** Commit `feat(client): table UI`.

### Task 11: Lobby and networking glue

**Files:** Create `packages/client/src/net/connection.ts`, `ui/lobby.ts`, `main.ts`, `index.html`

**Interfaces — Produces:** `connect(url:string, room:string, name:string): Connection` with `send(m:ClientMsg)` and `onMessage(cb:(m:ServerMsg)=>void)`, reconnecting with the saved `seatKey` (stored in `sessionStorage`).

- [ ] **Step 1:** Implement lobby: pick folder, pick deck, pick commander(s), enter or generate room code, join, start. Missing cards (`resolveDeck().missing`) are sent as normal `CardRef`s and shown as text-face placeholders with a "missing in your database" tag.
- [ ] **Step 2:** Run server and client (`npm run server`, `npm run client`); in two browser windows, join one room with different decks and play: setup, mulligan, pass turn, move cards, castable highlights update on tap. Expected: no console errors; hands stay private (check the network panel frames).
- [ ] **Step 3:** Commit `feat(client): lobby and networking`.

### Task 12: Packaging and playtest

**Files:** Create `scripts/build-server.mjs`, `docs/PLAYING.md`

- [ ] **Step 1:** Bundle the server and built client into a Windows executable with `esbuild` + Node single-executable support (or `@yao-pkg/pkg`); start the exe on a clean shell and confirm it serves the client and accepts a websocket join.
- [ ] **Step 2:** Write `docs/PLAYING.md`: how a friend starts the server, shares the address, and joins; browser requirement; how to set mana-source overrides.
- [ ] **Step 3:** Real playtest with Tyler and one friend using SGA Deck and Reality Fracture Jace; record issues in `docs/PLAYING.md` under "Known issues".
- [ ] **Step 4:** Commit `docs: playing guide and packaging`.

---

## Self-review notes

- **Spec coverage:** data loading (T2, T6, T9), online rooms and hidden info (T7, T8), bookkeeping and turn flow (T7, T10), affordability incl. hybrid/Phyrexian/X/commander tax/overrides (T3–T5, T10), images and fallbacks (T9), reconnect (T7, T11), hosting/distribution (T12), tests per the spec's "done means" (T2–T8, T12). Defaults 1–3 from the spec are embedded (4 seats, friend's PC, nested Caelan images).
- **Type consistency:** `Card`, `CostSymbol`, `SourceProfile`, `CastVerdict`, `CardRef`, `PlayerView` names are used identically across tasks.
- **Decisions the spec left open, now recorded:** bare `{P}` = any one color of mana or 2 life (T3); `check` verdict when unknown sources could change the answer (T5); one-step undo per seat (T7).
