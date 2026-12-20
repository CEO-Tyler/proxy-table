import type { RunningServer } from './server.js';

/** Ctrl+C (or a polite kill) disconnects everyone, then exits. */
export function stopOnSignals(server: RunningServer): void {
  const stop = () => {
    void server.close().finally(() => process.exit(0));
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}
