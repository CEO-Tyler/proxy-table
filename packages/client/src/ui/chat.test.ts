// The chat box: a message stays in the box unless it was really sent.
import type { ClientMsg } from '@proxytable/shared';
import { describe, expect, it } from 'vitest';
import { noteSend } from '../net/serverBus.js';
import { asFake } from '../testing/fakeDom.js';
import { byClass, useFakeDom } from '../testing/tableKit.js';
import { ChatPanel } from './chat.js';
import type { Ui } from './uiTypes.js';

useFakeDom();

/** `went` is what the connection reports for the send; 'not reported' is the demo, which reports nothing. */
function send(text: string, went: boolean | 'not reported') {
  const sent: ClientMsg[] = [];
  const ui = {
    view: { log: [], players: [] },
    send: (m: ClientMsg) => {
      sent.push(m);
      if (went !== 'not reported') noteSend(went);
    },
  } as unknown as Ui;
  const element = asFake(new ChatPanel(() => ui).element);
  const input = byClass(element, 'chat-input');
  input.value = text;
  element.find('chat form', (el) => el.tagName === 'form').dispatch('submit');
  return { sent, box: input.value };
}

describe('sending chat', () => {
  it('clears the box once the message went, trimmed', () => {
    expect(send(' hello ', true)).toEqual({ sent: [{ t: 'chat', text: 'hello' }], box: '' });
  });

  it('keeps what was typed when there was no connection to send it on', () => {
    expect(send('hello', false)).toMatchObject({ box: 'hello' });
  });

  it('clears the box where nothing reports the outcome (the demo)', () => {
    noteSend(false); // left over from an earlier failure
    expect(send('hello', 'not reported').box).toBe('');
  });

  it('sends nothing for an empty box', () => {
    expect(send('   ', true).sent).toEqual([]);
  });
});
