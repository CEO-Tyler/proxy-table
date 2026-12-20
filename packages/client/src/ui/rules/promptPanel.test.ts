// Every kind of question the engine asks, drawn and answered: the exact message each control sends,
// and the one-click default. A kind this client does not know is still shown and answerable.
import type { Answer, Prompt } from '@proxytable/rules';
import { describe, expect, it } from 'vitest';
import { asFake, type FakeElement } from '../../testing/fakeDom.js';
import { fakeRules, obj, prompt, rulesUi, seatView } from '../../testing/rulesKit.js';
import { useFakeDom } from '../../testing/tableKit.js';
import { modeTexts, renderPrompt } from './promptPanel.js';

useFakeDom();

const battlefield = [
  obj('a1', 'Dawn Recruit'),
  obj('a2', 'Dawn Recruit'),
  obj('b1', 'Grave Whisperer', { owner: 1 }),
];
const hand = [obj('h1', 'Plains', { zone: 'hand' }), obj('h2', 'Island', { zone: 'hand' })];
const PLAN = { taps: [{ source: 'a1', ability: 0, produce: ['W' as const] }], fromPool: [0], life: 0, x: null };

/** The panel for one prompt; redraw() draws it again as the table would after a pick. */
function panel(p: Prompt, extra: Parameters<typeof seatView>[0] = {}) {
  const f = fakeRules(seatView({ battlefield, hand, myPrompt: p, ...extra }));
  const redraw = (): void => {
    root = asFake(renderPrompt(ui, () => {})!);
  };
  const ui = rulesUi(f.controller, { rerender: redraw });
  let root = asFake(renderPrompt(ui, () => {})!);
  return {
    ...f,
    get root() {
      return root;
    },
    /** The answer sent last. */
    answer: (): unknown => {
      const m = f.sent.at(-1) as { t: string; action: { t: string; answer?: unknown } } | undefined;
      expect(m?.t).toBe('rules');
      return m?.action.answer;
    },
  };
}

const startsWith = (root: FakeElement, text: string): FakeElement => root.find('button "' + text + '…"', (el) => el.tagName === 'button' && el.textContent.startsWith(text));
const input = (root: FakeElement, n: number): FakeElement => root.elements().filter((el) => el.tagName === 'input')[n]!;
const select = (root: FakeElement, n: number): FakeElement => root.elements().filter((el) => el.tagName === 'select')[n]!;
const type = (el: FakeElement, value: string, event = 'input'): void => {
  el.value = value;
  el.dispatch(event);
};

type Case = [kind: string, body: Prompt['body'], dflt: Answer, act: (p: ReturnType<typeof panel>) => void, sent: Answer | { t: 'cancel' }];

const CASES: Case[] = [
  ['mulligan', { k: 'mulligan', handSize: 7, free: true }, { k: 'mulligan', keep: true }, (p) => p.root.button('Mulligan').click(), { k: 'mulligan', keep: false }],
  [
    'bottom',
    { k: 'bottom', n: 1, from: ['h1', 'h2'] },
    { k: 'bottom', objs: ['h1'] },
    (p) => {
      startsWith(p.root, 'Island').click();
      p.root.button('Confirm').click();
    },
    { k: 'bottom', objs: ['h2'] },
  ],
  [
    'targets',
    { k: 'targets', reqs: [{ what: 'any', min: 1, max: 1, text: 'any target' }], legal: [[{ player: 1 }, { obj: 'b1' }]] },
    { k: 'targets', chosen: [[{ player: 1 }]] },
    (p) => {
      p.root.button('Bob').click();
      p.root.button('Grave Whisperer').click();
      p.root.button('Confirm').click();
    },
    { k: 'targets', chosen: [[{ obj: 'b1' }]] },
  ],
  [
    'modes',
    { k: 'modes', min: 1, max: 2, texts: ['Draw a card.', 'Gain 3 life.'] },
    { k: 'modes', modes: [0] },
    (p) => {
      p.root.button('Gain 3 life.').click();
      p.root.button('Confirm').click();
    },
    { k: 'modes', modes: [0, 1] },
  ],
  [
    'x',
    { k: 'x', max: 5 },
    { k: 'x', x: 0 },
    (p) => {
      type(input(p.root, 0), '3');
      p.root.button('Confirm').click();
    },
    { k: 'x', x: 3 },
  ],
  [
    'divide',
    { k: 'divide', total: 3, among: [{ player: 1 }, { obj: 'b1' }], min: 1 },
    { k: 'divide', amounts: [2, 1] },
    (p) => {
      type(input(p.root, 0), '1');
      type(input(p.root, 1), '2');
      p.root.button('Confirm').click();
    },
    { k: 'divide', amounts: [1, 2] },
  ],
  ['pay', { k: 'pay', cost: { mana: [{ k: 'generic', n: 1 }] as never, parts: [] }, plan: PLAN }, { k: 'pay', plan: PLAN }, (p) => p.root.button('Pay from my pool as it is').click(), { k: 'pay', plan: null }],
  [
    'orderTriggers',
    {
      k: 'orderTriggers',
      items: [
        { id: 't1', source: 'a1', text: 'first' },
        { id: 't2', source: 'a2', text: 'second' },
      ],
    },
    { k: 'orderTriggers', order: ['t1', 't2'] },
    (p) => {
      p.root.byTitle('Later').click();
      p.root.button('Confirm').click();
    },
    { k: 'orderTriggers', order: ['t2', 't1'] },
  ],
  [
    'attackers',
    { k: 'attackers', options: [{ id: 'a1', targets: [{ player: 1 }] }, { id: 'a2', targets: [{ player: 1 }] }], must: [] },
    { k: 'attackers', attacks: [] },
    (p) => {
      type(select(p.root, 1), '0', 'change');
      p.root.button('Attack').click();
    },
    { k: 'attackers', attacks: [{ id: 'a2', target: { player: 1 } }] },
  ],
  [
    'blockers',
    { k: 'blockers', options: [{ id: 'a1', canBlock: ['b1'], maxBlocks: 1 }] },
    { k: 'blockers', blocks: [] },
    (p) => {
      type(select(p.root, 0), 'b1', 'change');
      p.root.button('Block').click();
    },
    { k: 'blockers', blocks: [{ id: 'a1', attackers: ['b1'] }] },
  ],
  [
    'assignDamage',
    { k: 'assignDamage', source: 'a1', total: 3, recipients: [{ obj: 'b1' }, { player: 1 }], lethal: [1, 0], trample: true },
    { k: 'assignDamage', amounts: [1, 2] },
    (p) => {
      type(input(p.root, 0), '3');
      type(input(p.root, 1), '0');
      p.root.button('Confirm').click();
    },
    { k: 'assignDamage', amounts: [3, 0] },
  ],
  ['replacement', { k: 'replacement', options: ['Exile it instead', 'It enters tapped'] }, { k: 'replacement', choice: 0 }, (p) => p.root.button('It enters tapped').click(), { k: 'replacement', choice: 1 }],
  [
    'commanderToCommand',
    { k: 'commanderToCommand', obj: 'a1', from: 'graveyard', to: 'command' },
    { k: 'commanderToCommand', move: true },
    (p) => p.root.button('No, leave it in your graveyard').click(),
    { k: 'commanderToCommand', move: false },
  ],
  ['yesNo', { k: 'yesNo', text: 'You may draw a card.' }, { k: 'yesNo', yes: false }, (p) => p.root.button('Yes').click(), { k: 'yesNo', yes: true }],
  [
    'chooseObjects',
    { k: 'chooseObjects', from: ['h1', 'h2'], min: 0, max: 2, text: 'Discard any number' },
    { k: 'chooseObjects', objs: [] },
    (p) => {
      p.root.button('Plains').click();
      p.root.button('Island').click();
      p.root.button('Confirm').click();
    },
    { k: 'chooseObjects', objs: ['h1', 'h2'] },
  ],
  ['choosePlayer', { k: 'choosePlayer', options: [0, 1], text: 'Choose a player' }, { k: 'choosePlayer', seat: 0 }, (p) => p.root.button('Bob').click(), { k: 'choosePlayer', seat: 1 }],
  ['chooseColor', { k: 'chooseColor', options: ['W', 'G'], text: 'Choose a color' }, { k: 'chooseColor', color: 'W' }, (p) => p.root.button('Green').click(), { k: 'chooseColor', color: 'G' }],
  [
    'chooseNumber',
    { k: 'chooseNumber', min: 1, max: 4, text: 'Choose a number' },
    { k: 'chooseNumber', n: 1 },
    (p) => {
      type(input(p.root, 0), '4');
      p.root.button('Confirm').click();
    },
    { k: 'chooseNumber', n: 4 },
  ],
  [
    'chooseType',
    { k: 'chooseType', options: ['Elf', 'Goblin'], free: true, text: 'Choose a creature type' },
    { k: 'chooseType', type: 'Elf' },
    (p) => {
      p.root.button('Goblin').click();
      p.root.button('Confirm').click();
    },
    { k: 'chooseType', type: 'Goblin' },
  ],
  ['legend', { k: 'legend', objs: ['a1', 'a2'] }, { k: 'legend', keep: 'a1' }, (p) => p.root.elements().filter((el) => el.tagName === 'button')[1]!.click(), { k: 'legend', keep: 'a2' }],
  [
    'confirmReading',
    { k: 'confirmReading', obj: 'a1', explained: 'Draw a card.' },
    { k: 'confirmReading', apply: true },
    (p) => p.root.button('Resolve it by hand').click(),
    { k: 'confirmReading', apply: false },
  ],
  ['resolveByHand', { k: 'resolveByHand', obj: 'a1', text: 'Swap two creatures.' }, { k: 'resolveByHand', done: true }, (p) => p.root.button('Done').click(), { k: 'resolveByHand', done: true }],
];

describe('the words of modes', () => {
  const spell = { id: 's1', kind: 'spell', controller: 0, source: null, text: 'Choose one —\n• Create a 1/1 Spirit token.\n• Draw a card.', targets: [], x: null, modes: [], confidence: 'understood', inProgress: true } as never;
  it('come from the bullet lines of the spell when the game names them only by number', () => {
    expect(modeTexts(['Mode 1', 'Mode 2'], [spell])).toEqual(['Mode 1: Create a 1/1 Spirit token.', 'Mode 2: Draw a card.']);
  });
  it('stay as the game gave them otherwise', () => {
    expect(modeTexts(['Add {R}', 'Add {G}'], [spell])).toEqual(['Add {R}', 'Add {G}']);
    expect(modeTexts(['Mode 1', 'Mode 2', 'Mode 3'], [spell])).toEqual(['Mode 1', 'Mode 2', 'Mode 3']);
  });
});

describe('the question panel', () => {
  it('has a case for every kind of prompt the engine has', () => {
    expect(CASES.map((c) => c[0]).sort()).toEqual(
      [
        'mulligan', 'bottom', 'targets', 'modes', 'x', 'divide', 'pay', 'orderTriggers', 'attackers', 'blockers', 'assignDamage',
        'replacement', 'commanderToCommand', 'yesNo', 'chooseObjects', 'choosePlayer', 'chooseColor', 'chooseNumber', 'chooseType',
        'legend', 'confirmReading', 'resolveByHand',
      ].sort(),
    );
  });

  it.each(CASES)('%s: the player\'s own answer is sent exactly', (kind, body, dflt, act, sent) => {
    const p = panel(prompt(body, dflt));
    expect(p.root.dataset.kind).toBe(kind);
    act(p);
    expect(p.sent.at(-1)).toEqual({ t: 'rules', action: { t: 'answer', prompt: 'p1', answer: sent }, v: 5 });
  });

  it.each(CASES)('%s: the default is one click (the bar\'s OK)', (_kind, body, dflt) => {
    const p = panel(prompt(body, dflt));
    p.controller.primary(null);
    expect(p.sent.at(-1)).toEqual({ t: 'rules', action: { t: 'answer', prompt: 'p1', answer: dflt }, v: 5 });
  });

  it('shows the payment plan and cancels a spell being cast', () => {
    const p = panel(prompt({ k: 'pay', cost: { mana: [{ k: 'generic', n: 1 }] as never, parts: [] }, plan: PLAN }, { k: 'pay', plan: PLAN }), {
      myActions: [{ action: { t: 'cancel' }, obj: null, label: 'Cancel' }],
    });
    expect(p.root.textContent).toContain('Suggested:');
    p.root.button('Pay').click();
    expect(p.answer()).toEqual({ k: 'pay', plan: PLAN });
    p.root.button('Cancel').click();
    expect(p.sent.at(-1)).toEqual({ t: 'rules', action: { t: 'cancel' }, v: 5 });
  });

  it('offers only cancel and paying from the pool when no plan was found, and OK cancels', () => {
    const p = panel(prompt({ k: 'pay', cost: { mana: [{ k: 'generic', n: 9 }] as never, parts: [] }, plan: null }, { k: 'pay', plan: null }), {
      myActions: [{ action: { t: 'cancel' }, obj: null, label: 'Cancel' }],
    });
    expect(() => p.root.button('Pay')).toThrow();
    p.controller.primary(null);
    expect(p.sent.at(-1)).toEqual({ t: 'rules', action: { t: 'cancel' }, v: 5 });
  });

  it('greys out Confirm while the picks break the prompt, and says why', () => {
    const p = panel(prompt({ k: 'chooseObjects', from: ['h1', 'h2'], min: 2, max: 2, text: 'Discard two' }, { k: 'chooseObjects', objs: ['h1', 'h2'] }));
    p.root.button('Plains').click();
    expect(p.root.button('Confirm').disabled).toBe(true);
    expect(p.root.find('problem', (el) => el.className === 'r-problem').textContent).not.toBe('');
  });

  it('asks about the commander from where it went (the engine asks after it moved, CR 704.6d), and words the title for the viewer', () => {
    const p = panel(prompt({ k: 'commanderToCommand', obj: 'a1', from: 'exile', to: 'command' }, { k: 'commanderToCommand', move: true }, { title: 'deciding whether to put their commander into the command zone' }));
    expect(p.root.textContent).toContain('Your commander Dawn Recruit went to exile. Move it to the command zone?');
    expect(p.root.textContent).toContain('Deciding whether to put your commander into the command zone');
    expect(p.root.button('No, leave it in exile')).toBeDefined();
  });

  it('shows the card text and quick fixes when the player resolves by hand', () => {
    const p = panel(prompt({ k: 'resolveByHand', obj: 'a1', text: 'Swap two creatures.' }, { k: 'resolveByHand', done: true }));
    expect(p.root.textContent).toContain('Swap two creatures.');
    p.root.button('Draw a card').click();
    expect(p.sent.at(-1)).toEqual({ t: 'rules', action: { t: 'fix', op: { op: 'draw', seat: 0, n: 1 } }, v: 5 });
    expect(p.root.button('Fix…')).toBeDefined();
  });

  it('shows a kind it does not know by its title and answers with its default', () => {
    const unknown = { id: 'p9', seat: 0, for: null, title: 'voting on a proposal', body: { k: 'vote', options: ['yes', 'no'] }, default: { k: 'vote', choice: 0 }, private: false } as unknown as Prompt;
    const p = panel(unknown);
    expect(p.root.textContent).toContain('voting on a proposal');
    startsWith(p.root, 'OK').click();
    expect(p.sent.at(-1)).toEqual({ t: 'rules', action: { t: 'answer', prompt: 'p9', answer: { k: 'vote', choice: 0 } }, v: 5 });
    p.controller.primary(null);
    expect(p.sent.at(-1)).toEqual({ t: 'rules', action: { t: 'answer', prompt: 'p9', answer: { k: 'vote', choice: 0 } }, v: 5 });
  });
});
