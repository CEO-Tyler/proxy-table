import type { NetworkInterfaceInfo } from 'node:os';
import { describe, expect, it } from 'vitest';
import { lanAddresses } from './lan.js';

const nic = (address: string, family: 'IPv4' | 'IPv6', internal = false) =>
  ({ address, family, internal, netmask: '', mac: '', cidr: null }) as NetworkInterfaceInfo;

describe('lanAddresses', () => {
  it('lists external IPv4 addresses only, skipping loopback, IPv6 and link-local', () => {
    const found = lanAddresses({
      Loopback: [nic('127.0.0.1', 'IPv4', true)],
      'Wi-Fi': [nic('fe80::1', 'IPv6'), nic('192.168.1.20', 'IPv4'), nic('169.254.3.4', 'IPv4')],
      Ethernet: [nic('10.0.0.7', 'IPv4')],
      Down: undefined,
    });
    expect(found).toEqual(['192.168.1.20', '10.0.0.7']);
  });
});
