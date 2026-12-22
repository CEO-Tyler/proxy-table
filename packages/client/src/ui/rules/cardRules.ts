// Cards in a rules game: what the engine says about each one (P/T, damage, combat, attachments,
// summoning sickness) as badges, the glow for what can be played or picked, a click that does the
// card's action, and the right-click menu with its actions and fixes (for any card, anyone's).
import type { CardView, Zone } from '@proxytable/shared';
import type { ActionHint, ObjectView } from '@proxytable/rules';
import { h } from '../dom.js';
import { counterRow, openMenu, type MenuEntry } from '../menus.js';
import type { Ui } from '../uiTypes.js';
import type { RulesController } from './controller.js';
import { openFixPanel } from './fixPanel.js';
import { objName, seatName, targetName } from './words.js';

/** A menu label for one legal action. */
export function hintLabel(hint: ActionHint): string {
  const a = hint.action;
  switch (a.t) {
    case 'playLand':
      return a.face === 'back' ? 'Play (back face)' : 'Play this land';
    case 'cast':
      return a.face === 'back' ? 'Cast (back face)' : 'Cast';
    case 'activate':
      return 'Activate: ' + hint.label;
    case 'manaAbility':
      return 'Mana: ' + hint.label;
    default:
      return hint.label;
  }
}

const isCreature = (o: ObjectView): boolean => o.rules?.types.includes('creature') === true;

/** The P/T printed on the card, from the viewer's card database ("2/3"), or null. */
function printedPt(rules: RulesController, obj: ObjectView): string | null {
  const name = obj.def?.name;
  const data = name ? rules.cardData(name) : undefined;
  if (data) return data.pt?.replace(/\s+/g, '') || null;
  // A card the database lacks (a token made from text) is drawn with the engine's base P/T.
  const base = obj.rules?.basePt;
  return base ? base[0] + '/' + base[1] : null;
}

/**
 * Whether the game's P/T badge says anything the card does not: it is shown only when the numbers
 * differ from what is printed (counters, pumps, anthems, a creature that is not printed as one).
 */
export function ptShown(rules: RulesController, obj: ObjectView): boolean {
  const pt = obj.rules?.pt;
  if (!pt) return false;
  return printedPt(rules, obj) !== pt[0] + '/' + pt[1];
}

/** The engine's facts about a card as small labels. */
export function rulesBadges(rules: RulesController, card: CardView, zone: Zone): HTMLElement[] {
  const obj = rules.object(card.iid);
  const r = obj?.rules;
  if (!obj || !r) return [];
  const names = rules.names;
  const out: HTMLElement[] = [];
  if (zone === 'battlefield') {
    if (r.pt && isCreature(obj) && !obj.faceDown && ptShown(rules, obj)) {
      const changed = r.basePt !== null && (r.basePt[0] !== r.pt[0] || r.basePt[1] !== r.pt[1]);
      out.push(h('span.badge.r-pt', { class: changed ? 'changed' : '', title: 'Power/toughness as the game counts it (the card says ' + (printedPt(rules, obj) ?? 'none') + ')' }, r.pt[0] + '/' + r.pt[1]));
    }
    if (r.loyalty !== null && r.types.includes('planeswalker')) out.push(h('span.badge.r-loyalty', { title: 'Loyalty' }, '◆' + (obj.counters.loyalty ?? r.loyalty)));
    if (r.damage > 0) out.push(h('span.badge.r-damage', { title: 'Damage marked this turn' }, r.damage + ' dmg'));
    if (r.sick) out.push(h('span.badge.r-sick', { title: 'Summoning sick: it cannot attack or use {T} this turn' }, 'sick'));
    if (r.attacking) out.push(h('span.badge.r-attack', { title: 'Attacking' }, '⚔ ' + targetName(names, r.attacking)));
    if (r.blocking.length > 0) out.push(h('span.badge.r-block', { title: 'Blocking' }, '🛡 ' + r.blocking.map((id) => objName(names, id)).join(', ')));
    if (r.attachedTo) out.push(h('span.badge.r-attached', { title: 'Attached' }, 'on ' + targetName(names, r.attachedTo)));
    if (r.partial) out.push(h('span.badge.r-check', { title: 'Two effects may depend on each other: check this card' }, 'check'));
  }
  return out;
}

/** The classes a card gets in a rules game. */
export function rulesClasses(rules: RulesController, card: CardView): Record<string, boolean> {
  const obj = rules.object(card.iid);
  const draft = rules.draft;
  const cand = draft?.candidates();
  const sel = draft?.selected();
  return {
    'r-playable': rules.hintsFor(card.iid).length > 0,
    'r-candidate': cand?.objs.has(card.iid) === true,
    'r-selected': sel?.objs.has(card.iid) === true,
    'r-flash': rules.flashing(card.iid),
    'r-attacking': obj?.rules?.attacking != null,
    'r-blocking': (obj?.rules?.blocking.length ?? 0) > 0,
    'r-attached': obj?.rules?.attachedTo != null,
    'r-sick': obj?.rules?.sick === true,
  };
}

/** An engine keyword id in words: "firstStrike" is "first strike". */
export function keywordWords(id: string): string {
  return id.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
}

/** A tooltip with what the engine reads on the card. */
export function rulesTitle(rules: RulesController, card: CardView): string | null {
  const obj = rules.object(card.iid);
  if (!obj?.rules) return null;
  const r = obj.rules;
  const lines = [r.name];
  if ((r.keywords ?? []).length > 0) lines.push(r.keywords.map(keywordWords).join(', '));
  for (const a of r.abilities ?? []) {
    const line = (a.conf === 'understood' ? '' : a.conf === 'partial' ? '[partly read] ' : '[by hand] ') + a.text;
    // A line with several keywords is one ability each, all with the same words: show it once.
    if (lines.at(-1) !== line) lines.push(line);
  }
  const hints = rules.hintsFor(card.iid);
  if (hints.length > 0) lines.push('Click: ' + hints.map(hintLabel).join(' / '));
  return lines.join('\n');
}

/**
 * A click on a card in a rules game: picks it for the question being answered, or does its one
 * action, or offers its actions. True when the click did something.
 */
export function rulesClick(ui: Ui, card: CardView, e: { clientX: number; clientY: number }, el: Element): boolean {
  const rules = ui.rules;
  if (!rules) return false;
  if (rules.pickObject(card.iid)) {
    ui.rerender();
    return true;
  }
  const hints = rules.hintsFor(card.iid);
  if (hints.length === 1) return rules.act(hints[0]!.action, { el });
  if (hints.length > 1) {
    openMenu(e.clientX, e.clientY, [
      { header: objName(rules.names, card.iid) },
      ...hints.map((hint) => ({ label: hintLabel(hint), action: () => void rules.act(hint.action, { el }) })),
    ]);
    return true;
  }
  return false;
}

/** The right-click menu of any card in a rules game: its actions, then the fixes. */
export function rulesCardMenu(ui: Ui, card: CardView, zone: Zone): MenuEntry[] {
  const rules = ui.rules!;
  const names = rules.names;
  const id = card.iid;
  const obj = rules.object(id);
  const fix = rules.fix.bind(rules);
  const entries: MenuEntry[] = [{ header: objName(names, id) + (obj ? ' · ' + seatName(names, obj.controller) : '') }];
  for (const hint of rules.hintsFor(id)) entries.push({ label: hintLabel(hint), action: () => void rules.act(hint.action) });
  if (rules.spectator) return [...entries, { header: 'Spectators can only watch.' }];
  entries.push({ separator: true }, { header: 'Fix (everyone sees it in the log)' });
  if (zone === 'battlefield') entries.push({ label: card.tapped ? 'Untap' : 'Tap', action: () => void fix({ op: 'tap', obj: id, tapped: !card.tapped }) });
  const move = (to: 'hand' | 'battlefield' | 'graveyard' | 'exile' | 'command' | 'library', pos: 'top' | 'bottom' = 'top') =>
    void fix({ op: 'move', obj: id, to, pos, controller: null, tapped: false });
  const zones: [Zone, string][] = [
    ['hand', 'Move to hand'],
    ['battlefield', 'Move to the battlefield'],
    ['graveyard', 'Move to the graveyard'],
    ['exile', 'Move to exile'],
    ['command', 'Move to the command zone'],
  ];
  for (const [to, label] of zones) if (to !== zone) entries.push({ label, action: () => move(to) });
  entries.push({ label: 'Put on top of the library', action: () => move('library', 'top') });
  entries.push({ label: 'Put on the bottom of the library', action: () => move('library', 'bottom') });
  if (zone === 'battlefield') {
    entries.push({ separator: true }, { header: 'Counters' });
    const kinds = new Set(['+1/+1', ...Object.keys(card.counters).filter((k) => k !== 'tax')]);
    for (const kind of kinds) entries.push({ element: counterRow(kind, card.counters[kind] ?? 0, (delta) => void fix({ op: 'counters', on: { obj: id }, kind, delta })) });
    entries.push({ separator: true });
    entries.push({ label: 'Damage…', action: () => void openFixPanel(rules, { kind: 'damage', values: { obj: id, set: obj?.rules?.damage ?? 0 } }) });
    entries.push({ label: 'Power/toughness…', action: () => void openFixPanel(rules, { kind: 'pt', values: { obj: id } }) });
    entries.push({ label: 'Give or take a keyword…', action: () => void openFixPanel(rules, { kind: 'keyword', values: { obj: id } }) });
    entries.push({ label: 'Change control…', action: () => void openFixPanel(rules, { kind: 'control', values: { obj: id, to: rules.seat ?? 0 } }) });
    entries.push({ label: 'Attach to…', action: () => void openFixPanel(rules, { kind: 'attach', values: { obj: id } }) });
    entries.push({ label: 'Turn over (transform)', action: () => void fix({ op: 'transform', obj: id }) });
    if (obj?.rules?.attacking || (obj?.rules?.blocking.length ?? 0) > 0) entries.push({ label: 'Remove from combat', action: () => void fix({ op: 'removeFromCombat', obj: id }) });
    else if (obj && isCreature(obj)) entries.push({ label: 'Make it attack…', action: () => void openFixPanel(rules, { kind: 'addAttacker', values: { obj: id } }) });
  }
  if (zone === 'hand' || zone === 'library') entries.push({ label: 'Reveal to everyone', action: () => void fix({ op: 'reveal', objs: [id], to: 'all' }) });
  entries.push({ separator: true }, { label: 'More fixes…', action: () => void openFixPanel(rules, { kind: 'move', values: { obj: id } }) });
  return entries;
}

/** The right-click menu of a player in a rules game. */
export function playerMenu(ui: Ui, seat: number): MenuEntry[] {
  const rules = ui.rules!;
  const view = rules.view;
  const names = rules.names;
  const p = view?.players[seat];
  const entries: MenuEntry[] = [{ header: seatName(names, seat) }];
  if (!view || !p || rules.spectator) return [...entries, { header: 'Spectators can only watch.' }];
  const fix = rules.fix.bind(rules);
  const life = (d: number) => () => void fix({ op: 'life', seat, set: p.life + d });
  entries.push(
    { label: 'Life −1', action: life(-1), keepOpen: false },
    { label: 'Life +1', action: life(1) },
    { label: 'Set life…', action: () => void openFixPanel(rules, { kind: 'life', values: { seat, set: p.life } }) },
    { element: counterRow('poison', p.poison, (delta) => void fix({ op: 'counters', on: { player: seat }, kind: 'poison', delta })) },
    { label: 'Add mana…', action: () => void openFixPanel(rules, { kind: 'addMana', values: { seat } }) },
    { label: 'Commander damage…', action: () => void openFixPanel(rules, { kind: 'commanderDamage', values: { seat } }) },
    { separator: true },
    { label: 'Draw a card', action: () => void fix({ op: 'draw', seat, n: 1 }) },
    { label: 'Mill a card', action: () => void fix({ op: 'mill', seat, n: 1 }) },
    { label: 'Shuffle the library', action: () => void fix({ op: 'shuffle', seat }) },
    { label: 'Look at the top cards…', action: () => void openFixPanel(rules, { kind: 'look', values: { seat, n: 1 } }) },
    { separator: true },
    { label: 'Give them priority', action: () => void fix({ op: 'setPriority', seat }) },
    { label: 'Make it their turn…', action: () => void openFixPanel(rules, { kind: 'setStep', values: { active: seat, step: 'main1' } }) },
  );
  const away = ui.view.players.find((x) => x.seat === seat)?.connected === false;
  if (away && view.waiting.some((w) => w.seat === seat)) entries.push({ label: 'Answer for them (they are away)', action: () => void rules.actFor(seat) });
  entries.push({ separator: true }, { label: 'More fixes…', action: () => void openFixPanel(rules, { kind: 'life', values: { seat, set: p.life } }) });
  return entries;
}
