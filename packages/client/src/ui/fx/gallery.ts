// The example gallery: every keyword on a sample card, with its action on a button.
import * as act from './actions.js';
import { decorate } from './idle.js';
import { FX, FX_IDS, type FxCard, type FxId } from './spec.js';
import './fx.css';
import './looks/all.css';
import './gallery.css';

function el(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function sampleCard(name: string, id: FxId | null, hue: number): HTMLElement {
  const card = el('div', 'card');
  const face = el('div', 'face');
  face.style.setProperty('--hue', String(hue));
  face.append(el('b', 'title', name), el('div', 'art'), el('div', 'line', id ? FX[id].name : 'Creature'), el('b', 'pt', '3/3'));
  card.append(face);
  if (id) {
    const fx: FxCard = { ids: [id], protection: id === 'protection' ? ['red'] : [], land: id === 'landwalk' ? 'island' : null };
    decorate(card, fx, ['R']);
  }
  return card;
}

interface Scene {
  a: HTMLElement;
  b: HTMLElement;
  c: HTMLElement;
  life: HTMLElement;
  stage: HTMLElement;
}

async function demo(id: FxId, s: Scene): Promise<void> {
  const { a, b, c, life } = s;
  switch (id) {
    case 'deathtouch': await act.deathtouch(a, b); return;
    case 'defender': return act.defenderClank(a);
    case 'doubleStrike': return act.doubleStrike(a, b);
    case 'enchant':
      await act.enchantAttach(c, a);
      await act.wait(700);
      return act.enchantSnap(a, c, life);
    case 'firstStrike': return act.firstStrike(a, b);
    case 'flash': return act.flash(a);
    case 'flying': return act.flying(a, life, b);
    case 'haste':
      await act.hasteEnter(a);
      await act.wait(250);
      return act.hasteAttack(a, life);
    case 'hexproof': return act.hexproof(a, b);
    case 'indestructible': return act.indestructible(a);
    case 'lifelink':
      await act.lunge(a, b);
      await act.lifelink(b, life);
      life.textContent = String(Number(life.textContent) + 3);
      return;
    case 'menace': return act.menace(a, [b]);
    case 'reach': return act.reach(a, b);
    case 'trample': await act.trample(a, b, life); life.textContent = String(Number(life.textContent) - 2); return;
    case 'vigilance': return act.vigilance(a, life);
    case 'protection': return act.protection(a, b, 'red');
    case 'banding': return act.banding([a, c], life);
    case 'fear': return act.fear(a, [b]);
    case 'intimidate': return act.intimidate(a, [b], 'R');
    case 'landwalk': return act.landwalk(a, life, 'island');
    case 'shroud': return act.shroud(a, b);
    case 'siphon': await act.lunge(a, b); return act.siphon(a, b, true);
  }
}

/** The effects whose action needs a third card. */
const THIRD: Partial<Record<FxId, string>> = { enchant: 'Aura', banding: 'Bandmate' };
/** What the other card is called, and whether it needs a look of its own. */
const OTHER: Partial<Record<FxId, [string, FxId | null]>> = { reach: ['Flyer', 'flying'], enchant: ['Onlooker', null], banding: ['Onlooker', null] };

function panel(id: FxId): HTMLElement {
  const spec = FX[id];
  const box = el('section', 'panel');
  box.id = id;
  const scene = el('div', 'scene');
  let s: Scene;
  const build = (): void => {
    const life = el('div', 'life', '40');
    const [otherName, otherFx] = OTHER[id] ?? ['Opponent', null];
    const b = sampleCard(otherName, otherFx, 220);
    b.classList.add('other');
    const a = sampleCard(spec.name, id === 'enchant' ? null : id, 18);
    a.classList.add('mine');
    const third = THIRD[id];
    const c = sampleCard(third ?? '', id === 'banding' ? 'banding' : null, id === 'banding' ? 18 : 280);
    c.classList.add('third');
    c.hidden = third === undefined;
    // The enchanted card shows its chains for as long as the aura is on it.
    if (id === 'enchant') decorate(a, { ids: ['enchant'], protection: [], land: null });
    scene.replaceChildren(life, b, c, a);
    s = { a, b, c, life, stage: scene };
  };
  build();
  const play = el('button', 'play', '▶ ' + spec.play) as HTMLButtonElement;
  play.addEventListener('click', async () => {
    play.disabled = true;
    await demo(id, s);
    await act.wait(350);
    build();
    play.disabled = false;
  });
  const words = el('div', 'words');
  words.append(el('h3', '', spec.icon + ' ' + spec.name), el('p', '', 'On the playmat: ' + spec.idle), el('p', '', 'In action: ' + spec.action), play);
  box.append(scene, words);
  return box;
}

const app = document.getElementById('app')!;
const bar = el('header', 'bar');
const still = el('button', '', 'Stop resting motion');
still.addEventListener('click', () => {
  const off = document.body.classList.toggle('pt-motion-off');
  still.textContent = off ? 'Start resting motion' : 'Stop resting motion';
});
const mute = el('button', '', 'Mute');
mute.addEventListener('click', () => {
  act.stage.volume = act.stage.volume > 0 ? 0 : 0.7;
  mute.textContent = act.stage.volume > 0 ? 'Mute' : 'Unmute';
});
bar.append(el('h1', '', 'Keyword animations'), still, mute);
app.append(bar);
for (const group of ['Evergreen', 'Deciduous and retired', 'Homebrew'] as const) {
  app.append(el('h2', '', group));
  const grid = el('div', 'grid');
  grid.append(...FX_IDS.filter((id) => FX[id].group === group).map(panel));
  app.append(grid);
}
