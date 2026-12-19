import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { readConfig } from './config.js';

function good(env: Record<string, string | undefined>) {
  const result = readConfig(env);
  if (!result.ok) throw new Error(result.errors.join(' '));
  return result.config;
}

function errorsFor(env: Record<string, string | undefined>): string[] {
  const result = readConfig(env);
  return result.ok ? [] : result.errors;
}

describe('readConfig', () => {
  it('uses port 8787 and leaves every server limit at its default when nothing is set', () => {
    expect(good({})).toEqual({ port: 8787, limits: {} });
  });

  it('reads the port, the static directory and every limit', () => {
    const config = good({
      PORT: '9000',
      STATIC_DIR: 'site',
      MAX_ROOMS: '20',
      ROOM_TTL_MS: '60000',
      MAX_SOCKETS_PER_ADDRESS: '40',
      MAX_ROOM_CREATES_PER_MINUTE: '30',
    });
    expect(config).toEqual({
      port: 9000,
      staticDir: path.resolve('site'),
      limits: { maxRooms: 20, roomTtlMs: 60_000, maxSocketsPerAddress: 40, maxRoomCreatesPerMinute: 30 },
    });
  });

  it('treats empty and blank values as not set', () => {
    expect(good({ PORT: '', STATIC_DIR: '  ', MAX_ROOMS: ' ', ROOM_TTL_MS: '' })).toEqual({ port: 8787, limits: {} });
  });

  it('ignores spaces around STATIC_DIR and HOST too', () => {
    expect(good({ STATIC_DIR: ' site ', HOST: ' 127.0.0.1 ' })).toEqual({
      port: 8787,
      staticDir: path.resolve('site'),
      host: '127.0.0.1',
      limits: {},
    });
    expect(good({ HOST: '  ' })).toEqual({ port: 8787, limits: {} });
  });

  it('ignores spaces around a number (cmd.exe keeps the one before "&&")', () => {
    expect(good({ PORT: '9000 ', MAX_ROOMS: ' 5' })).toEqual({ port: 9000, limits: { maxRooms: 5 } });
  });

  it('accepts port 0 (any free port) and 65535', () => {
    expect(good({ PORT: '0' }).port).toBe(0);
    expect(good({ PORT: '65535' }).port).toBe(65535);
  });

  it.each(['abc', '-1', '1.5', '65536', '0x50', '1e3', 'Infinity', 'NaN'])('refuses PORT=%s, naming it', (value) => {
    expect(errorsFor({ PORT: value })).toEqual([`PORT must be a whole number from 0 to 65535 (got "${value}").`]);
  });

  it.each(['MAX_ROOMS', 'ROOM_TTL_MS', 'MAX_SOCKETS_PER_ADDRESS', 'MAX_ROOM_CREATES_PER_MINUTE'])(
    'refuses a %s that is not a whole number of at least 1',
    (name) => {
      for (const value of ['lots', '0', '-5', '2.5', 'Infinity', '99999999999999999999']) {
        const errors = errorsFor({ [name]: value });
        expect(errors, `${name}=${value}`).toHaveLength(1);
        expect(errors[0]).toContain(`${name} must be a whole number, 1 or more (got "${value}")`);
      }
    },
  );

  it('reports every bad value at once', () => {
    expect(errorsFor({ PORT: 'x', MAX_ROOMS: 'y' })).toHaveLength(2);
  });
});
