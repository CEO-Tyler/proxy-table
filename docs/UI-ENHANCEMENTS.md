# New table features (branch `ui-enhancements`)

## Running this version

The new program is `F:\Claude Cockatrice\.worktrees\ui-enhancements\release\ProxyTable.exe`.
The old one still works and was not touched. Only one can run at a time (same port), so close the
old server window first. Your Tailscale link then serves whichever one is running.

## What to check

Open Settings with the gear button at the top right of the table (also in the waiting room).

| Feature | How to check it |
|---|---|
| Resizing | Drag the borders between the side panel, opponents, your battlefield and your hand. Reload: the sizes stay. Double-click a border to reset it, or Settings > Layout > Reset layout. |
| Hover magnify | Rest the pointer on a card: an enlarged copy appears. It hides while you drag. Settings > Card magnification turns it off or changes the size. An opponent's face-down card never enlarges. |
| Opponent hands | Each opponent has a row of card backs with their name and a count. Have them draw or discard and watch it change. |
| Sound | Click once anywhere first (browsers require it). Play a card, tap a land, pass the turn. Settings > Sound has the volume sliders, and under each group you can add your own mp3/wav/ogg files (up to 2 MB each) and press Test. On your turn, press Attack on an opponent: they hear it. |
| Playmats | Settings > Playmat: pick a built-in mat or upload a picture. Everyone in the room sees it under your battlefield. "Hide opponent custom playmats" turns theirs off for you. |
| Commander mana | With your commander chosen, Command Tower, Arcane Signet and Path of Ancestry count your commander's colours. Exotic Orchard and Fellwar Stone still say "check manually" (they depend on other players' lands). |

## Choices made for you

- There was no way to declare an attack, so an **Attack** button was added. It only writes a log
  line and plays the sound; it changes nothing in the game.
- Tapping a source with two colours plays the first one (white, blue, black, red, green order);
  three or more colours play a neutral sound.
- Volumes, sizes and your own sound files are saved in each player's browser.
- Uploaded playmats are shrunk to at most 1600 px wide and 256 KB.

## Known limits

- Sounds were checked for firing, not by ear.
- Not tried with three or four players, on a touch screen, or over the internet link.
- A token that leaves the battlefield plays the "destroyed" sound even if it was exiled.
- Someone who knew your link could fill the server's 64 MB playmat allowance with throwaway rooms;
  built-in mats would still work.
- Changing playmat pictures over and over could slow a friend's connection.

## Under the hood

Web app (plain TypeScript, no framework), WebSocket to our own server; it reads Cockatrice's card
files but does not speak the Cockatrice network protocol. Game state lives on the server.
Playmats travel as their own message, never inside game updates.
Main new folders: `packages/client/src/ui/layout`, `audio`, `playmat`; `server/src/playmats.ts`,
`attack.ts`; `shared/src/colorIdentity.ts`, `playmat.ts`.
