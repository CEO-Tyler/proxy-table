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

## Merging card_animations&effects (after this work is committed)

Notes from the session working on that branch (a54b2fc), 2026-12-24. Its trial merge of a snapshot
of this work conflicted in 13 files. Merge it into `inventory`; never edit its worktree.

Conflicts: client `progress/sandbox.ts`, `progress/tracker.ts` (deleted here, changed there),
`store/catalog.ts`, `store/chests/{loot.ts, loot.test.ts, opening.ts, types.ts, view.ts}`,
`store/wallet.ts`, `store/wallet.test.ts`; shared `progress/{deck.ts, state.ts, progress.test.ts}`.

Git will not flag these:
- The cosmetics are a new set in `client/src/set/`; most old border, aura and theme ids are gone.
  Regenerate `shared/src/progress/items.ts` with `scripts/build-items.mjs`, or `normalizeProfile`
  drops the new items. Recheck `cosmetics/worn.ts` and the Cosmetics tab against the new painters.
- Their store has six rarities and five chests (`chest-{theme}`); shared `progress/catalog.ts` still
  has nine and 36. Unknown chest ids are dropped by `normalizeProfile`.
- Placement rewards were computed in `tracker.ts`. The server counts matches here
  (`server/src/profiles/counter.ts`), so `GameResultMsg` needs the players and place, or placement
  pay is lost.
- Match score is no longer capped. Keep their UI themes (`store/themeStage.ts`, `store/apply.ts`,
  `set/worlds/`).
