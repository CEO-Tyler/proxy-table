# Proxy Table

A browser-based online Magic tabletop that reads Cockatrice custom sets and decks.
Players use Chrome or Edge. 2-4 players per room, no accounts.

See `design.md` for the spec and `docs/` for the implementation plan.

## Playing with friends

The host, once:

```
npm install
npm run build -w @proxytable/client
npm run server
```

The server window prints an "On your network" address such as `http://192.168.1.20:8787`. Everyone on
the same network opens it (the host too, so the address shown in the room is the one to share); playing
over the internet needs port 8787 forwarded or a private network. Windows may ask whether to let
Node.js accept connections.

Each player chooses their own Cockatrice folder (usually `%LOCALAPPDATA%\Cockatrice\Cockatrice`),
picks a deck and commander, and joins with the same 4-letter room code. The browser may call choosing
the folder an "upload", but the files stay on that computer: the server only receives card names, set
codes and collector numbers. Anyone can press Start once everyone is in; nobody new can join after that.

A dropped connection reconnects by itself, and refreshing the tab returns to the same seat (on a plain
`http://` address the folder has to be chosen again first). Before the game starts, "Leave room" gives the
seat up, and a seat nobody comes back to is freed after a minute. Once the game has started the seat is
kept: closing the tab loses the way back to it (reopening it with Ctrl+Shift+T should bring it back).

## Layout

npm workspaces monorepo (Node 22 or newer):

- `packages/shared` - pure logic (Cockatrice XML parsing, mana, affordability, deck parsing, protocol types)
- `packages/server` - authoritative WebSocket game server
- `packages/client` - Vite web client

## Commands

```
npm install      # install all workspaces
npm test         # Vitest, all packages
npm run typecheck  # tsc --noEmit for every package (tsconfig.json and tsconfig.test.json)
npm run server   # game server on PORT (default 8787); also serves packages/client/dist once built
npm run client   # Vite dev server for the web client; needs `npm run server` running (GAME_PORT if not 8787)
                 # dev only: ?demo shows a sample table, ?fixtures plays for real with sample decks
npm run build -w @proxytable/client   # production build into packages/client/dist (the server serves it)
```

Tests that read the real Cockatrice folder are skipped unless `COCKATRICE_DIR` points at it
(for example `C:\Users\<you>\AppData\Local\Cockatrice\Cockatrice`):

```
COCKATRICE_DIR="C:\Users\<you>\AppData\Local\Cockatrice\Cockatrice" npm test
```
