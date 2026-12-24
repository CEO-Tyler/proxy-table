# Inventory and card cosmetics: design

Status: approved. Branch `inventory`, from `player_profiles`.

## Goal

See everything bought or won in one place, put borders, auras, entrances and attack effects on
individual cards, have them play in matches, and fire emojis and sounds from a wheel.

Not in this work: changing the effects themselves, chest odds or prices, and writing anything into
the Cockatrice folder.

"Card items" below means the four kinds worn by a card: border, aura, entrance, attack.

## 1. Copies and what a card wears

- Each card item is owned in a number of copies. One copy goes on one card name.
- What a card wears belongs to the **card**, not a deck: every deck with that card shows it,
  Cockatrice-folder decks included, until it is taken off. Every copy of that name in a deck wears
  it (all of your basic lands of a name).
- With no free copy, choosing an item asks "It's on <card>. Move it here?".
- A repeat from a chest adds a copy. The shop gets "Buy another" for card items that are for sale.
- Saved in the profile, so backups carry it, and added to `normalizeProfile`:
  `copies: { [itemId]: number }` (beyond the first) and
  `worn: { [cardName]: { border?, aura?, play?, attack? } }`. Loading drops any wearing beyond the
  copies owned. Old profiles load with one copy of each owned item and nothing worn; repeats pulled
  before this were never recorded. An older app version would drop both fields.
- Nothing is added to decks, `.cod` files or "Copy as text".

This replaces the first request's "saved with that deck".

## 2. Inventory screen

- New screen (`store/inventory.ts`), opened by the main menu's Inventory button. Needs no server.
- One tab per kind with live previews. Back and Shop buttons.
- A card item lists its copies: free, or "on <card>", with Take off. There is no Equip; a button
  opens the deck editor to put it on a card.
- UI themes and card backs keep Equip / Take off.

## 3. Emoji and sound wheels

- Two wheels of at most 6 slots each: one for emojis, one for sounds.
- Holding a wheel key (V for emojis, C for sounds, both changeable) or pressing its chat button
  opens it; pick with the pointer.
- On the Inventory screen you choose what sits in which position and may give each slot its own
  key, which fires it without opening the wheel. A key the game already uses is refused. Keys do
  nothing while you are typing.
- The 2.5 second wait and the mute box stay.
- Positions and keys are saved in the profile (`wheel`, added to `normalizeProfile`). Someone with
  more than 6 of a kind equipped today keeps the newest 6.

## 4. Deck editor: the Cosmetics tab

- A fourth button in the card panel's header, left of Image / Description / Both.
- Shows the card wearing its choices, then Border, Aura, Entrance and Attack, each listing owned
  items with how many copies are free. Entrance and attack have a play button.

## 5. In a match

| Where the card is | You | Others |
| --- | --- | --- |
| Hand, your command zone | border, aura | nothing |
| Battlefield | border, aura, entrance, attack | the same |
| Face down | as above for your own | nothing |
| Stack, graveyard, exile, library | nothing | nothing |

- The entrance plays when the card arrives on the battlefield.
- The attack effect draws a line to the target and hits. Rules rooms: when the card is declared as
  an attacker. Manual rooms: right-click your battlefield card, "Attack <player> with this". It
  announces the attack and changes nothing on the table.
- Reduced motion shows borders and auras still and skips entrances and attack animations. A "Show
  card effects" setting turns them off on your own screen.
- One animation loop drives everything and skips cards off screen.

### Sending them

| Approach | Trade-off |
| --- | --- |
| **The server adds the look to a card in each view** (chosen) | A viewer gets it only when the table above says so. |
| Every client gets each player's list | Less server work, but it tells everyone what is in your deck. Rejected. |

- The `deck` message gets an optional `looks` field, built from the profile for the names in that
  deck. The server accepts only known item ids of the right kind, keeps it in memory and never
  writes it down. It does not check ownership or copies.
- Manual and rules rooms, attached outside `packages/rules`.
- A change made after the game has started applies from the next game.

## Merging with `card_animations&effects`

- No edits to `store/catalog.ts` or `store/preview.ts`. "Buy another" is a small edit to
  `store/store.ts`, which that branch also changes. `opening.ts` is not touched, so a second copy
  from a chest reads "New".
- One new module maps an id to its effect, so switching effect lists is one import there.
- That branch's uncommitted catalogue takes card items from a new `set/` folder. The profile only
  accepts ids in `shared/src/progress/items.ts`, so that list will need regenerating at merge, and
  a choice saved under an id that no longer exists shows nothing.
- That branch starts from before player profiles, so `wallet.ts` will need merging by hand.

## Build order and checks

1. Copies and the Inventory screen. 2. The wheel. 3. The Cosmetics tab. 4. Borders and auras in
matches. 5. Entrances and attacks in matches. Each is tested before the next. Tests use the
invented fixtures. `golden.test.ts` and `hiddenInfo.test.ts` stay passing, with new cases for each
row of the visibility table.
