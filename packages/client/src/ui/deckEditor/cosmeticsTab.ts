// The card panel's Cosmetics tab: the card wearing its choices, and a border, aura, entrance and
// attack to pick from what the player owns. What a card wears belongs to the card, so it is the same
// in every deck; each copy of an item is on one card at a time.
import { CARD_KINDS, copiesOf, lookOf, usersOf, type LookKind } from '@proxytable/shared';
import type { CardRef } from '@proxytable/shared';
import type { IndexCard } from '../../data/cardIndex.js';
import { dress, playAttack, playEntrance } from '../../cosmetics/worn.js';
import { act, profile } from '../../progress/profile.js';
import { ITEMS } from '../../store/catalog.js';
import { h } from '../dom.js';
import { confirmDialog } from './dialogs.js';
import { cardBox, type EditorCtx } from './kit.js';

const LABEL: Readonly<Record<LookKind, string>> = { border: 'Border', aura: 'Aura', play: 'Entrance', attack: 'Attack' };

export function cosmeticsPanel(ctx: EditorCtx, ref: CardRef, card: IndexCard | undefined): HTMLElement {
  const p = profile();
  const name = ref.name;
  const look = lookOf(p, name);
  const box = cardBox(ctx, ref, card, 'de-info-card');
  dress(box, look);

  const choose = async (kind: LookKind, item: string | null): Promise<void> => {
    const put = await act({ k: 'wear', card: name, kind, item });
    const from = put.on?.[0];
    if (put.ok || from === undefined) return;
    if (await confirmDialog(ctx, 'Move it?', `It’s on ${from}. Move it here?`, 'Move')) await act({ k: 'wear', card: name, kind, item: item!, from });
    // Back to what the card wears.
    else select(kind).value = look?.[kind] ?? '';
  };

  const selects = new Map<LookKind, HTMLSelectElement>();
  const select = (kind: LookKind): HTMLSelectElement => selects.get(kind)!;

  const rows = CARD_KINDS.map((kind) => {
    const owned = ITEMS.filter((i) => i.category === kind && copiesOf(p, i.id) > 0);
    const el = h(
      'select',
      { 'aria-label': LABEL[kind] },
      h('option', { value: '' }, owned.length ? 'None' : 'None owned yet'),
      ...owned.map((i) => {
        const others = usersOf(p, i.id).filter((c) => c !== name);
        const free = copiesOf(p, i.id) - others.length;
        return h('option', { value: i.id }, free > 0 ? `${i.name} (${free} free)` : `${i.name} (on ${others[0]})`);
      }),
    );
    selects.set(kind, el);
    el.value = look?.[kind] ?? '';
    el.addEventListener('change', () => void choose(kind, el.value || null));
    const play =
      kind === 'play' || kind === 'attack'
        ? h('button.btn.mini', {
            type: 'button',
            disabled: !look?.[kind],
            title: 'Play it',
            onclick: () => (kind === 'play' ? playEntrance(box, look?.play) : playAttack(box, el, look?.attack)),
          }, '▶')
        : null;
    return h('label.de-cosmetic', null, h('span', null, LABEL[kind]), el, play);
  });

  return h(
    'div.de-cosmetics',
    null,
    h('div.de-cosmetic-card', null, box),
    ...rows,
    h('p.de-dim', null, `Every deck with ${name} shows these, until you take them off.`),
  );
}
