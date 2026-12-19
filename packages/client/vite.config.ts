import { defineConfig } from 'vite';

// Relative base so the built client works from the game server's root and from any static host path.
export default defineConfig({
  base: './',
  build: { target: 'es2022' },
  worker: { format: 'es' },
});
