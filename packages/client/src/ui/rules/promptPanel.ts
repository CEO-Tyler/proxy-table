// The question the game is asking this player, with a control for every kind of prompt
// (packages/rules prompts.ts). The default answer is always one click (OK in the bar does the same);
// a kind this client does not know yet is still shown by its title and answered with its default.
import type { Answer, Prompt, StackItemView, Target } from '@proxytable/rules';
import { h } from '../dom.js';
import type { Ui } from '../uiTypes.js';
import type { RulesController } from './controller.js';
import { rangeText, type PromptDraft } from './draft.js';
import { openFixPanel } from './fixPanel.js';
import { answerText, costText, forYou, objName, planText, sameTarget, seatName, targetName, type Names } from './words.js';

const COLOR_NAME: Record<string, string> = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' };
const ZONE_WORDS: Record<string, string> = { graveyard: 'your graveyard', exile: 'exile', hand: 'your hand', library: 'your library', battlefield: 'the battlefield', stack: 'the stack', command: 'the command zone' };

/**
 * The words of each mode. The game may name them only "Mode 1", "Mode 2"…; then the bullet lines
 * of the spell or ability on the stack with as many modes give their text.
 */
export function modeTexts(texts: readonly string[], stack: readonly StackItemView[]): string[] {
  if (!texts.every((t) => /^Mode \d+$/.test(t))) return [...texts];
  for (const item of stack) {
    const bullets = item.text.split('\n').filter((l) => /^\s*[•●*-]\s+/.test(l)).map((l) => l.replace(/^\s*[•●*-]\s+/, '').trim());
    if (bullets.length === texts.length) return bullets.map((b, i) => texts[i] + ': ' + b);
  }
  return [...texts];
}

interface Ctx {
  ui: Ui;
  rules: RulesController;
  prompt: Prompt;
  draft: PromptDraft;
  names: Names;
  /** Sends an answer from a control of this panel. */
  send(answer: Answer, el: Element): void;
  /** Redraws the panel after a pick. */
  redraw(): void;
  /** Updates only the Confirm rows (after a typed number, so the field keeps its focus). */
  soft(): void;
  confirmRows: { el: HTMLElement; label: string }[];
}

const btn = (label: string, onclick: (el: HTMLButtonElement) => void, cls = ''): HTMLButtonElement => {
  const b = h('button.btn', { type: 'button', class: cls }, label);
  b.addEventListener('click', () => onclick(b));
  return b;
};

/** A chip that toggles a pick. */
const chip = (label: string, on: boolean, onclick: () => void, title = ''): HTMLButtonElement => {
  const b: HTMLButtonElement = h('button.r-chip', { type: 'button', class: on ? 'on' : '', title }, label);
  b.addEventListener('click', onclick);
  return b;
};

function numberInput(value: number, min: number | null, max: number | null, change: (n: number) => void): HTMLInputElement {
  const input = h('input.r-number', { type: 'number', value: String(value) });
  if (min !== null) input.min = String(min);
  if (max !== null) input.max = String(max);
  input.addEventListener('input', () => change(Math.trunc(Number(input.value) || 0)));
  return input;
}

/** Confirm (the player's own picks) and Suggested (the prompt's default). */
function confirmRow(c: Ctx, label = 'Confirm'): HTMLElement {
  const row = h('div.r-prompt-actions');
  fillConfirm(c, row, label);
  c.confirmRows.push({ el: row, label });
  return row;
}

function fillConfirm(c: Ctx, row: HTMLElement, label: string): void {
  const problem = c.draft.problem();
  const confirm = btn(label, (el) => {
    const answer = c.draft.answer();
    if (answer) c.send(answer, el);
  }, 'accent');
  confirm.disabled = problem !== null;
  row.replaceChildren(
    confirm,
    btn('Use the suggestion (' + answerText(c.names, c.prompt.default) + ')', (el) => c.send(c.prompt.default, el)),
    ...(problem ? [h('span.r-problem', null, problem)] : []),
  );
}

function body(c: Ctx): (HTMLElement | null)[] {
  const { prompt, draft, names } = c;
  const b = prompt.body as Prompt['body'];
  switch (b.k) {
    case 'mulligan':
      return [
        h('p', null, 'Keep this hand of ' + b.handSize + ' cards?' + (b.free ? ' This mulligan is free.' : '')),
        h('div.r-prompt-actions', null, btn('Keep', (el) => c.send({ k: 'mulligan', keep: true }, el), 'accent'), btn('Mulligan', (el) => c.send({ k: 'mulligan', keep: false }, el))),
      ];
    case 'bottom':
      return [
        h('p', null, 'Put ' + b.n + ' card' + (b.n === 1 ? '' : 's') + ' from your hand on the bottom of your library (click them here or in your hand; the first picked goes on the bottom first).'),
        h('div.r-chips', null, ...b.from.map((id) => chip(objName(names, id) + (draft.objs.includes(id) ? ' #' + (draft.objs.indexOf(id) + 1) : ''), draft.objs.includes(id), () => (draft.toggleObj(id, b.n), c.redraw())))),
        confirmRow(c),
      ];
    case 'targets':
      return [
        ...b.reqs.map((req, i) =>
          h(
            'div.r-req',
            { class: i === draft.activeReq ? 'active' : '' },
            h('button.r-req-name', { type: 'button', title: 'Clicks on the table fill this one', onclick: () => ((draft.activeReq = i), c.redraw()) }, req.text + ' (' + rangeText(req.min, req.max) + ')'),
            h(
              'div.r-chips',
              null,
              ...(b.legal[i] ?? []).map((t) => {
                const on = (draft.chosen[i] ?? []).some((x) => sameTarget(x, t));
                return chip(targetName(names, t), on, () => {
                  draft.activeReq = i;
                  draft.toggleTarget(t);
                  c.redraw();
                });
              }),
              (b.legal[i] ?? []).length === 0 ? h('span.muted', null, 'Nothing can be chosen.') : null,
            ),
          ),
        ),
        h('p.muted', null, 'Click the highlighted cards or players, or the names here.'),
        confirmRow(c),
      ];
    case 'modes':
      return [
        h('p', null, 'Choose ' + rangeText(b.min, b.max) + ':'),
        h('div.r-list.r-modes', null, ...modeTexts(b.texts, c.rules.view?.stack ?? []).map((text, i) => chip(text, draft.modes.includes(i), () => (draft.toggleMode(i), c.redraw())))),
        confirmRow(c),
      ];
    case 'x':
      return [h('label.r-field', null, 'X = ', numberInput(draft.n, 0, b.max, (n) => ((draft.n = n), c.soft())), b.max === null ? null : h('span.muted', null, ' (at most ' + b.max + ')')), confirmRow(c)];
    case 'divide':
      return [
        h('p', null, 'Divide ' + b.total + ' among them (at least ' + b.min + ' each).'),
        ...b.among.map((t, i) => h('label.r-field', null, targetName(names, t) + ': ', numberInput(draft.amounts[i] ?? 0, b.min, b.total, (n) => ((draft.amounts[i] = n), c.soft())))),
        confirmRow(c),
      ];
    case 'pay': {
      const casting = c.rules.view?.myActions.some((x) => x.action.t === 'cancel') === true;
      const cancel = casting ? btn('Cancel', (el) => void c.rules.act({ t: 'cancel' }, { el })) : null;
      if (b.plan === null) {
        return [
          h('p', null, 'Pay ' + costText(b.cost) + '. ' + planText(names, null)),
          h('p.muted', null, 'Make mana first (click your lands), then pay from your pool, or cancel.'),
          h('div.r-prompt-actions', null, cancel ? (cancel.classList.add('accent'), cancel) : null, btn('Pay from my pool as it is', (el) => c.send({ k: 'pay', plan: null }, el))),
        ];
      }
      return [
        h('p', null, 'Pay ' + costText(b.cost) + '.'),
        h('p.r-plan', null, 'Suggested: ' + planText(names, b.plan)),
        h('p.muted', null, 'Or tap lands yourself first (click them), then pay from your pool.'),
        h('div.r-prompt-actions', null, btn('Pay', (el) => c.send({ k: 'pay', plan: b.plan }, el), 'accent'), btn('Pay from my pool as it is', (el) => c.send({ k: 'pay', plan: null }, el)), cancel),
      ];
    }
    case 'orderTriggers':
      return [
        h('p', null, 'Order your triggered abilities. The first goes on the stack first, so it resolves last.'),
        h(
          'ol.r-order',
          null,
          ...draft.order.map((id, i) => {
            const item = b.items.find((x) => x.id === id);
            return h(
              'li',
              null,
              h('span', null, (item?.source ? objName(names, item.source) + ': ' : '') + (item?.text ?? id)),
              h('button.mini', { type: 'button', title: 'Earlier', disabled: i === 0, onclick: () => (draft.moveTrigger(i, -1), c.redraw()) }, '↑'),
              h('button.mini', { type: 'button', title: 'Later', disabled: i === draft.order.length - 1, onclick: () => (draft.moveTrigger(i, 1), c.redraw()) }, '↓'),
            );
          }),
        ),
        confirmRow(c),
      ];
    case 'attackers': {
      const defenders: Target[] = [];
      for (const t of b.options.flatMap((o) => o.targets)) if (!defenders.some((d) => sameTarget(d, t))) defenders.push(t);
      return [
        h('p', null, 'Choose attackers: click your creatures, or pick here.' + (b.must.length > 0 ? ' Some must attack if able.' : '')),
        h(
          'div.r-chips',
          null,
          h('span.muted', null, 'Clicked creatures attack: '),
          ...defenders.map((t) => chip(targetName(names, t), draft.attackTarget !== null && sameTarget(draft.attackTarget, t), () => ((draft.attackTarget = t), c.redraw()))),
        ),
        ...b.options.map((o) => {
          const sel = h('select', null, h('option', { value: '' }, 'does not attack'), ...o.targets.map((t, i) => h('option', { value: String(i) }, 'attacks ' + targetName(names, t))));
          const now = draft.attacks.get(o.id);
          sel.value = now ? String(o.targets.findIndex((t) => sameTarget(t, now))) : '';
          sel.addEventListener('change', () => {
            draft.setAttack(o.id, sel.value === '' ? null : (o.targets[Number(sel.value)] ?? null));
            c.redraw();
          });
          return h('label.r-field', null, objName(names, o.id) + (b.must.includes(o.id) ? ' (must attack)' : '') + ': ', sel);
        }),
        h(
          'div.r-prompt-actions',
          null,
          ...defenders.map((t) =>
            btn('All attack ' + targetName(names, t), () => {
              for (const o of b.options) {
                const match = o.targets.find((x) => sameTarget(x, t));
                if (match) draft.setAttack(o.id, match);
              }
              c.redraw();
            }),
          ),
        ),
        confirmRow(c, 'Attack'),
      ];
    }
    case 'blockers':
      return [
        h('p', null, 'Choose blockers: click one of your creatures, then the attacker it blocks; or pick here.'),
        ...b.options.map((o) => {
          if (o.maxBlocks > 1) {
            const now = draft.blocks.get(o.id) ?? [];
            return h(
              'div.r-field',
              null,
              objName(names, o.id) + ' blocks: ',
              ...o.canBlock.map((a) => chip(objName(names, a), now.includes(a), () => (draft.setBlock(o.id, now.includes(a) ? now.filter((x) => x !== a) : [...now, a].slice(-o.maxBlocks)), c.redraw()))),
            );
          }
          const sel = h('select', null, h('option', { value: '' }, 'does not block'), ...o.canBlock.map((a) => h('option', { value: a }, 'blocks ' + objName(names, a))));
          sel.value = draft.blocks.get(o.id)?.[0] ?? '';
          sel.addEventListener('change', () => {
            draft.setBlock(o.id, sel.value === '' ? [] : [sel.value]);
            c.redraw();
          });
          return h('label.r-field', null, objName(names, o.id) + ': ', sel);
        }),
        confirmRow(c, 'Block'),
      ];
    case 'assignDamage':
      return [
        h('p', null, objName(names, b.source) + ' deals ' + b.total + ' damage' + (b.trample ? ' (trample: the rest may go to the last one)' : '') + '.'),
        ...b.recipients.map((t, i) =>
          h('label.r-field', null, targetName(names, t) + ' (lethal ' + (b.lethal[i] ?? 0) + '): ', numberInput(draft.amounts[i] ?? 0, 0, b.total, (n) => ((draft.amounts[i] = n), c.soft()))),
        ),
        confirmRow(c),
      ];
    case 'replacement':
      return [h('p', null, 'Which applies first?'), h('div.r-list', null, ...b.options.map((text, i) => btn(text, (el) => c.send({ k: 'replacement', choice: i }, el))))];
    case 'commanderToCommand': {
      // CR 903.9: the commander is in (or on its way to) a graveyard, exile, hand or library; the question is whether it goes to the command zone instead.
      const where = ZONE_WORDS[b.from] ?? b.from;
      return [
        h('p', null, 'Your commander ' + objName(names, b.obj) + ' went to ' + where + '. Move it to the command zone?'),
        h('div.r-prompt-actions', null, btn('Yes, to the command zone', (el) => c.send({ k: 'commanderToCommand', move: true }, el), 'accent'), btn('No, leave it in ' + where, (el) => c.send({ k: 'commanderToCommand', move: false }, el))),
      ];
    }
    case 'yesNo':
      return [h('p', null, b.text), h('div.r-prompt-actions', null, btn('Yes', (el) => c.send({ k: 'yesNo', yes: true }, el), 'accent'), btn('No', (el) => c.send({ k: 'yesNo', yes: false }, el)))];
    case 'chooseObjects':
      return [
        h('p', null, b.text + ' (' + rangeText(b.min, b.max) + ')'),
        h('div.r-chips', null, ...b.from.map((id) => chip(objName(names, id), draft.objs.includes(id), () => (draft.toggleObj(id, b.max), c.redraw())))),
        confirmRow(c),
      ];
    case 'choosePlayer':
      return [h('p', null, b.text), h('div.r-prompt-actions', null, ...b.options.map((s) => btn(seatName(names, s), (el) => c.send({ k: 'choosePlayer', seat: s }, el))))];
    case 'chooseColor':
      return [h('p', null, b.text), h('div.r-prompt-actions', null, ...b.options.map((col) => btn(COLOR_NAME[col] ?? col, (el) => c.send({ k: 'chooseColor', color: col }, el))))];
    case 'chooseNumber':
      return [h('p', null, b.text), h('label.r-field', null, numberInput(draft.n, b.min, b.max, (n) => ((draft.n = n), c.soft())), h('span.muted', null, ' (' + b.min + ' to ' + b.max + ')')), confirmRow(c)];
    case 'chooseType': {
      const free = b.free ? h('input', { type: 'text', value: draft.text, placeholder: 'or type one' }) : null;
      free?.addEventListener('input', () => {
        draft.text = free.value;
        c.soft();
      });
      return [
        h('p', null, b.text),
        h('div.r-chips', null, ...b.options.map((t) => chip(t, draft.text === t, () => ((draft.text = t), c.redraw())))),
        free,
        confirmRow(c),
      ];
    }
    case 'legend':
      return [h('p', null, 'Two legendary permanents with the same name: keep which one? The other goes to the graveyard.'), h('div.r-prompt-actions', null, ...b.objs.map((id) => btn('Keep ' + objName(names, id), (el) => c.send({ k: 'legend', keep: id }, el))))];
    case 'confirmReading':
      return [
        h('p', null, 'The game reads ' + objName(names, b.obj) + ' as:'),
        h('blockquote.r-reading', null, b.explained),
        h('div.r-prompt-actions', null, btn('Apply this reading', (el) => c.send({ k: 'confirmReading', apply: true }, el), 'accent'), btn('Resolve it by hand', (el) => c.send({ k: 'confirmReading', apply: false }, el))),
      ];
    case 'resolveByHand': {
      const name = b.obj ? objName(names, b.obj) : null;
      const data = name ? c.ui.index.findCard({ name, set: '', num: '' }) : undefined;
      return [
        h('p', null, (name ? name + ': ' : '') + 'the game cannot do this by itself. Do what it says with fixes, then press Done.'),
        h('blockquote.r-reading', null, b.text || data?.text || '(no text)'),
        h(
          'div.r-prompt-actions',
          null,
          btn('Done', (el) => c.send({ k: 'resolveByHand', done: true }, el), 'accent'),
          btn('Fix…', () => void openFixPanel(c.rules)),
          btn('Draw a card', (el) => void c.rules.fix({ op: 'draw', seat: c.rules.seat ?? 0, n: 1 }, { el })),
          btn('Create a token…', () => void openFixPanel(c.rules, { kind: 'token', values: { controller: c.rules.seat ?? 0 } })),
          btn('Move a card…', () => void openFixPanel(c.rules, { kind: 'move' })),
          btn('Life…', () => void openFixPanel(c.rules, { kind: 'life' })),
        ),
        h('p.muted', null, 'Right-click any card or player for quick fixes.'),
      ];
    }
    default: {
      // A question this version of the client does not know: its title and its default.
      const kind = (b as { k: string }).k;
      return [
        h('p', null, 'The game asks: ' + prompt.title + '.'),
        h('p.muted', null, 'This kind of question (' + kind + ') is new to this page. Its suggested answer is below; reload the page to get the newest version.'),
        h('div.r-prompt-actions', null, btn('OK (' + answerText(names, prompt.default) + ')', (el) => c.send(prompt.default, el), 'accent'), btn('Fix…', () => void openFixPanel(c.rules))),
      ];
    }
  }
}

/** The panel for the viewer's current question; null when there is none. */
export function renderPrompt(ui: Ui, redraw: () => void): HTMLElement | null {
  const rules = ui.rules;
  const prompt = rules?.view?.myPrompt ?? null;
  const draft = rules?.draft ?? null;
  if (!rules || !prompt || !draft) return null;
  const names = rules.names;
  const c: Ctx = {
    ui,
    rules,
    prompt,
    draft,
    names,
    send: (answer, el) => void rules.answer(answer, { el }),
    redraw: () => {
      redraw();
      ui.rerender();
    },
    soft: () => {
      for (const row of c.confirmRows) fillConfirm(c, row.el, row.label);
    },
    confirmRows: [],
  };
  return h(
    'section.r-prompt',
    { dataset: { kind: prompt.body.k } },
    h('div.r-prompt-head', null, h('span.r-prompt-title', null, titleFor(prompt, names)), prompt.for ? h('span.muted', null, objName(names, prompt.for)) : null),
    ...body(c),
  );
}

function titleFor(prompt: Prompt, names: Names): string {
  const t = prompt.title;
  void names;
  // The engine words its titles for everyone ("keep their opening hand"); this one is the viewer's own.
  return t ? forYou(t.charAt(0).toUpperCase() + t.slice(1)) : 'The game asks you';
}
