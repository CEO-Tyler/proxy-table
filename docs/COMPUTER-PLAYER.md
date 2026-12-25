# The computer player

J.A.R.V.I.S. takes a seat at a rules table so that someone can test a deck with nobody around. He is
for trying a deck, not for proving one: he curves out, attacks when the numbers are good, blocks to
stay alive and points removal at what matters, but he does not plan combos.

`docs/PLAYING.md` has the page for players. This one is for whoever changes the code.

## Where it is

| File | What it does |
| --- | --- |
| `packages/rules/src/bot/mind.ts` | `decide(view, memory, options)`: one `SeatView` in, one `Action` out (or null). Pure; what it remembers is plain JSON the caller keeps. |
| `packages/rules/src/bot/combat.ts`, `words.ts`, `table.ts` | Attacks and blocks; what a card's words are for; what is on the table and how much it matters. |
| `packages/rules/src/bot/banter.ts` | His remarks. Every line he can say is in `LINES`. |
| `packages/server/src/bot.ts` | `BotSeat`: a seat's connection with nobody behind it. His memory, his pace, his chair. |
| `packages/server/src/rooms.ts` | `commandBot`: the host's `bot` messages. |
| `packages/client/src/ui/botPanel.ts` | The host's controls in the waiting room. |

It is imported as `@proxytable/rules/bot`, apart from the engine, so the client's bundle does not
carry it.

## What he may know

- He is sent the messages a person in his seat would be sent (`Room.sendState`), and nothing else. He
  holds no reference to the game's state, so he cannot see a hand, a library or a face-down card.
  `bot.test.ts` in the server reads every view he gets and checks this.
- The one thing he has besides is the printed text of his **own** deck, as the host sent it for his seat.
- His remarks are made from what everyone can see. They never read his hand.
- He runs on the room's server and calls nothing outside it: no network, no files, no AI service, no
  log. He is only a character here. He is not connected to anybody's personal assistant, and there is
  nothing about any player in his code.

## How he acts

- His actions go through `Game.applyMessage` like anyone's, so the engine checks every one.
- He never uses a fix. When one of his own cards asks for something to be carried out by hand, he
  answers "done" without doing it, and says so once for that card: he goes without rather than guess.
- After a refusal he does not try that move again that turn. After six in a row the game gives his
  default answer, as the away timer does for a person.
- He waits a moment before each move (`PACE`). If the table changes in that moment he thinks again.
- With nobody connected he does nothing, and he does not count as a player who keeps a room open. If the
  host leaves the lobby he leaves too, so he is never the host.
- A game with him in it sends no `gameResult`: no XP, no Pizza Rolls, no match history.

## Messages

`bot` (client to server; rules rooms, seat 0, before the start):

| Message | Meaning |
| --- | --- |
| `{ t: 'bot', op: 'add', level? }` | Seat one. `level`: `gentle` or `steady` (default). |
| `{ t: 'bot', op: 'set', seat, level?, quiet? }` | Change how he plays; `quiet` stops the remarks. |
| `{ t: 'bot', op: 'give', seat, msg }` | `msg` is a `rulesCards` or `deck` message for his seat, checked as a player's own is. |
| `{ t: 'bot', op: 'remove', seat }` | Free the seat. |

The room's `room` message has `bots: [{ seat, level, quiet }]` in a rules room. A server from before
this leaves it out, and then the client offers no computer player.

## The levels

`STYLES` in `mind.ts` holds all that separates them. **Steady** plays the best it knows. **Gentle**
overlooks plays and attacks half the time, is often content with one spell a turn, and attacks timidly.

They were measured by having copies play each other with six real Commander decks: the same deck on both
sides, the same shuffles, and the seats swapped. Over 100 games Gentle won 14 against Steady. Steady
against itself came out even (30 of 60), as it should. An all-out random attacker won 4 of 36 against an
earlier Steady. Bolder attacks, double blocks, holding instants back and saving removal were each tried
as a third, harder level and won no more than Steady did, so there is none.

## Known limits

- He judges cards he has not been taught by reading their words with a few patterns (`words.ts`), so an
  unusual card can be misjudged. That costs him tempo; it never breaks a rule.
- He answers a counterspell or a trick only with what the engine offers him as castable.
- He does not do politics. With several opponents he goes for the strongest board.
