# Proxy Table

A browser-based online Magic tabletop that reads Cockatrice custom sets and decks.
Players use Chrome or Edge (File System Access API). 2-4 players per room, no accounts.

See `design.md` for the spec and `docs/` for the implementation plan.

## Layout

npm workspaces monorepo (Node 22 or newer):

- `packages/shared` - pure logic (Cockatrice XML parsing, mana, affordability, deck parsing, protocol types)
- `packages/server` - authoritative WebSocket game server
- `packages/client` - Vite web client

## Commands

```
npm install      # install all workspaces
npm test         # Vitest, all packages
npm run typecheck  # tsc --noEmit for every package with a tsconfig.json
npm run server   # game server on PORT (default 8787); also serves packages/client/dist once built
npm run client   # Vite dev server for the web client (add ?demo to the URL for a sample table, no server needed)
npm run build -w @proxytable/client   # production build into packages/client/dist (the server serves it)
```

Tests that read the real Cockatrice folder are skipped unless `COCKATRICE_DIR` points at it
(for example `C:\Users\<you>\AppData\Local\Cockatrice\Cockatrice`):

```
COCKATRICE_DIR="C:\Users\<you>\AppData\Local\Cockatrice\Cockatrice" npm test
```
