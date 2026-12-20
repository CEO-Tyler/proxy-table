import { networkInterfaces, type NetworkInterfaceInfo } from 'node:os';

/** This machine's external IPv4 addresses (what a friend on the same network would type). */
export function lanAddresses(interfaces: Record<string, NetworkInterfaceInfo[] | undefined> = networkInterfaces()): string[] {
  const found: string[] = [];
  for (const infos of Object.values(interfaces)) {
    for (const info of infos ?? []) {
      // Older Node versions report the family as the number 4.
      const v4 = info.family === 'IPv4' || (info.family as unknown) === 4;
      if (v4 && !info.internal && !info.address.startsWith('169.254.')) found.push(info.address);
    }
  }
  return found;
}
