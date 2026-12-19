// The entry of ProxyTable.exe (a Node single executable application, see scripts/build-server.mjs).
// The web client is built into the program; settings are the same environment variables as
// `npm run server`. A double-clicked program's window closes when it exits, so a failure waits for
// Enter first. Bundled as CommonJS, so there is no top-level await here.
import { getAssetKeys, getRawAsset } from 'node:sea';
import { startFromEnv, waitForEnter } from './cli.js';
import { installCrashGuard } from './crashGuard.js';
import { webFiles } from './staticFiles.js';
import { stopOnSignals } from './stopOnSignals.js';

const out = (line: string): void => console.log(line);

async function fail(): Promise<never> {
  await waitForEnter(process.stdin, out);
  process.exit(1);
}

const guard = installCrashGuard({ events: process, log: (text, error) => console.error(text, error), failStart: () => void fail() });

async function run(): Promise<void> {
  const server = await startFromEnv({
    env: process.env,
    client: { staticAssets: webFiles(getAssetKeys(), getRawAsset) },
    out,
    err: (line) => console.error(line),
  });
  if (!server) return fail();
  guard.started();
  stopOnSignals(server);
}

void run().catch((error: unknown) => guard.startFailed(error));
