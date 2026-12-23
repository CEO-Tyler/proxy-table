import { describe, expect, it } from 'vitest';
import { APP_VERSION, compareVersions, versionFromProtocols, versionProtocol } from './version.js';

describe('versions', () => {
  it('compare number by number, not as text', () => {
    expect(compareVersions('0.1.2', '0.1.10')).toBeLessThan(0);
    expect(compareVersions('0.2.0', '0.1.10')).toBeGreaterThan(0);
    expect(compareVersions('1.0', '1.0.0')).toBe(0);
  });

  it('travel as a websocket subprotocol and come back out of the header', () => {
    expect(versionFromProtocols(versionProtocol())).toBe(APP_VERSION);
    expect(versionFromProtocols('something-else, proxytable.v2.10.3')).toBe('2.10.3');
    for (const none of [undefined, '', 'chat', 'proxytable.v', 'proxytable.vnext']) expect(versionFromProtocols(none)).toBeNull();
  });
});
