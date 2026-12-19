// What an error nothing caught does to the server program.
import { EventEmitter } from 'node:events';
import { describe, expect, it } from 'vitest';
import { installCrashGuard } from './crashGuard.js';

function guarded() {
  const events = new EventEmitter();
  const logged: [string, unknown][] = [];
  let failures = 0;
  const guard = installCrashGuard({ events, log: (text, error) => logged.push([text, error]), failStart: () => void failures++ });
  return { events, guard, logged, failures: () => failures };
}

const boom = new Error('boom');

describe('installCrashGuard', () => {
  it('logs an error in a running server and keeps it running', () => {
    const g = guarded();
    g.guard.started();
    g.events.emit('uncaughtException', boom);
    g.events.emit('uncaughtException', boom);

    expect(g.failures()).toBe(0);
    expect(g.logged).toHaveLength(2);
    expect(g.logged[0]![0]).toMatch(/keeps running/i);
    expect(g.logged[0]![0]).not.toMatch(/stopped/i);
    expect(g.logged[0]![1]).toBe(boom);
  });

  it('ends the program, once, for an error while starting', () => {
    const g = guarded();
    g.events.emit('uncaughtException', boom);
    g.guard.startFailed(boom);

    expect(g.failures()).toBe(1);
    expect(g.logged[0]).toEqual(['Proxy Table could not start:', boom]);
    expect(g.logged).toHaveLength(2);
  });
});
