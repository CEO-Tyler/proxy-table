// Invented cards for demo mode, with a stand-in card index. No files, no network.
import type { Card } from '@proxytable/shared';
import type { CardIndex, IndexCard } from '../data/cardIndex.js';

/** Dealt in the demo but deliberately not in the index: shows the "missing in your database" face. */
export const MISSING_CARD = 'Lost Relic of Aoten';

type Extra = Partial<Card>;

function card(name: string, typeLine: string, manaCost = '', text = '', extra: Extra = {}): IndexCard {
  const types = typeLine.split('—')[0] ?? '';
  const mainType = /\bCreature\b/.test(types) ? 'Creature' : /\bLand\b/.test(types) ? 'Land' : (types.trim().split(' ').pop() ?? '');
  return {
    name,
    typeLine,
    mainType,
    manaCost,
    text,
    cmc: 0,
    colors: [],
    colorIdentity: [],
    layout: 'normal',
    side: 'front',
    isToken: false,
    related: [],
    printings: [{ set: 'DMO', num: '' }],
    isCustom: false,
    ...extra,
  };
}

const DEMO_CARDS: IndexCard[] = [
  card('Plains', 'Basic Land — Plains'),
  card('Island', 'Basic Land — Island'),
  card('Swamp', 'Basic Land — Swamp'),
  card('Mountain', 'Basic Land — Mountain'),
  card('Forest', 'Basic Land — Forest'),
  card('Confluence Spire', 'Land', '', '{T}: Add one mana of any type that a land you control could produce.'),
  card('Amber Idol', 'Artifact', '2', '{T}: Add {C}{C}.'),

  card('Captain Ilsa Vane', 'Legendary Creature — Human Soldier', '2WU', 'Flying, vigilance\nOther Soldiers you control get +1/+1.', { pt: '3/4' }),
  card('Old Rootmother', 'Legendary Creature — Treefolk', '3GG', 'Reach\nLands you control have hexproof.', { pt: '4/6' }),
  card('Dawn Recruit', 'Creature — Human Soldier', '1W', 'Vigilance', { pt: '2/2' }),
  card('Tidecaller Adept', 'Creature — Merfolk Wizard', '2U', 'Flying\nWhen Tidecaller Adept enters, scry 2.', { pt: '2/3' }),
  card('Beacon Keeper', 'Creature — Human Cleric', '3W', 'When Beacon Keeper enters, create a 1/1 white Spirit creature token with flying.', {
    pt: '2/4',
    related: [{ name: 'Spirit' }],
  }),
  card('Copper Warden', 'Artifact Creature — Golem', '{W/U}{W/U}', 'Ward {2}', { pt: '2/2' }),
  card('Stormcrown Titan', 'Creature — Giant', '5GG', 'Trample\nStormcrown Titan costs {1} less to cast for each tapped creature.', { pt: '8/8' }),
  card('Grave Whisperer', 'Creature — Zombie', 'BB', 'Menace', { pt: '2/1' }),
  card('Hollow Moon Stalker', 'Creature — Werewolf', '2R', 'Whenever you cast no spells during your turn, transform Hollow Moon Stalker.', {
    pt: '3/2',
    layout: 'transform',
    related: [{ name: 'Hollow Moon Beast', attach: 'transform' }],
  }),
  card('Hollow Moon Beast', 'Creature — Werewolf', '', 'Trample\nHollow Moon Beast attacks each combat if able.', {
    pt: '5/4',
    layout: 'transform',
    side: 'back',
  }),

  card('Ember Volley', 'Sorcery', 'XR', 'Ember Volley deals X damage divided as you choose among up to two targets.'),
  card('Gloom Tithe', 'Instant', '1{B/P}', '({B/P} can be paid with either {B} or 2 life.)\nTarget player discards a card.'),
  card('Twin Paths // Broken Vow', 'Sorcery // Sorcery', '{1}{W} // {3}{B}', 'Search your library for a basic land.\n//\nDestroy target creature.'),

  card('Spirit', 'Token Creature — Spirit', '', 'Flying', { pt: '1/1', isToken: true }),
  card('Goblin', 'Token Creature — Goblin', '', 'Haste', { pt: '1/1', isToken: true }),
];

/** The parts of a `CardIndex` the table uses, over the invented cards. */
export function demoIndex(): CardIndex {
  const byName = new Map(DEMO_CARDS.map((c) => [c.name, c]));
  return {
    byName,
    bySetNum: new Map(),
    customSets: new Set(),
    warnings: [],
    findCard: (ref) => byName.get(ref.name),
    listDecks: async () => [],
    loadDeck: async () => {
      throw new Error('The demo has no deck files.');
    },
    images: { customArt: async () => null, remote: async () => null, refresh: () => undefined, dispose: () => undefined },
    dispose: () => undefined,
  };
}
