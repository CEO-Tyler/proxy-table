# Inventory and Card Cosmetics Implementation Plan

> Executed inline in this session (superpowers:executing-plans). No commits until the user says.

**Goal:** Inventory screen, emoji and sound wheels, per-card cosmetics that play in matches.

**Spec:** `docs/superpowers/specs/2026-12-24-inventory-design.md`

**Global constraints:** CLAUDE.md. `packages/rules` untouched. Server never sends a look to a viewer
the spec's table excludes. Plain `http://` only. No edits to `store/preview.ts`; only the
"up to 6" text in `store/catalog.ts`.

**Review focus:** card names like `constructor` in `worn`; a hand-edited profile wearing more copies
than owned; wheel keys pressed while typing; a face-down or hand card of another player; a deck sent
to the server with junk `looks`.

## Task 1: Profile (shared)
- `progress/profile.ts`: `CARD_KINDS`, `Look = Partial<Record<CardKind,string>>`, fields `copies`,
  `worn`, `keys`; `copiesOf`, `usersOf`, `lookOf`, `wear(p, card, kind, id|null, from?)`,
  `setSlot(p, kind, position, id|null)`; `buyItem`/`grantItem` add copies for card kinds.
  `SLOTS.emote = SLOTS.sound = 6`; wheel lists keep `''` holes.
- Tests: `progress/inventory.test.ts`; update `store/wallet.test.ts`.

## Task 2: Inventory screen
- `store/inventory.ts` + `inventory.css`, `openInventory(root, {onClose, onShop, onDeckEditor})`.
- `main.ts`: the Inventory button opens it. `store/store.ts`: "Buy another", no Equip for card kinds.

## Task 3: Wheels
- `store/wheel.ts`: `usableKey`, `wheelAction(profile, key)`, `openWheel`; `store/match.ts`
  `emotePicker` uses them. Test `store/wheel.test.ts`.

## Task 4: Cosmetics tab
- `cosmetics/worn.ts`: `dress(el, look, opts)`, `playEntrance(el, id)`, `playAttack(from, to, id)`,
  `effectsOn()`.
- `ui/deckEditor/cosmeticsTab.ts`; `cardInfo.ts` gets the fourth tab; still frames in `deckView.ts`.

## Task 5: Borders and auras in matches
- Protocol: `looks` on `deck` and `rulesView`; `CardView.look`.
- Server: validate, `CardState.look`, filter in `game/view.ts` and `game/rules/host.ts`.
- Client: `lobbyModel.deckChoice`, `roomClient`, `rules/adapter.ts`, `cards.ts`, settings switch.
- Tests: `server/src/game/looks.test.ts`, one rules case.

## Task 6: Entrances and attacks
- `attack` message and `cue` gain `iid`; card menu "Attack <name> with this".
- Entrance on arrival in `cards.ts`; attack on cue and on declared attackers.

## Task 7: Checks
- `npm test`, `npm run typecheck`, then try it at the Vite address with `?fixtures`.
- `docs/PLAYING.md` gets a short section for players.

## Merged card_animations&effects (a54b2fc), 2026-12-24

Their cosmetics set, five chests, six rarities, drop rates and placement pay are in, on top of the
shared profile rules. The server now counts who finished where. Wheels stay at six positions (the
inventory design), not their eight. Items that left the store are no longer shown in old profiles.
