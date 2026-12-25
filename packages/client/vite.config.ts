import { defineConfig } from 'vite';
// @ts-expect-error: a plain script with no types; it runs only on the dev server.
import { xpTestingData } from '../../scripts/card-data.mjs';

// The client always talks to `/ws` on the host that served it. The game server takes it there
// directly; the dev server (`npm run client`) forwards it to `npm run server` (port 8787, or
// GAME_PORT). Not PORT: tools that start dev servers set that to the dev server's own port.
const gameServer = `http://127.0.0.1:${process.env.GAME_PORT || 8787}`;

// Relative base so the built client works from the game server's root and from any static host path.
export default defineConfig({
  plugins: [xpTestingData()],
  base: './',
  build: { target: 'es2022' },
  worker: { format: 'es' },
  server: { proxy: { '/ws': { target: gameServer, ws: true } } },
});
