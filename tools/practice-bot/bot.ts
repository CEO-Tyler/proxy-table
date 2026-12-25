// A throwaway opponent for trying changes alone. It joins any waiting room on a test server as
// "Practice Bot" and plays badly. Not part of the game; needs the invented `?fixtures` decks.
//   npx tsx tools/practice-bot/bot.ts          (server on 127.0.0.1:8899)
import WebSocket from 'ws';
import { deckCardData, chunkCards } from '../../packages/client/src/net/rulesCards.js';
import { FIXTURE_DECKS, fixtureIndex } from '../../packages/client/src/demo/fixtures.js';
import type { CardRef } from '../../packages/shared/src/index.js';
import { readFileSync } from 'node:fs';
import { versionProtocol } from '../../packages/shared/src/version.js';

const VERSION: string = JSON.parse(readFileSync(new globalThis.URL('../../package.json', import.meta.url), 'utf8')).version;

const URL = process.env.BOT_SERVER ?? 'ws://127.0.0.1:8899/ws';
const NAME = 'Practice Bot';
const PACE_MS = 900;

const index = fixtureIndex();
const list = FIXTURE_DECKS['Birch Roots.cod']!;
const refs = (zone: string): CardRef[] =>
  list.entries.filter((e) => e.zone === zone).flatMap((e) => Array.from({ length: e.count }, () => ({ name: e.name, set: e.set, num: e.num })));
const deck = { cards: refs('main'), commanders: refs('commander') };

const taken = new Set<string>();

function open(onMessage: (m: any, send: (x: object) => void) => void, first: object): WebSocket {
  // The server turns away a client that does not say which version it is.
  const ws = new WebSocket(URL, versionProtocol(VERSION), { origin: URL.replace(/^ws/, 'http').replace(/\/ws$/, '') });
  const send = (x: object): void => void (ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(x)));
  ws.on('open', () => send(first));
  ws.on('message', (data) => onMessage(JSON.parse(String(data)), send));
  ws.on('error', (e) => console.log('connection:', e.message));
  ws.on('close', (code, why) => console.log('closed', code, String(why)));
  return ws;
}

function play(room: string, mode: 'manual' | 'rules'): void {
  let seat = -1;
  let timer: NodeJS.Timeout | undefined;
  let decked = false;
  let turnPlayed = 0;
  const skipped = new Set<string>();
  const later = (fn: () => void, ms = PACE_MS): void => {
    clearTimeout(timer);
    timer = setTimeout(fn, ms);
  };

  /** A free table: untap, a land, what the lands pay for, swing, pass. */
  function freeTurn(view: any, send: (x: object) => void): void {
    const me = view.players[seat];
    const other = view.players.find((p: any) => p.seat !== seat);
    const card = (c: any) => index.findCard(c.ref);
    const isLand = (c: any): boolean => /land/i.test(card(c)?.mainType ?? '');
    const field: any[] = me.zones.battlefield;
    const steps: object[] = field.filter((c) => c.tapped).map((c) => ({ t: 'tap', iid: c.iid, tapped: false }));
    const land = view.hand.find(isLand);
    if (land) steps.push({ t: 'move', iid: land.iid, to: 'battlefield' });
    let mana = field.filter(isLand).length + (land ? 1 : 0);
    for (const c of view.hand.filter((c: any) => !isLand(c))) {
      // The mana value, read off the cost: {2}{G} is three.
      const cost = (String(card(c)?.manaCost ?? '').match(/[^{}]+/g) ?? []).reduce((n, s) => n + (/^\d+$/.test(s) ? Number(s) : s === 'X' ? 0 : 1), 0);
      if (cost > mana) continue;
      mana -= cost;
      steps.push({ t: 'move', iid: c.iid, to: /instant|sorcery/i.test(card(c)?.mainType ?? '') ? 'graveyard' : 'battlefield' });
    }
    const attacker = field.find((c) => /creature/i.test(card(c)?.mainType ?? ''));
    if (attacker && other) steps.push({ t: 'attack', seat: other.seat, iid: attacker.iid }, { t: 'tap', iid: attacker.iid, tapped: true });
    // Rings once, early, so that the bell can be heard.
    if (view.turn.number <= 2 && other) steps.push({ t: 'ding', seat: other.seat });
    steps.push({ t: 'passTurn' });
    const next = (): void => {
      const step = steps.shift();
      if (!step) return;
      send(step);
      later(next);
    };
    next();
  }

  /** A rules table: the default answer to every question, else a land, a spell, or pass. */
  function rulesMove(view: any, v: number, send: (x: object) => void): void {
    const prompt = view.myPrompt;
    const act = (action: object): void => send({ t: 'rules', action, v });
    if (prompt) {
      if (prompt.body.k === 'pay' && prompt.body.plan === null) return act({ t: 'cancel' });
      if (prompt.body.k === 'attackers') {
        const attacks = prompt.body.options.filter((o: any) => o.targets.length > 0).map((o: any) => ({ id: o.id, target: o.targets[0] }));
        return act({ t: 'answer', prompt: prompt.id, answer: { k: 'attackers', attacks } });
      }
      return act({ t: 'answer', prompt: prompt.id, answer: prompt.default });
    }
    const mine = view.turn.active === seat && view.stack.length === 0;
    const hint = (t: string) => view.myActions.find((h: any) => h.action.t === t && !skipped.has(`${view.turn.number} ${h.obj}`));
    const choice = mine ? hint('playLand') ?? hint('cast') : undefined;
    if (choice) {
      // Tried once a turn, so a spell it cannot finish is not tried for ever.
      skipped.add(`${view.turn.number} ${choice.obj}`);
      return act(choice.action);
    }
    const pass = view.myActions.find((h: any) => h.action.t === 'pass');
    if (pass) act(pass.action);
  }

  const ws = open((m, send) => {
    if (m.t === 'seat') seat = m.seat;
    else if (m.t === 'error') console.log(`room ${room}: ${m.text}`);
    else if (m.t === 'rulesRefused') console.log(`room ${room}: refused: ${m.reason}`);
    else if (m.t === 'state') {
      const view = m.view ?? m.state ?? m;
      if (!decked && !view.started) {
        decked = true;
        if (mode === 'rules') {
          const chunks = chunkCards(deckCardData(deck, index as never).cards);
          chunks.forEach((cards, i) => send({ t: 'rulesCards', cards, ...(i === 0 ? { reset: true } : {}) }));
        }
        send({ t: 'deck', ...deck });
      }
      if (mode === 'manual' && view.started && view.turn?.activeSeat === seat && turnPlayed !== view.turn.number) {
        turnPlayed = view.turn.number;
        later(() => freeTurn(view, send), 1500);
      }
    } else if (m.t === 'rulesView' && !m.view.result) {
      later(() => rulesMove(m.view, m.v, send));
    }
  }, { t: 'join', room, name: NAME });
  ws.on('close', () => {
    clearTimeout(timer);
    console.log(`left room ${room}`);
  });
  console.log(`joining room ${room} (${mode})`);
}

open((m) => {
  if (m.t !== 'roomList') return;
  for (const r of m.rooms) {
    const free = !r.started && r.seats.length === 1 && r.seats[0].name !== NAME && !/bot test/i.test(r.name);
    if (free && !taken.has(r.id)) {
      taken.add(r.id);
      play(r.id, r.mode);
    }
  }
}, { t: 'rooms' });
console.log(`Practice Bot is waiting on ${URL}. Make a room and it will join.`);
