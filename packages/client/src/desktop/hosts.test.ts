import { describe, expect, it } from 'vitest';
import { parseHosts } from './hosts.js';

describe('parseHosts', () => {
  it('reads one address a line, whatever the line endings', () => {
    const mark = String.fromCharCode(0xfeff);
    expect(parseHosts(mark + 'https://ann.example.ts.net\r\nbea.example.ts.net/\n\n# Cy, when his PC is on\n  cy.example.ts.net  \n')).toEqual({
      hosts: [
        { label: 'https://ann.example.ts.net', url: 'wss://ann.example.ts.net/ws' },
        { label: 'bea.example.ts.net/', url: 'wss://bea.example.ts.net/ws' },
        { label: 'cy.example.ts.net', url: 'wss://cy.example.ts.net/ws' },
      ],
      unread: [],
    });
  });

  it('counts an address once and reports lines that are not addresses', () => {
    const list = parseHosts('ann.example.ts.net\nhttps://ANN.example.ts.net/\nask Dee for hers\n192.168.1.20:8787');
    expect(list.hosts.map((h) => h.url)).toEqual(['wss://ann.example.ts.net/ws', 'ws://192.168.1.20:8787/ws']);
    expect(list.unread).toEqual(['ask Dee for hers']);
  });

  it('an empty file is no hosts', () => {
    expect(parseHosts('')).toEqual({ hosts: [], unread: [] });
  });
});
