// The phase test page: one player against the simple bot, on the real rules engine.
import type { Card } from '@proxytable/shared';
import {
  apply, defaultAnswer, describeEvent, findDef, seedFrom, setupEvents, viewFor,
  type Action, type Answer, type CardLibrary, type GameEvent, type GameState, type ObjectView, type Prompt, type SeatView, type Step, type Target,
} from '@proxytable/rules';
import { botStep, newBot } from './bot.js';
import { practice, readDatabases, readDeck, sortFiles, startGame, type Deck } from './cards.js';

const ME = 0;
const BOT = 1;
const NAMES = ['Player', 'Bot'];
const PHASES: [string, Step][] = [['Untap', 'untap'], ['Upkeep', 'upkeep'], ['Draw', 'draw'], ['Main 1', 'main1'], ['Combat', 'beginCombat'], ['Main 2', 'main2'], ['End', 'end']];
const STOPS: [string, Step][] = [['Upkeep', 'upkeep'], ['Draw', 'draw'], ['Main 1', 'main1'], ['Combat', 'beginCombat'], ['Attack', 'declareAttackers'], ['Block', 'declareBlockers'], ['Main 2', 'main2'], ['End', 'end']];
const STEP_NAME: Record<string, string> = {
  untap: 'Untap', upkeep: 'Upkeep', draw: 'Draw', main1: 'Main 1', beginCombat: 'Start of combat', declareAttackers: 'Declare attackers',
  declareBlockers: 'Declare blockers', firstStrikeDamage: 'First strike damage', combatDamage: 'Combat damage', endCombat: 'End of combat', main2: 'Main 2', end: 'End step', cleanup: 'Cleanup',
};

let state: GameState;
let lib: CardLibrary;
let bot = newBot();
let log: string[] = [];
let seen = -1;
let message = '';
let timer: ReturnType<typeof setTimeout> | undefined;
let again: { cards: Card[]; deck: Deck } | null = null;

type Child = Node | string | null | false;
function h(tag: string, props: Record<string, unknown> | null, ...children: Child[]): HTMLElement {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name!);
  if (classes.length) el.className = classes.join(' ');
  Object.assign(el, props ?? {});
  for (const c of children) if (c) el.append(c);
  return el;
}
const button = (label: string, onclick: () => void, cls = '', disabled = false): HTMLElement =>
  h(`button${cls}`, { type: 'button', onclick, disabled }, label);
const root = document.getElementById('app')!;

// ---- setting up -------------------------------------------------------------------------------

function setup(note = ''): void {
  clearTimeout(timer);
  const status = h('p.note', null, note);
  const said = (text: string): void => void (status.textContent = text);
  const chooser = h('div', null);
  const picked = async (list: FileList | null): Promise<void> => {
    const { databases, decks } = sortFiles([...(list ?? [])]);
    chooser.replaceChildren();
    if (databases.length === 0 || decks.length === 0) return said('I need at least one card file (.xml) and one deck (.cod).');
    const select = h('select', null, ...decks.map((d, i) => h('option', { value: String(i) }, d.name))) as HTMLSelectElement;
    said(`Found ${databases.length} card file(s) and ${decks.length} deck(s).`);
    chooser.append(select, button('Play this deck', async () => {
      try {
        const cards = await readDatabases(databases, said);
        play({ cards, deck: readDeck(await decks[Number(select.value)]!.text()) });
      } catch (e) {
        said('That did not work: ' + (e as Error).message);
      }
    }, '.primary'));
  };
  const folder = h('input', { type: 'file' }) as HTMLInputElement;
  folder.setAttribute('webkitdirectory', '');
  folder.onchange = () => void picked(folder.files);
  const files = h('input', { type: 'file', multiple: true, accept: '.xml,.cod' }) as HTMLInputElement;
  files.onchange = () => void picked(files.files);
  root.replaceChildren(
    h('div.setup', null,
      h('h1', null, 'Phase test'),
      h('p', null, 'Play your own deck against a very simple computer player, to check that choosing a step by hand keeps the game there. Your files stay on this computer.'),
      h('label', null, 'Your Cockatrice folder (the one with cards.xml and decks): ', folder),
      h('label', null, 'or pick the card files and deck yourself: ', files),
      chooser,
      h('p', null, button('No files: use a practice deck', () => play(practice()))),
      status),
  );
}

function play(chosen: { cards: Card[]; deck: Deck }): void {
  clearTimeout(timer);
  again = chosen;
  const seed = seedFrom(Array.from({ length: 4 }, () => Math.floor(Math.random() * 2 ** 32)));
  try {
    const made = startGame(chosen.cards, chosen.deck, seed);
    state = made.state;
    lib = made.lib;
    log = [];
    seen = -1;
    bot = newBot();
    message = made.missing.length ? `Not in your card files (they have no rules): ${made.missing.join(', ')}` : '';
    note(setupEvents(state));
    render();
    schedule();
  } catch (e) {
    setup('The game could not start: ' + (e as Error).message);
  }
}

// ---- playing ----------------------------------------------------------------------------------

function note(events: readonly GameEvent[]): void {
  for (const ev of events) {
    if (ev.seq <= seen) continue;
    seen = ev.seq;
    if (ev.vis !== 'public' && !ev.vis.includes(ME)) continue;
    const line = describeEvent(state, lib, ev, NAMES);
    if (line !== null) log.push(line);
  }
}

function take(next: GameState): void {
  state = next;
  note(state.events);
  render();
  schedule();
}

function act(action: Action): void {
  const r = apply(state, lib, ME, action, state.v);
  if (!r.ok) {
    message = r.reason;
    return render();
  }
  message = '';
  take(r.state);
}
const answer = (p: Prompt, a: Answer): void => act({ t: 'answer', prompt: p.id, answer: a });

/** The bot moves a moment later, so that what it does can be followed. */
function schedule(): void {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const next = botStep(state, lib, BOT, bot);
    if (next) take(next);
  }, 600);
}

// ---- drawing ----------------------------------------------------------------------------------

const textOf = (o: ObjectView): string => {
  const def = o.def ? findDef(lib, o.def.key) : undefined;
  const face = def?.faces[o.def?.face === 'back' ? 1 : 0] as unknown as { card?: { typeLine?: string; manaCost?: string; text?: string; pt?: string }; typeLine?: string; text?: string } | undefined;
  const c = face?.card ?? face;
  return [c && 'manaCost' in c ? c.manaCost : '', c?.typeLine, c?.text].filter(Boolean).join('\n');
};

function cardEl(view: SeatView, o: ObjectView): HTMLElement {
  const actions = view.myActions.filter((a) => a.obj === o.id);
  const rules = o.rules as unknown as { power?: number | null; toughness?: number | null } | null;
  const counters = Object.entries(o.counters).map(([k, n]) => `${n} ${k}`).join(', ');
  return h(`div.card${o.tapped ? '.tapped' : ''}`, { title: textOf(o) },
    h('b', null, o.def?.name ?? 'Face-down card'),
    rules?.power != null ? h('span', null, `${rules.power}/${rules.toughness}`) : null,
    o.tapped ? h('em', null, 'tapped') : null,
    counters ? h('em', null, counters) : null,
    ...actions.map((a) => button(a.label, () => act(a.action), '.small')));
}

const nameIn = (view: SeatView, id: string): string =>
  [...view.battlefield, ...view.hand, ...view.command, ...view.exile, ...view.graveyards.flat()].find((o) => o.id === id)?.def?.name
  ?? view.stack.find((s) => s.id === id)?.source?.name ?? 'card';
const targetName = (view: SeatView, t: Target): string => {
  const x = t as unknown as { player?: number; seat?: number; obj?: string; id?: string };
  const seat = x.player ?? x.seat;
  return seat !== undefined ? NAMES[seat]! : nameIn(view, (x.obj ?? x.id)!);
};

/** The question the game is asking you, with controls for the common kinds. */
function promptEl(view: SeatView, p: Prompt): HTMLElement {
  const body = p.body;
  const box = h('div.prompt', null, h('h3', null, (p as unknown as { title?: string }).title ?? 'Your choice'));
  const usual = (): void => void box.append(button('Use the suggested answer', () => answer(p, p.default)));
  const checklist = (ids: readonly string[]): { el: HTMLElement; chosen: () => string[] } => {
    const boxes = ids.map((id) => h('input', { type: 'checkbox', value: id }) as HTMLInputElement);
    return { el: h('div.list', null, ...boxes.map((b) => h('label', null, b, nameIn(view, b.value)))), chosen: () => boxes.filter((b) => b.checked).map((b) => b.value) };
  };
  if (body.k === 'mulligan') {
    box.append(button('Keep this hand', () => answer(p, { k: 'mulligan', keep: true }), '.primary'), button('Mulligan', () => answer(p, { k: 'mulligan', keep: false })));
  } else if (body.k === 'bottom') {
    const list = checklist(body.from);
    box.append(h('p', null, `Put ${body.n} card(s) on the bottom.`), list.el, button('Done', () => answer(p, { k: 'bottom', objs: list.chosen() }), '.primary'));
  } else if (body.k === 'chooseObjects') {
    const list = checklist(body.from);
    box.append(h('p', null, body.text), list.el, button('Done', () => answer(p, { k: 'chooseObjects', objs: list.chosen() }), '.primary'));
  } else if (body.k === 'attackers') {
    const list = checklist(body.options.map((o) => o.id));
    box.append(h('p', null, 'Tick the creatures that attack.'), list.el, button('Attack with these', () => {
      const attacks = list.chosen().map((id) => ({ id, target: body.options.find((o) => o.id === id)!.targets[0]! }));
      answer(p, { k: 'attackers', attacks });
    }, '.primary'));
  } else if (body.k === 'blockers') {
    const picks = body.options.map((o) => ({ id: o.id, select: h('select', null, h('option', { value: '' }, 'does not block'), ...o.canBlock.map((a) => h('option', { value: a }, 'blocks ' + nameIn(view, a)))) as HTMLSelectElement }));
    box.append(...picks.map((x) => h('label', null, nameIn(view, x.id) + ' ', x.select)), button('Done blocking', () => answer(p, { k: 'blockers', blocks: picks.filter((x) => x.select.value).map((x) => ({ id: x.id, attackers: [x.select.value] })) }), '.primary'));
  } else if (body.k === 'targets') {
    const picks = body.legal.map((options) => h('select', null, ...options.map((t, i) => h('option', { value: String(i) }, targetName(view, t)))) as HTMLSelectElement);
    box.append(h('p', null, 'Choose the target(s).'), ...picks, button('Confirm', () => answer(p, { k: 'targets', chosen: picks.map((s, i) => [body.legal[i]![Number(s.value)]!]) }), '.primary'));
    usual();
  } else if (body.k === 'yesNo') {
    box.append(h('p', null, body.text), button('Yes', () => answer(p, { k: 'yesNo', yes: true })), button('No', () => answer(p, { k: 'yesNo', yes: false })));
  } else if (body.k === 'pay') {
    box.append(body.plan ? button('Pay (tap lands for me)', () => answer(p, p.default), '.primary') : h('p', null, 'You cannot pay for that.'));
  } else {
    usual();
  }
  if (view.myActions.some((a) => a.action.t === 'cancel')) box.append(button('Cancel', () => act({ t: 'cancel' })));
  return box;
}

function stopsEl(view: SeatView): HTMLElement {
  const stops = view.players[ME]!.stops!;
  const row = (label: string, key: 'own' | 'opponents'): HTMLElement =>
    h('div.stops', null, h('span', null, label), ...STOPS.map(([name, step]) => {
      const on = h('input', { type: 'checkbox', checked: stops[key].includes(step) }) as HTMLInputElement;
      on.onchange = () => act({ t: 'setStops', stops: { ...stops, [key]: on.checked ? [...stops[key], step] : stops[key].filter((s) => s !== step) } });
      return h('label', null, on, name);
    }));
  return h('details', { open: true }, h('summary', null, 'Auto-skip: the game stops only at the ticked steps'), row('My turn', 'own'), row("Bot's turn", 'opponents'),
    h('div', null, button('Untick everything (skip as much as possible)', () => act({ t: 'setStops', stops: { ...stops, own: [], opponents: [], passUntil: null } }))));
}

function side(view: SeatView, seat: number): HTMLElement {
  const p = view.players[seat]!;
  const mine = view.battlefield.filter((o) => o.controller === seat);
  return h('section', null,
    h('h2', null, `${NAMES[seat]}: ${p.life} life · ${p.handCount} in hand · ${p.libraryCount} in library · ${view.graveyards[seat]!.length} in graveyard`),
    h('div.row', null, ...mine.map((o) => cardEl(view, o))));
}

function render(): void {
  const view = viewFor(state, lib, ME);
  const held = view.turn.held === ME && view.stack.length === 0;
  const pass = view.myActions.find((a) => a.action.t === 'pass');
  const prompt = view.myPrompt;
  const openDetails = document.querySelector('details')?.open ?? true;
  const stops = stopsEl(view) as HTMLDetailsElement;
  stops.open = openDetails;
  root.replaceChildren(
    h('div.game', null,
      h('main', null,
        h('header', null,
          h('strong', null, `Turn ${view.turn.number} · ${view.turn.active === ME ? 'your' : "bot's"} turn · ${STEP_NAME[view.turn.step]}`),
          held ? h('span.held', null, 'Held here because you chose this step') : null),
        h('div.phases', null, h('span', null, 'Go to:'), ...PHASES.map(([name, step]) =>
          button(name, () => act({ t: 'fix', op: { op: 'setStep', step, active: null } }), view.turn.step === step ? '.current' : '', view.stage !== 'playing'))),
        h('div.bar', null,
          pass && !prompt ? button(held ? 'Move to Next Step' : 'Pass', () => act(pass.action), '.primary') : null,
          !pass && !prompt && !view.result ? h('span', null, 'Waiting for the bot…') : null,
          view.result ? h('b', null, view.players[ME]!.status === 'playing' ? 'You win!' : 'Game over.') : null,
          button('Restart', () => play(again!)), button('Other deck', () => setup())),
        message ? h('p.note', null, message) : null,
        prompt ? promptEl(view, prompt) : null,
        side(view, BOT),
        view.stack.length ? h('section', null, h('h2', null, 'Stack (top first)'), h('div.row', null, ...view.stack.map((s) => h('div.card', null, h('b', null, s.source?.name ?? 'ability'), h('span', null, s.text))))) : null,
        side(view, ME),
        h('section', null, h('h2', null, 'Your hand'), h('div.row', null, ...view.hand.map((o) => cardEl(view, o)))),
        view.command.length ? h('section', null, h('h2', null, 'Command zone'), h('div.row', null, ...view.command.map((o) => cardEl(view, o)))) : null),
      h('aside', null, stops, h('h2', null, 'Log'), h('div.log', null, ...log.slice(-150).map((l) => h('div', null, l))))),
  );
  const list = root.querySelector('.log')!;
  list.scrollTop = list.scrollHeight;
}

void defaultAnswer; // (the bot uses it; kept out of the page's own choices)
setup();
