// Command line entry: `npm run server`. PORT (default 8787) and STATIC_DIR (default: the built
// client in packages/client/dist, when it exists) are read from the environment.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lanAddresses } from './lan.js';
import { startServer } from './server.js';

const DEFAULT_PORT = 8787;

const rawPort = process.env.PORT;
const port = rawPort === undefined || rawPort.trim() === '' ? DEFAULT_PORT : Number(rawPort);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  console.error(`PORT must be a whole number from 0 to 65535 (got "${rawPort}").`);
  process.exit(1);
}

const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'client', 'dist');
const staticDir = process.env.STATIC_DIR
  ? path.resolve(process.env.STATIC_DIR)
  : existsSync(path.join(clientDist, 'index.html'))
    ? clientDist
    : undefined;

try {
  const server = await startServer({ port, staticDir });
  console.log('Proxy Table server is running.');
  console.log(`  On this computer: http://localhost:${server.port}`);
  const lan = lanAddresses();
  for (const address of lan) console.log(`  On your network:  http://${address}:${server.port}`);
  if (lan.length === 0) console.log('  (no network address found; friends cannot reach this machine)');
  console.log(
    staticDir
      ? `Serving the web client from ${staticDir}`
      : 'No built web client found (packages/client/dist); only the game websocket is served.',
  );
  console.log('Friends use the "On your network" address (same Wi-Fi) or your forwarded public address. Press Ctrl+C to stop.');

  const stop = () => {
    void server.close().finally(() => process.exit(0));
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
} catch (err) {
  const code = (err as NodeJS.ErrnoException).code;
  console.error(
    code === 'EADDRINUSE'
      ? `Port ${port} is already in use. Close the other program, or pick another port (PORT=9000).`
      : `Could not start the server: ${(err as Error).message}`,
  );
  process.exit(1);
}
