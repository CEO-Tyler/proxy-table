// Ten things per theme. Each has a proper drawing (in a -50..50 box) and a doodle of the same thing
// for the two tiers drawn by children.
//
// Doodle strokes, split by ';': `o x y r` a circle, `l x y x y ...` a line, `p x y ...` a closed
// shape. A capital letter fills it with the main colour.
import { basketball, bisonHead, cannon, cheeseWheel, crystalSword, dragonHead, dwemerGear, eagle, ebonyBlade, firework, flag, foamFinger, hoop, hornedHelm, iceShard, libertyBell, libertyTorch, meteor, nordAxe, phoenix, shotClock, skullWraith, sneaker, soulGem, stetson, sweetroll, trophy, wolfHead } from '../cosmetics/art/things.js';
import { blob, disc, linear, lines, oval, poly, radial, star, TAU, type C } from '../cosmetics/art/kit.js';
import type { SetTheme } from './spec.js';

export interface Motif {
  name: string;
  draw(c: C): void;
  doodle: string;
}
const motif = (name: string, draw: (c: C) => void, doodle: string): Motif => ({ name, draw, doodle });

function jersey(c: C): void {
  poly(c, [-24, -42, -10, -44, 0, -32, 10, -44, 24, -42, 38, -20, 26, -12, 28, 44, -28, 44, -26, -12, -38, -20], linear(c, -30, 0, 30, 0, [[0, '#c98d0c'], [0.5, '#fdb927'], [1, '#c98d0c']]), '#241208', 3);
  c.fillStyle = '#552583';
  c.font = '900 40px Impact, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('23', 0, 10);
}
function whistle(c: C): void {
  oval(c, -6, 8, 26, 24, linear(c, -30, -10, 20, 30, [[0, '#f4f8ff'], [0.5, '#9aa6b8'], [1, '#3a4250']]), '#141820', 3);
  poly(c, [4, -14, 46, -14, 46, 2, 18, 4], '#aab4c4', '#141820', 3);
  disc(c, -8, 10, 8, '#141820');
  lines(c, '#c8102e', 5, [-24, -10, -44, -34, -20, -46]);
}
function pie(c: C): void {
  oval(c, 0, 14, 46, 22, '#8a5a2a', '#2a1404', 3);
  oval(c, 0, 4, 44, 22, radial(c, 0, -4, 46, [[0, '#ffd890'], [1, '#c8842c']]), '#4a2a08', 3);
  for (let x = -28; x <= 28; x += 14) lines(c, '#8a5418', 3, [x - 8, -10, x + 8, 18], [x + 8, -10, x - 8, 18]);
}
function orb(c: C): void {
  disc(c, 0, 0, 42, radial(c, 0, 0, 46, [[0, '#ffffff'], [0.35, '#7ad0ff'], [0.75, '#5a3ae0'], [1, '#14063a']], -12, -14), '#cfe8ff', 2);
  lines(c, 'rgba(255,255,255,0.7)', 3, [-28, 6, -10, -6, 4, 12, 24, -4]);
  oval(c, -16, -18, 11, 7, 'rgba(255,255,255,0.6)', undefined, 0, -0.6);
}
function spellbook(c: C): void {
  poly(c, [-34, -40, 30, -44, 36, 38, -28, 44], linear(c, -30, -40, 30, 40, [[0, '#7a2a8a'], [1, '#2a0a38']]), '#f0c860', 3);
  poly(c, [30, -44, 40, -36, 44, 40, 36, 38], '#f4ecd8', '#5a4a2a', 2);
  star(c, 0, -2, 18, '#ffd35a', '#6a4a00', 5);
  lines(c, '#f0c860', 2.5, [-26, -30, 24, -33], [-22, 30, 28, 27]);
}
function potion(c: C): void {
  blob(c, [-10, -20], [-44, 0, -36, 30, -28, 48, 0, 48, 28, 48, 36, 30, 44, 0, 10, -20, 0, -22, -10, -20], linear(c, -30, -10, 30, 40, [[0, '#ff9ae0'], [1, '#8a1a7a']]), '#f8e0ff', 3);
  poly(c, [-9, -38, 9, -38, 9, -20, -9, -20], 'rgba(220,240,255,0.6)', '#f8e0ff', 3);
  poly(c, [-12, -46, 12, -46, 12, -38, -12, -38], '#8a5a2a', '#2a1404', 2);
  for (const [x, y, r] of [[-10, 20, 5], [12, 8, 4], [4, 32, 6]] as const) disc(c, x, y, r, 'rgba(255,255,255,0.6)');
}
function wizardCap(c: C): void {
  blob(c, [-30, 22], [-14, -4, 2, -46, 36, -42, 12, -30, 22, -4, 30, 22, 0, 16, -30, 22], linear(c, -30, -40, 30, 20, [[0, '#4a6ae8'], [1, '#141a5a']]), '#08102a', 3);
  oval(c, 0, 24, 46, 11, '#2a3a9a', '#08102a', 3);
  star(c, -4, 0, 9, '#ffd35a');
  star(c, 10, -22, 5, '#ffd35a');
}
const still = (draw: (c: C, n: number) => void, n = 0) => (c: C): void => draw(c, n);

export const MOTIFS: Record<SetTheme, readonly Motif[]> = {
  hoops: [
    motif('Ball', basketball, 'O 0 0 40;l -40 0 40 0;l 0 -40 0 40;l -28 -28 -10 0 -28 28;l 28 -28 10 0 28 28'),
    motif('Hoop', still((c) => hoop(c)), 'p -40 -44 40 -44 40 6 -40 6;p -14 -24 14 -24 14 -4 -14 -4;l -26 8 26 8;l -24 8 -12 40 0 12 12 40 24 8;l -12 40 12 40'),
    motif('Sneaker', still((c) => sneaker(c)), 'P -42 24 -40 -22 -18 -24 -6 -4 40 8 44 24;l -46 32 46 32;l -20 -14 -4 -4;l -24 -4 -8 6'),
    motif('Trophy', trophy, 'P -26 -38 26 -38 18 0 6 10 -6 10 -18 0;l -26 -32 -40 -28 -30 -8 -18 -6;l 26 -32 40 -28 30 -8 18 -6;l 0 10 0 30;p -20 30 20 30 24 44 -24 44'),
    motif('Jersey', jersey, 'P -22 -40 -8 -42 0 -30 8 -42 22 -40 38 -18 26 -10 28 44 -28 44 -26 -10 -38 -18;l -12 -4 2 -4 2 8 -12 8 -12 20 2 20;l 8 -4 18 -4 10 8 18 14 8 20'),
    motif('Shot Clock', still((c) => shotClock(c, '0.1')), 'P -40 -32 40 -32 40 28 -40 28;l -8 28 -8 44 8 44 8 28;o -16 -2 10;l 14 -16 14 12'),
    motif('Whistle', whistle, 'O -6 10 24;p 4 -14 46 -14 46 2 18 4;o -8 10 7;l -24 -10 -42 -34 -20 -46'),
    motif('Foam Finger', still((c) => foamFinger(c)), 'P -40 -16 4 -16 46 -16 50 -4 12 0 26 12 18 24 10 32 -34 30;l -24 0 -24 20;l -30 4 -24 0'),
    motif('Shoe Deal', still((c) => sneaker(c, '#1746a2', '#fdb927')), 'P -44 20 -30 -18 -10 -20 4 0 42 6 46 20;l -46 28 46 28;o 30 -28 10;l 30 -34 30 -22'),
    motif('Rival Rim', still((c) => hoop(c, 0.8)), 'p -36 -44 36 -44 36 4 -36 4;O 0 26 16;l -28 8 28 8;l -24 8 -14 46 14 46 24 8'),
  ],
  scrolls: [
    motif('Dragon', still((c) => dragonHead(c, 0.4)), 'P -44 -6 -20 -30 0 -20 40 -10 46 2 10 4 34 18 -6 14 -36 24;o -12 -12 5;l -20 -30 -34 -46;l -6 -26 -10 -46;l 20 4 24 12 28 4'),
    motif('War Axe', nordAxe, 'l -42 34 20 -28;P 6 -42 36 -40 42 -10 30 -2 18 -22 -2 -24'),
    motif('Daedric Blade', still((c) => ebonyBlade(c)), 'P -12 6 30 -36 46 -44 38 -28 -4 14;l -22 -2 4 24;l -14 14 -34 34;o -38 38 5'),
    motif('Horned Helm', hornedHelm, 'P -28 18 -26 -22 0 -32 26 -22 28 18 10 14 0 34 -10 14;l -26 -8 -46 -40 -20 -20;l 26 -8 46 -40 20 -20;l -14 -2 -6 2;l 14 -2 6 2'),
    motif('Soul Gem', still((c) => soulGem(c)), 'P 0 -46 24 -18 24 20 0 46 -24 20 -24 -18;l -24 -18 0 0 24 -18;l 0 0 0 46'),
    motif('Wolf', still((c) => wolfHead(c)), 'P -36 -40 -16 -22 14 -20 30 -42 30 -8 46 12 20 20 0 38 -20 20 -40 10 -32 -10;o -12 -2 4;o 14 -2 4;l -6 18 0 24 6 18'),
    motif('Sweet Roll', sweetroll, 'P -38 26 -36 -4 -12 -22 14 -22 36 -4 38 26;l -26 -10 -16 4 -4 -14 8 4 20 -12 28 -2;o 0 -30 5'),
    motif('Cheese Wheel', cheeseWheel, 'O 0 6 40;l 0 6 30 -20;l 0 6 38 14;o -16 -6 6;o -8 24 8;o 16 -4 4'),
    motif('Dwemer Gear', still((c) => dwemerGear(c)), 'O 0 0 30;o 0 0 12;l 0 -30 0 -46;l 0 30 0 46;l -30 0 -46 0;l 30 0 46 0;l 21 -21 33 -33;l -21 21 -33 33;l -21 -21 -33 -33;l 21 21 33 33'),
    motif('Frost Spike', iceShard, 'P -44 20 -10 -10 40 -40 20 8 -14 22;l -44 20 40 -40;l -10 -10 -4 8'),
  ],
  usa: [
    motif('Eagle', still((c) => eagle(c, 0.5)), 'P -6 -6 -46 -34 -34 -6 -44 4 -10 10 0 34 10 10 44 4 34 -6 46 -34 6 -6 8 -24 -8 -24;o 0 -16 3;p -3 -10 3 -10 0 -2'),
    motif('Firework', still((c) => firework(c)), 'l 0 46 0 0;o 0 -6 5;l 0 -16 0 -44;l 8 -14 30 -34;l 10 -6 42 -6;l 8 2 30 20;l -8 -14 -30 -34;l -10 -6 -42 -6;l -8 2 -30 20'),
    motif('Cannon', cannon, 'P -36 -10 36 -18 40 4 -34 12;O -12 22 20;l -12 2 -12 42;l -32 22 8 22;o 46 -30 6'),
    motif('Torch', libertyTorch, 'P -16 -8 -10 -30 -4 -16 0 -46 14 -24 22 -30 16 -8;p -20 -8 20 -8 14 4 -14 4;p -8 4 8 4 4 46 -4 46'),
    motif('Flag', flag, 'l -38 -42 -38 46;p -38 -36 44 -34 44 20 -38 18;P -38 -36 0 -35 0 -10 -38 -10;l 0 -22 44 -20;l 0 -10 44 -8;l -38 4 44 6'),
    motif('Liberty Bell', libertyBell, 'P -16 -34 16 -34 28 -10 28 18 42 34 -42 34 -28 18 -28 -10;l -20 -44 20 -44;o 0 44 6;l 4 34 -2 20 6 8 0 -2'),
    motif('Bison', bisonHead, 'P -30 -30 0 -40 30 -30 36 4 16 20 14 42 -14 42 -16 20 -36 4;l -26 -24 -46 -22 -40 -44;l 26 -24 46 -22 40 -44;o -14 -4 4;o 14 -4 4;o -6 32 3;o 6 32 3'),
    motif('Cowboy Hat', stetson, 'P -22 14 -24 -24 -8 -28 0 -16 8 -28 24 -24 22 14;l -48 4 -34 20 0 22 34 20 48 4;l -22 4 22 4'),
    motif('Apple Pie', pie, 'P -44 6 44 6 30 30 -30 30;l -38 6 -20 -14 0 -20 20 -14 38 6;l -20 6 -4 -18;l 0 6 14 -16;l -8 -30 -4 -40;l 8 -28 12 -40'),
    motif('Old Sparkler', still((c) => firework(c, '#1f4fb0')), 'l -30 40 6 -4;o 14 -12 7;l 14 -24 14 -44;l 26 -12 46 -12;l 2 -12 -18 -12;l 22 -20 36 -34;l 6 -20 -8 -34;l 22 -4 36 10'),
  ],
  magic: [
    motif('Spark Blade', still((c) => crystalSword(c)), 'P -8 6 30 -34 44 -42 36 -26 0 14;l -20 -6 8 22;l -10 14 -34 36;o -38 40 4'),
    motif('Wraith', still((c) => skullWraith(c)), 'P -30 -6 -22 -36 0 -42 22 -36 30 -6 16 8 12 24 -12 24 -16 8;O -11 -10 7;O 11 -10 7;l -6 14 -6 24;l 6 14 6 24'),
    motif('Phoenix', still((c) => phoenix(c, 0.4)), 'P 0 -20 12 -10 44 -38 30 -4 40 10 10 10 0 30 -10 10 -40 10 -30 -4 -44 -38 -12 -10;l -6 30 -14 46;l 6 30 14 46;o 0 -12 3'),
    motif('Meteor', meteor, 'O 8 8 26;l -10 -14 -44 -44;l -18 0 -46 -16;l 4 -20 -14 -46;o 16 14 6;o 0 4 4'),
    motif('Mana Orb', orb, 'O 0 0 38;l -22 -12 -10 -24;l -24 8 -8 -4 6 12 24 -6;l -46 -30 -36 -24;l 46 30 36 24'),
    motif('Grimoire', spellbook, 'P -34 -40 30 -42 36 38 -28 42;l 30 -42 42 -34 44 40 36 38;p 0 -20 5 -6 20 -6 8 4 12 18 0 10 -12 18 -8 4 -20 -6 -5 -6'),
    motif('Potion', potion, 'P -10 -20 -34 6 -32 34 -14 46 14 46 32 34 34 6 10 -20;p -9 -38 9 -38 9 -20 -9 -20;l -12 -44 12 -44;o -8 22 5;o 12 10 3'),
    motif('Wizard Hat', wizardCap, 'P -28 22 -6 -10 8 -44 36 -38 14 -28 22 -4 28 22;l -48 24 48 24 30 34 -30 34 -48 24;p -4 -8 0 0 8 0 2 6 4 14 -4 8 -12 14 -10 6 -16 0 -8 0'),
    motif('Sun Sword', still((c) => crystalSword(c, '#ff9a5a')), 'P -6 -10 6 -10 4 -46 0 -50 -4 -46;l -20 -8 20 -8;l 0 -8 0 28;o 0 34 6;o 0 -26 20'),
    motif('Soul Flame', still((c) => soulGem(c, '#4fd66a')), 'P 0 -46 18 -16 26 14 14 38 -14 38 -26 14 -14 -6 -8 -20;p 0 0 10 18 0 30 -10 18'),
  ],
};
void TAU;
