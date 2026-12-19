// What an error nothing caught does to the server program. Every game lives in this one process, so
// once it is running the error is logged and the games go on. Only a failed start ends the program,
// with a message to read first. (A rejected promise nobody handled arrives here too.)

export interface CrashGuard {
  /** The server is listening: from now on errors are logged, not fatal. */
  started(): void;
  /** Starting failed: say why and end the program. Only the first call ends it. */
  startFailed(error: unknown): void;
}

export interface CrashGuardOptions {
  /** `process`, or a stand-in in tests. */
  events: { on(event: 'uncaughtException', listener: (error: unknown) => void): unknown };
  log(text: string, error: unknown): void;
  /** Ends the program once the message can be read. */
  failStart(): void;
}

export function installCrashGuard({ events, log, failStart }: CrashGuardOptions): CrashGuard {
  let running = false;
  let failed = false;
  const startFailed = (error: unknown): void => {
    log('Proxy Table could not start:', error);
    if (failed) return;
    failed = true;
    failStart();
  };
  events.on('uncaughtException', (error) => {
    if (running) log('Unexpected error. Proxy Table keeps running; if a game misbehaves, close this window and start it again.', error);
    else startFailed(error);
  });
  return {
    started: () => void (running = true),
    startFailed,
  };
}
