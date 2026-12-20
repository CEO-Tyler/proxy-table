// The chat box: a message stays in the box unless it was really sent.
import type { ClientMsg } from '@proxytable/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asFake, fakeGlobals } from '../testing/fakeDom.js';
import { noteSend } from '../net/serverBus.js';
import { ChatPanel } from './chat.js';
import type { Ui } from './uiTypes.js';

beforeEach(() => {
  for (const [name, value] of Object.entries(fakeGlobals())) vi.stubGlobal(name, value);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

function panel(went: boolean | 'not reported') {
  const sent: ClientMsg[] = [];
  const ui = {
    view: { log: [], players: [] },
    send: (m: ClientMsg) => {
      sent.push(m);
      if (went !== 'not reported') noteSend(went);
    },
  } as unknown as Ui;
  const chat = new ChatPanel(() => ui);
  const element = asFake(chat.element);
  const input = element.find('chat box', (el) => el.className === 'chat-input');
  const form = element.find('chat form', (el) => el.tagName === 'form');
  return { sent, input, submit: () => form.dispatch('submit') };
}

describe('sending chat', () => {
  it('clears the box once the message went', () => {
    const p = panel(true);
    p.input.value = ' hello ';
    p.submit();
    expect(p.sent).toEqual([{ t: 'chat', text: 'hello' }]);
    expect(p.input.value).toBe('');
  });

  it('keeps what was typed when there was no connection to send it on', () => {
    const p = panel(false);
    p.input.value = 'hello';
    p.submit();
    expect(p.sent).toHaveLength(1);
    expect(p.input.value).toBe('hello');
  });

  it('clears the box where nothing reports the outcome (the demo)', () => {
    noteSend(false); // left over from an earlier failure
    const p = panel('not reported');
    p.input.value = 'hello';
    p.submit();
    expect(p.input.value).toBe('');
  });

  it('sends nothing for an empty box', () => {
    const p = panel(true);
    p.input.value = '   ';
    p.submit();
    expect(p.sent).toEqual([]);
  });
});
