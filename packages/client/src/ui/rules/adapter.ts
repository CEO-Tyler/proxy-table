// The view adapter: a rules room's SeatView (what the engine lets this seat see) turned into the
// manual table's PlayerView, so the same areas, piles, hand, zoom and viewers draw a rules game.
// Pure. The room's own `state` message brings the names, connections, settings and the log; the
// SeatView brings everything about the game. Rules-only details (P/T, damage, the stack, prompts)
// are read straight from the SeatView by the rules features.
import type { CardRef, CardView, Phase, PlayerSummary, PlayerView } from '@proxytable/shared';
import type { ObjectRulesView, ObjectView, SeatView, Step } from '@proxytable/rules';
import type { CardIndex, IndexCard } from '../../data/cardIndex.js';

/** The manual table's phase for each step (CR 500.1): the turn bar and sounds read phases. */
export const STEP_PHASE: Readonly<Record<Step, Phase>> = {
  untap: 'Untap',
  upkeep: 'Upkeep',
  draw: 'Draw',
  main1: 'Main1',
  beginCombat: 'Combat',
  declareAttackers: 'Combat',
  declareBlockers: 'Combat',
  firstStrikeDamage: 'Combat',
  combatDamage: 'Combat',
  endCombat: 'Combat',
  main2: 'Main2',
  end: 'End',
  cleanup: 'End',
};

/** Which printing to show for a card name: the player's own deck knows set and number, others only the name. */
export type RefBook = (name: string, owner: number) => CardRef;

export const nameOnly: RefBook = (name) => ({ name, set: '', num: '' });

/** A RefBook from the viewer's own deck (its printings) for its own cards, by name for everyone else's. */
export function deckRefs(seat: number | null, refs: readonly CardRef[]): RefBook {
  const mine = new Map(refs.map((r) => [r.name.trim().toLowerCase(), r]));
  return (name, owner) => (owner === seat ? mine.get(name.trim().toLowerCase()) : undefined) ?? nameOnly(name, owner);
}

export interface AdaptOptions {
  refs?: RefBook;
  /** Commander tax in mana by commander card key, when known (the view does not carry it). */
  tax?: ReadonlyMap<string, number>;
  /** The seat each commander card key belongs to, remembered across views (CR 903.10a damage). */
  commanderSeats?: ReadonlyMap<string, number>;
}

/** The manual table's card for an engine object. A card the viewer may not know is face down with no ref. */
export function cardOf(obj: ObjectView, opts: AdaptOptions = {}): CardView {
  const refs = opts.refs ?? nameOnly;
  const counters = { ...obj.counters };
  if (obj.zone === 'command' && obj.card !== null) {
    const tax = opts.tax?.get(obj.card) ?? 0;
    if (tax > 0) counters.tax = tax;
  }
  return {
    iid: obj.id,
    ref: obj.def ? refs(obj.def.name, obj.owner) : null,
    owner: obj.owner,
    tapped: obj.tapped,
    faceDown: obj.faceDown || obj.def === null,
    counters,
    token: obj.kind === 'token' || obj.rules?.token === true,
    commander: obj.rules?.commander === true,
  };
}

/** Puts every permanent attached to another right after its host, so it is drawn beside it. */
export function withAttachmentsAfterHosts(objs: readonly ObjectView[]): ObjectView[] {
  const ids = new Set(objs.map((o) => o.id));
  const hostOf = (o: ObjectView): string | null => {
    const to = o.rules?.attachedTo;
    return to && 'obj' in to && ids.has(to.obj) && to.obj !== o.id ? to.obj : null;
  };
  const byHost = new Map<string, ObjectView[]>();
  const roots: ObjectView[] = [];
  for (const o of objs) {
    const host = hostOf(o);
    if (host === null) roots.push(o);
    else byHost.set(host, [...(byHost.get(host) ?? []), o]);
  }
  const out: ObjectView[] = [];
  const seen = new Set<string>();
  const put = (o: ObjectView): void => {
    if (seen.has(o.id)) return;
    seen.add(o.id);
    out.push(o);
    for (const child of byHost.get(o.id) ?? []) put(child);
  };
  for (const o of roots) put(o);
  // Attachment loops (only a fix could make one) still show every object.
  for (const o of objs) put(o);
  return out;
}

/** The seat whose commander each card key is, from the commanders the view shows. */
export function commanderSeatsOf(view: SeatView, known: ReadonlyMap<string, number> = new Map()): Map<string, number> {
  const out = new Map(known);
  const all = [...view.battlefield, ...view.command, ...view.exile, ...view.graveyards.flat(), ...view.hand, ...view.revealed];
  for (const o of all) if (o.card !== null) out.set(o.card, o.owner);
  return out;
}

/** The seat the table is drawn from: the viewer's, or seat 0 for a spectator. */
export function drawnSeat(view: SeatView): number {
  return view.viewer ?? 0;
}

/**
 * The PlayerView the manual table's renderers draw, from the room's state and the engine's view.
 * Battlefield cards are grouped by controller (CR 108.4), the other public zones by owner.
 */
export function adaptView(room: PlayerView, view: SeatView, opts: AdaptOptions = {}): PlayerView {
  const viewer = view.viewer;
  const seat = drawnSeat(view);
  const card = (o: ObjectView): CardView => cardOf(o, opts);
  const cmdrSeats = opts.commanderSeats ?? commanderSeatsOf(view);
  const players: PlayerSummary[] = room.players.map((p) => {
    const rp = view.players[p.seat];
    if (!rp) return { ...p, zones: { battlefield: [], graveyard: [], exile: [], command: [] } };
    const counters: Record<string, number> = {};
    for (const [kind, n] of Object.entries(rp.counters)) if (n !== 0) counters[kind] = n;
    if (rp.poison !== 0) counters.poison = rp.poison;
    for (const [key, n] of Object.entries(rp.commanderDamage)) {
      const from = cmdrSeats.get(key);
      if (from === undefined || n === 0) continue;
      counters['cmdr:' + from] = (counters['cmdr:' + from] ?? 0) + n;
    }
    return {
      ...p,
      life: rp.life,
      counters,
      handCount: rp.handCount,
      libraryCount: rp.libraryCount,
      zones: {
        battlefield: withAttachmentsAfterHosts(view.battlefield.filter((o) => o.controller === p.seat)).map(card),
        graveyard: (view.graveyards[p.seat] ?? []).map(card),
        exile: view.exile.filter((o) => o.owner === p.seat).map(card),
        command: view.command.filter((o) => o.owner === p.seat).map(card),
      },
      mulligans: rp.mulligans,
      owedBottom: 0,
    };
  });
  const looking = view.revealed.filter((o) => o.zone === 'library' && o.owner === viewer);
  const shown = view.revealed.filter((o) => !looking.includes(o));
  return {
    seat,
    started: true,
    turn: { activeSeat: view.turn.active, phase: STEP_PHASE[view.turn.step] ?? 'Main1', number: Math.max(1, view.turn.number) },
    players,
    hand: view.hand.map(card),
    looking: looking.map(card),
    revealed: shown.map((o) => ({ owner: o.owner, card: card(o) })),
    log: room.log,
    settings: room.settings,
  };
}

/** Every object the view shows, by id (hand, public zones, revealed cards). */
export function objectsById(view: SeatView): Map<string, ObjectView> {
  const map = new Map<string, ObjectView>();
  for (const o of [...view.hand, ...view.battlefield, ...view.exile, ...view.command, ...view.graveyards.flat(), ...view.revealed]) map.set(o.id, o);
  return map;
}

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * A card as the engine reads it, for an object the player's own database does not have: a token
 * made from a card's text with no tokens.xml entry, or an opponent's card from sets the player lacks.
 */
export function engineCard(r: ObjectRulesView): IndexCard {
  const main = r.types.includes('creature') ? 'creature' : r.types.includes('land') ? 'land' : (r.types.at(-1) ?? '');
  const typeLine = [...(r.token ? ['Token'] : []), ...r.supertypes.map(capital), ...r.types.map(capital)].join(' ') + (r.subtypes.length > 0 ? ' — ' + r.subtypes.map(capital).join(' ') : '');
  return {
    name: r.name,
    text: r.abilities.map((a) => a.text).join('\n'),
    typeLine,
    mainType: capital(main),
    manaCost: '',
    cmc: 0,
    colors: [...r.colors],
    colorIdentity: [...r.colors],
    ...(r.basePt ? { pt: r.basePt[0] + '/' + r.basePt[1] } : {}),
    ...(r.loyalty !== null ? { loyalty: String(r.loyalty) } : {}),
    layout: 'normal',
    side: 'front',
    isToken: r.token,
    related: [],
    printings: [],
    isCustom: false,
  };
}

/** The card index, with what the engine knows for any card on the table the index does not have. */
export function withEngineCards(index: CardIndex, view: () => SeatView | null): CardIndex {
  const wrapped = Object.create(index) as CardIndex;
  wrapped.findCard = (ref: CardRef): IndexCard | undefined => {
    const found = index.findCard(ref);
    if (found) return found;
    const v = view();
    if (!v) return undefined;
    for (const o of objectsById(v).values()) if (o.rules && o.rules.name === ref.name) return engineCard(o.rules);
    return undefined;
  };
  return wrapped;
}
