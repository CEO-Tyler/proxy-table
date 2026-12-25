// The testing screen: hand out XP, fake games, and look at every part of the progression.
// Only the standalone page loads this; the app has no button to it.
import { TEMPLATES, costOf, dividers, dividerStep, finishGame, grantXp, hasStoreKey, noStats, lookOf, setDeck, textOf, type DeckProfile, type LevelUp, type MatchStats } from '@proxytable/shared';
import { openStore } from '../store/store.js';
import { coins, onWallet } from '../store/wallet.js';
import { deckTester } from './deckTester.js';
import { changeLocal, onProfile, profile as progress, resetLocal } from './profile.js';
import { button, celebrate, celebrateAll, challengeBoard, make, rewards, xpBar } from './ui.js';
import { showScoreboard } from './scoreboard.js';
import { dress } from '../cosmetics/worn.js';
import { BACKS } from '../store/content/backs.js';

const xp = (amount: number): LevelUp[] => changeLocal((p) => grantXp(p, amount));
const finish = (stats: MatchStats, result: { won: boolean; draw?: boolean; players?: number; place?: number }) => changeLocal((p) => finishGame(p, stats, result));
const deckTo = (deck: DeckProfile): void => changeLocal((p) => setDeck(p, deck));

const SAMPLE_DECKS: readonly DeckProfile[] = [
  { name: 'Red-Green Stompers', cards: ['Llanowar Elves', 'Lightning Bolt', 'Questing Beast', 'Cultivate', 'Sol Ring', 'Wildwood Tracker'], colors: ['R', 'G', 'C'], types: { creature: 30, instant: 8, sorcery: 8, artifact: 6, enchantment: 3, planeswalker: 1 } },
  { name: 'Blue-Black Control', cards: ['Counterspell', 'Doom Blade', 'Mulldrifter', 'Damnation', 'Arcane Signet', 'Baleful Strix'], colors: ['U', 'B', 'C'], types: { creature: 16, instant: 18, sorcery: 9, artifact: 8, enchantment: 4, planeswalker: 3 } },
  { name: 'Mono-White Soldiers', cards: ['Raise the Alarm', 'Swords to Plowshares', 'Field Marshal', 'Glorious Anthem'], colors: ['W'], types: { creature: 34, instant: 8, sorcery: 4, artifact: 3, enchantment: 6 } },
];

/** A game somewhere between a quick loss and a long brawl, scaled by `strength` (0..1). */
function fakeGame(strength: number, deck: DeckProfile | null): MatchStats {
  const s = noStats();
  const roll = (top: number): number => Math.round(Math.random() * 0.4 * top + 0.6 * strength * top);
  Object.assign(s, { draws: roll(16), hits: roll(12), damage: roll(45), exiled: roll(4), graveyard: roll(14), recurred: roll(3), lands: roll(8), turns: 4 + roll(9) });
  for (const type of ['creature', 'instant', 'sorcery', 'artifact', 'enchantment', 'planeswalker'] as const) s[type] = roll(type === 'creature' ? 8 : type === 'planeswalker' ? 1 : 3);
  s.spells = s.creature + s.instant + s.sorcery + s.artifact + s.enchantment + s.planeswalker;
  Object.assign(s, { damageTaken: roll(30), soaked: roll(16), combatDamage: Math.round(s.damage * 0.7), biggestHit: Math.min(s.damage, roll(14)), lifeGained: roll(12), lifeLost: roll(34), foesDestroyed: roll(6), foesExiled: roll(2), creaturesLost: roll(5), attacks: roll(11), blocks: roll(5), activations: roll(6), tokens: roll(4), counters: roll(9), ownTurns: Math.ceil(s.turns / 2), longestTurn: 40 + roll(300) });
  for (const color of deck?.colors ?? ['C' as const]) s.mana[color] = roll(18);
  for (const card of deck?.cards ?? []) if (Math.random() < 0.5) s.played[card] = 1 + Math.round(Math.random() * 2);
  return s;
}

/** The MVP's card with its picture, which only the dev server can give (scripts/card-data.mjs). */
function sampleCard(name: string): HTMLElement {
  const card = make('div', 'card');
  const picture = make('img', 'sb-picture');
  picture.alt = name;
  picture.onerror = () => card.replaceChildren(make('div', 'sb-plain', name));
  picture.src = `xp-picture?name=${encodeURIComponent(name)}`;
  card.append(picture);
  dress(card, lookOf(progress(), name));
  return card;
}

export function openSandbox(root: HTMLElement): void {
  const page = make('div', 'pg-page');
  const status = make('p', 'pg-dim');
  const menu = make('section', 'pg-card');
  const controls = make('section', 'pg-card');

  const amount = make('input');
  amount.type = 'number';
  amount.value = '250';
  amount.min = '1';
  const strength = make('input');
  strength.type = 'range';
  strength.min = '0';
  strength.max = '100';
  strength.value = '50';

  const players = make('select', 'st-select');
  players.append(...[2, 3, 4, 5, 6].map((n) => new Option(`${n} players`, String(n))));
  const place = make('select', 'st-select');
  const places = (): void => {
    place.replaceChildren(...Array.from({ length: Number(players.value) - 1 }, (_, i) => new Option(`Losses finish ${['2nd', '3rd', '4th', '5th', '6th'][i]}`, String(i + 2))));
  };
  places();
  players.addEventListener('change', places);
  const table = (): { players: number; place: number } => ({ players: Number(players.value), place: Number(place.value) });

  const party = (levels: LevelUp[]): void => celebrateAll(levels);
  const game = (won: boolean, draw = false): void => {
    const deck = progress().deck;
    const stats = fakeGame(Number(strength.value) / 100, deck);
    const { players: seats, place: at } = table();
    const spells = deck?.cards.filter((c) => !/^(Snow-Covered )?(Plains|Island|Swamp|Mountain|Forest|Wastes)$/.test(c)) ?? [];
    const name = spells[Math.floor(Math.random() * spells.length)] ?? 'Questing Beast';
    showScoreboard(finish(stats, { won, draw, players: seats, place: at }), undefined, {
      stats,
      card: sampleCard,
      // Yours as you have it on; made-up friends get one each from the store's list.
      backs: Array.from({ length: seats }, (_, i) => (i ? BACKS[(i * 7) % BACKS.length] : BACKS.find((b) => b.id === progress().equipped.back?.[0]))),
      seconds: 900 + Math.round(Math.random() * 2400),
      mvp: { name, token: false, headline: 'Dealt 18 total damage & survived 7 turns', feats: ['Dealt 18 total damage', 'Survived 7 turns', 'Resurrected 3 times', 'Cast 4 times'], title: 'Your biggest damage dealer' },
      table: Array.from({ length: seats }, (_, i) => ({ name: i ? `Friend ${i}` : 'You', deck: deck?.name ?? '', life: i === 0 && won ? 23 : 0, won: !draw && (i === 0) === won && i < 2, you: i === 0 })),
    });
  };
  const row = (...parts: (Node | string)[]): HTMLElement => {
    const el = make('div', 'pg-controls');
    el.append(...parts);
    return el;
  };
  const decks = make('select', 'st-select');
  decks.append(new Option('No deck', ''), ...SAMPLE_DECKS.map((d, i) => new Option(d.name, String(i))));
  // A deck of the tester's own stays listed by its name.
  const showDeck = (): void => {
    const deck = progress().deck;
    const sample = SAMPLE_DECKS.findIndex((d) => d.name === deck?.name);
    decks.querySelector('[value="own"]')?.remove();
    if (deck && sample < 0) decks.append(new Option(deck.name, 'own'));
    decks.value = !deck ? '' : sample < 0 ? 'own' : String(sample);
  };
  showDeck();
  onProfile(showDeck);
  decks.addEventListener('change', () => {
    const sample = SAMPLE_DECKS[Number(decks.value || -1)];
    if (sample) deckTo(sample);
  });

  const preview = make('div');
  const dividerDemo = make('div');
  function showDividers(level: number): void {
    const needed = costOf(level + 1);
    const track = make('div', 'pg-track');
    const marks = make('div', 'pg-marks');
    marks.append(...dividers(needed).map((at) => Object.assign(make('i'), { style: `left:${at * 100}%` })));
    track.append(marks, make('div', 'pg-counter', `Level ${level} → ${level + 1}: ${needed.toLocaleString('en-US')} XP, a mark every ${dividerStep(needed).toLocaleString('en-US')}`));
    dividerDemo.append(track);
  }
  for (const level of [1, 3, 6, 15, 30, 80]) showDividers(level);

  controls.append(
    make('h2', '', 'Testing tools'),
    row('XP', amount, button('st-btn primary', 'Grant XP', () => party(xp(Number(amount.value)))), button('st-btn', 'Jump one level', () => party(xp(costOf(progress().level + 1) - progress().xp))), button('st-btn', 'Jump ten levels', () => {
      const ups: LevelUp[] = [];
      for (let i = 0; i < 10; i++) ups.push(...xp(costOf(progress().level + 1) - progress().xp));
      party(ups);
    })),
    row('How well the game went', strength, button('st-btn primary', 'Win a game', () => game(true)), button('st-btn', 'Lose a game', () => game(false)), button('st-btn', 'Draw', () => game(false, true)), button('st-btn', 'Win 5 in a row', () => {
      for (let i = 0; i < 4; i++) finish(fakeGame(Number(strength.value) / 100, progress().deck), { won: true, ...table() });
      game(true);
    })),
    row('Table', players, place),
    row('Deck for challenges', decks, button('st-btn', 'Test confetti and horns', () => celebrate(progress().level || 1)), button('st-btn', 'Reset progress', () => resetLocal())),
    status,
    make('h2', '', 'XP bar dividers'),
    dividerDemo,
    make('h2', '', 'Challenge catalogue'),
    row(
      button('st-btn', 'Show 20 random templates', () => {
        const list = make('ul');
        for (let i = 0; i < 20; i++) {
          const t = TEMPLATES[Math.floor(Math.random() * TEMPLATES.length)]!;
          list.append(make('li', '', `${textOf({ key: '', template: t.id, card: progress().deck?.cards[0] ?? '<a card in your deck>', progress: 0 })} · +${t.xp.toLocaleString('en-US')} XP`));
        }
        preview.replaceChildren(list);
      }),
      `${TEMPLATES.length.toLocaleString('en-US')} templates`,
    ),
    preview,
  );

  function drawMenu(): void {
    const locked = !hasStoreKey(progress());
    const store = button('st-btn primary', locked ? '🔒 Store (reach level 1)' : '🔑 Store', () => {
      page.hidden = true;
      const layer = make('div', 'store-layer');
      document.body.append(layer);
      openStore(layer, {
        onClose: () => {
          layer.remove();
          page.hidden = false;
        },
      });
    });
    store.disabled = locked;
    menu.replaceChildren(make('h2', '', 'Main menu preview'), row(store, `${coins().toLocaleString('en-US')} Pizza Rolls`));
    const p = progress();
    status.textContent = `Games ${p.games} · streak ${p.streak} · drafts waiting ${p.drafts.length} · chests waiting ${p.chests.length}`;
  }
  drawMenu();
  onProfile(drawMenu);
  onWallet(drawMenu);

  page.append(make('h1', '', 'XP testing screen'), xpBar(), menu, controls, deckTester(), rewards(), challengeBoard());
  root.append(page);
}
