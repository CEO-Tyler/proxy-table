// Forty places, ten to a theme. Each is composed by hand; `when` turns it through the day so that the
// same place can be had again: 0 as it is, 1 by night, 2 at first light.
import { mix, Scene, seeded, type Pt } from './scene.js';
import { aurora, ball, beam, bird, circleOfPower, city, clouds, crowd, crystal, dragon, eagle, firework, flag, flame, floor, forest, goal, ground, H, hills, house, moon, mountains, particles, pine, smoke, stars, sun, tower, W, water } from './kit.js';
import type { SetTheme } from '../spec.js';

export interface Place {
  /** The two colours the app takes from it. */
  accent: string;
  second: string;
  build(s: Scene, when: number): void;
}

type Sky = readonly [string, string, string];
/** Sets the sky for the hour, and what is in it. */
function hour(s: Scene, when: number, day: Sky, seed: number): void {
  s.sky = when === 1 ? (day.map((c) => mix(c, '#04061a', 0.62)) as unknown as Sky) : when === 2 ? [mix(day[0], '#2a1848', 0.5), mix(day[1], '#c0507a', 0.55), mix(day[2], '#ffb45a', 0.65)] : day;
  if (when === 1) {
    stars(s, seed, 90);
    moon(s, 1320 - (seed % 5) * 190, 130, 52);
  }
  if (when === 2) sun(s, 300 + (seed % 4) * 300, 430, 80, '#ffd08a');
}
const place = (accent: string, second: string, build: Place['build']): Place => ({ accent, second, build });

// ---- basketball --------------------------------------------------------------------------------

/** An indoor hall: dark roof, stands, the floor. */
function arena(s: Scene, when: number, roof: Sky, wood: string, shirts: readonly string[], seed: number): void {
  s.sky = when === 1 ? (roof.map((c) => mix(c, '#000000', 0.5)) as unknown as Sky) : when === 2 ? [roof[0], mix(roof[1], '#a02a6a', 0.45), mix(roof[2], '#ff9a4a', 0.4)] : roof;
  s.layer();
  for (let x = 0; x < W; x += 200) {
    s.line([x, 0, x + 200, 110], '#1c1c2c', 8);
    s.line([x + 200, 0, x, 110], '#1c1c2c', 8);
  }
  s.line([0, 110, W, 110], '#2a2a40', 12);
  crowd(s, seed, 390, 5, shirts);
  floor(s, 565, wood, '#5a3010');
}

const HOOPS: readonly Place[] = [
  // Blacktop
  place('#ff8a2a', '#5ad0ff', (s, when) => {
    hour(s, when, ['#24306a', '#d8607a', '#ffb060'], 11);
    if (when === 0) sun(s, 1180, 420, 110, '#ffd070');
    clouds(s, 12, 5, '#ff90a0', 130, 0.35);
    city(s, 13, 600, '#2a1c40', '#ffd27a', 250);
    ground(s, 600, '#2c2a38');
    s.layer();
    s.line([0, 660, W, 660], '#e8e8f0', 6, 0.7);
    s.arc(800, 660, 520, 190, 0, Math.PI, '#e8e8f0', 6, 0.7);
    s.arc(800, 660, 190, 70, 0, Math.PI, '#ff8a2a', 8, 0.9);
    for (let x = 0; x <= W; x += 70) s.line([x, 440, x + 90, 640], '#aab4c8', 2.5, 0.4).line([x + 90, 440, x, 640], '#aab4c8', 2.5, 0.4);
    s.line([0, 440, W, 440], '#aab4c8', 8, 0.8);
    goal(s, 260, 340, 1);
    goal(s, 1360, 340, 0.9);
    ball(s, 1100, 790, 62);
    particles(s, 14, 'rise', 30, ['#ffb060'], 5, 30);
  }),
  // Locker Room
  place('#ffc93c', '#b77bff', (s, when) => {
    s.sky = when === 2 ? ['#2a1430', '#5a2a50', '#8a4a40'] : ['#140c24', '#2c1a48', '#3a2450'];
    s.layer();
    for (let i = 0; i < 8; i++) {
      const x = 20 + i * 200;
      s.rect(x, 150, 180, 560, '#4a2a18');
      s.rect(x + 14, 170, 152, 520, '#2a160c');
      s.rect(x + 14, 250, 152, 12, '#7a4a28');
      s.line([x + 40, 300, x + 140, 300], '#c8ccd8', 6);
      const kit = i % 2 ? '#fdb927' : '#6a3aa8';
      s.poly([x + 60, 310, x + 76, 300, x + 90, 318, x + 104, 300, x + 120, 310, x + 150, 340, x + 128, 356, x + 132, 470, x + 48, 470, x + 52, 356, x + 30, 340], kit);
      s.rect(x + 72, 370, 36, 56, '#ffffff', 0.85);
      s.rect(x + 60, 190, 60, 34, '#c8a850');
      s.oval(x + 66, 665, 30, 14, '#e8e8f0');
      s.oval(x + 120, 668, 30, 14, '#e8e8f0');
    }
    floor(s, 712, '#2a2038', '#584880', 14);
    s.layer().rect(160, 720, 1280, 44, '#8a5a30');
    ball(s, 420, 702, 36);
    s.layer({ kind: 'flicker', dur: 5 });
    for (let i = 0; i < 4; i++) s.rect(140 + i * 390, 70, 180, 22, '#fff4d0', 1, 90);
    if (when === 1) stars(s, 21, 30, '#ffd27a', 120);
  }),
  // Hardwood
  place('#ffb347', '#4ad6ff', (s, when) => {
    arena(s, when, ['#0c0a18', '#1a1430', '#2a1c38'], '#b8742c', ['#fdb927', '#552583', '#ffffff'], 31);
    s.layer();
    s.arc(800, 900, 620, 290, Math.PI, Math.PI * 2, '#fff4e0', 9, 0.85);
    s.arc(800, 900, 200, 100, Math.PI, Math.PI * 2, '#fff4e0', 9, 0.85);
    s.line([600, 565, 460, 900], '#fff4e0', 7, 0.7).line([1000, 565, 1140, 900], '#fff4e0', 7, 0.7);
    goal(s, 800, 250, 0.9);
    for (const x of [180, 520, 1080, 1420]) beam(s, x, 90, x + (800 - x) * 0.5, 760, 150, '#fff0c8', 0.1);
    ball(s, 1240, 780, 54);
    particles(s, 32, 'fall', 50, ['#fdb927', '#8a4ac8', '#ffffff'], 7, 22);
  }),
  // Rucker Park
  place('#3ddc84', '#ffd23f', (s, when) => {
    hour(s, when, ['#1c5a9a', '#58a8d8', '#c8e8d8'], 41);
    if (when === 0) sun(s, 240, 160, 70, '#fff0b0');
    clouds(s, 42, 5, '#ffffff', 90, 0.55);
    s.layer();
    for (let x = -20; x < W; x += 250) {
      s.rect(x, 230, 230, 400, x % 500 ? '#8a4a38' : '#a85a40');
      s.rect(x - 6, 222, 242, 18, '#5a2a20');
      for (let wx = x + 22; wx < x + 200; wx += 60) for (let wy = 260; wy < 520; wy += 74) s.rect(wx, wy, 34, 46, (wx + wy) % 3 ? '#2a3a58' : '#ffd890');
    }
    forest(s, 43, 610, 9, 190, '#1f6a3a', undefined, 0, 500);
    ground(s, 610, '#2a7a58');
    s.layer();
    s.poly([420, 610, 1180, 610, 1420, 900, 180, 900], '#b84a32');
    s.line([420, 610, 1180, 610, 1420, 900, 180, 900, 420, 610], '#ffffff', 7);
    s.arc(800, 760, 190, 76, 0, Math.PI * 2, '#ffffff', 7);
    goal(s, 1320, 350, 0.95);
    s.layer();
    for (let row = 0; row < 3; row++) s.rect(40 - row * 10, 660 + row * 40, 320, 16, '#c8ccd8');
    for (let i = 0; i < 9; i++) s.circle(70 + i * 34, 636, 14, ['#ffd23f', '#3fa9ff', '#ff3b47'][i % 3]!).oval(70 + i * 34, 670, 17, 22, ['#ffd23f', '#3fa9ff', '#ff3b47'][i % 3]!);
    ball(s, 640, 800, 48);
    s.layer({ kind: 'fly', by: [500, -40], dur: 30 });
    for (let i = 0; i < 5; i++) bird(s, 600 + i * 70, 130 + (i % 2) * 30, 0.8, '#1a2a3a');
  }),
  // Courtside
  place('#2ee6d6', '#ff5ac8', (s, when) => {
    arena(s, when, ['#04121c', '#0a2a38', '#14404a'], '#a86a2a', ['#2ee6d6', '#ffffff', '#ff5ac8'], 51);
    s.layer();
    s.rect(0, 540, W, 70, '#101626');
    s.layer({ kind: 'twinkle', dur: 3 });
    for (let x = 30; x < W; x += 260) s.rect(x, 552, 190, 46, x % 520 < 260 ? '#2ee6d6' : '#ff5ac8', 0.9, 26);
    s.layer();
    for (let i = 0; i < 7; i++) s.rect(120 + i * 130, 790, 100, 70, '#1a1a2a').rect(120 + i * 130, 720, 100, 78, '#2a2a44');
    s.arc(1500, 790, 330, 190, Math.PI * 0.75, Math.PI * 1.6, '#ffffff', 8, 0.8);
    goal(s, 1400, 300, 1.05);
    ball(s, 1180, 700, 46);
    for (const x of [300, 800, 1300]) beam(s, x, 80, x, 800, 190, x === 800 ? '#ff5ac8' : '#2ee6d6', 0.12);
  }),
  // Jumbotron
  place('#56d4ff', '#ffd23f', (s, when) => {
    arena(s, when, ['#060818', '#101a40', '#1c2a58'], '#96602a', ['#3fa9ff', '#ffd23f', '#ffffff'], 61);
    s.layer();
    s.line([560, 0, 560, 90], '#40485c', 6).line([1040, 0, 1040, 90], '#40485c', 6);
    s.poly([470, 90, 1130, 90, 1180, 360, 420, 360], '#141a2c');
    s.layer({ kind: 'flicker', dur: 3 });
    s.rect(496, 112, 608, 226, '#1e5ac8', 1, 120);
    s.layer();
    // 24 : 23, built from bars.
    const bar = (x: number, y: number, on: string): void => {
      const seg = [[0, 0, 40, 10], [30, 0, 10, 44], [30, 40, 10, 44], [0, 74, 40, 10], [0, 40, 10, 44], [0, 0, 10, 44], [0, 37, 40, 10]];
      [...on].forEach((k, i) => k === '1' && s.rect(x + seg[i]![0]!, y + seg[i]![1]!, seg[i]![2]!, seg[i]![3]!, '#ffd23f', 1, 8));
    };
    bar(590, 180, '1101101');
    bar(650, 180, '0110011');
    s.circle(800, 204, 8, '#ffffff').circle(800, 244, 8, '#ffffff');
    bar(910, 180, '1101101');
    bar(970, 180, '1111001');
    s.layer({ kind: 'twinkle', dur: 0.9 });
    s.circle(532, 140, 11, '#ff3b47', 1, 30).circle(1068, 140, 11, '#ff3b47', 1, 30);
    for (const x of [80, 260, 1340, 1520]) beam(s, x, 60, 800, 760, 120, '#9fd8ff', 0.11);
    particles(s, 62, 'fall', 60, ['#3fa9ff', '#ffd23f', '#ffffff'], 7, 20);
  }),
  // Draft Night
  place('#ffd35a', '#8f9bff', (s, when) => {
    s.sky = when === 2 ? ['#1a0c28', '#4a2058', '#7a4a60'] : when === 1 ? ['#03030c', '#0a0a22', '#141436'] : ['#0a0a24', '#1a1a4a', '#2c2c6a'];
    s.layer();
    for (let i = 0; i < 11; i++) {
      const x = i * 150 - 30;
      s.poly([x, 0, x + 90, 0, x + 70, 520, x + 20, 520], i % 2 ? '#1c2458' : '#26307a', 0.75);
    }
    s.layer().rect(280, 170, 1040, 330, '#0c0e24').line([280, 170, 1320, 170, 1320, 500, 280, 500, 280, 170], '#ffd35a', 9);
    s.layer({ kind: 'sway', deg: 3, at: [800, 335], dur: 7 });
    s.poly([800, 200, 920, 250, 890, 420, 800, 475, 710, 420, 680, 250], '#ffd35a', 1, 80);
    ball(s, 800, 330, 74);
    floor(s, 560, '#241c40', '#6a58b0', 18);
    s.layer();
    s.rect(500, 560, 600, 60, '#3a2c68').rect(560, 500, 480, 62, '#4a3a80');
    s.rect(740, 430, 120, 90, '#7a4a28').rect(728, 422, 144, 16, '#ffd35a');
    crowd(s, 71, 700, 5, ['#101028', '#3a2c68', '#ffd35a']);
    for (const x of [200, 500, 1100, 1400]) beam(s, x, 40, 800 + (x - 800) * 0.25, 600, 130, '#fff0c0', 0.13);
    particles(s, 72, 'fall', 70, ['#ffd35a', '#fff0b8', '#8f9bff'], 7, 24);
  }),
  // Buzzer
  place('#ff3b47', '#ffd23f', (s, when) => {
    arena(s, when, ['#1c0408', '#3a0a14', '#58141a'], '#a0602a', ['#ff3b47', '#ffffff', '#1a1a22'], 81);
    s.layer({ kind: 'twinkle', dur: 0.8 });
    s.rect(0, 130, 26, 420, '#ff2030', 1, 130).rect(W - 26, 130, 26, 420, '#ff2030', 1, 130);
    s.layer();
    s.rect(640, 120, 320, 150, '#12080a').line([640, 120, 960, 120, 960, 270, 640, 270, 640, 120], '#ff3b47', 8);
    const digit = (x: number, on: string): void => {
      const seg = [[0, 0, 56, 14], [42, 0, 14, 58], [42, 52, 14, 58], [0, 96, 56, 14], [0, 52, 14, 58], [0, 0, 14, 58], [0, 48, 56, 14]];
      [...on].forEach((k, i) => k === '1' && s.rect(x + seg[i]![0]!, 140 + seg[i]![1]!, seg[i]![2]!, seg[i]![3]!, '#ff4a3a', 1, 14));
    };
    digit(680, '1111110');
    digit(830, '0110000');
    s.circle(780, 244, 9, '#ff4a3a', 1, 14);
    goal(s, 1220, 280, 1.15);
    s.layer();
    for (let i = 1; i < 12; i++) s.circle(180 + i * 85, 720 - Math.sin((i / 12) * Math.PI) * 420, 4 + i, '#ffb060', i / 14);
    s.layer({ kind: 'bob', by: -16, dur: 1.6 });
    ball(s, 1150, 300, 50);
    particles(s, 82, 'rise', 60, ['#ff8a4a'], 6, 14);
  }),
  // Parquet
  place('#5ee06a', '#ffd9a0', (s, when) => {
    s.sky = when === 2 ? ['#08201c', '#14483a', '#4a6a40'] : ['#03140c', '#0a2c1c', '#14482c'];
    crowd(s, 91, 300, 5, ['#1a8a4a', '#ffffff', '#0a3a20']);
    s.layer();
    for (let i = 0; i < 6; i++) {
      const x = 130 + i * 260;
      s.rect(x, 30, 90, 160, '#0a5a30').poly([x, 190, x + 45, 220, x + 90, 190], '#0a5a30').rect(x + 30, 60, 30, 70, '#ffffff', 0.9).line([x - 6, 30, x + 96, 30], '#d8b060', 8);
    }
    s.layer().rect(-40, 480, W + 80, 460, '#c08a48');
    const size = 90;
    for (let row = 0; row * size < 420; row++) for (let col = -1; col * size < W; col++) {
      const x = col * size + (row % 2) * 45;
      const y = 480 + row * size;
      for (let k = 0; k < 4; k++) {
        if ((row + col) % 2) s.rect(x + k * 22, y, 19, size - 4, k % 2 ? '#a87030' : '#d09850');
        else s.rect(x, y + k * 22, size - 4, 19, k % 2 ? '#a87030' : '#d09850');
      }
    }
    s.layer();
    for (const [cx, cy] of [[800, 690]] as const) {
      s.oval(cx, cy, 170, 100, '#1a8a4a');
      s.arc(cx, cy, 170, 100, 0, Math.PI * 2, '#ffffff', 8);
      for (let i = 0; i < 3; i++) s.circle(cx + Math.cos(-Math.PI / 2 + i * 2.09) * 46, cy + Math.sin(-Math.PI / 2 + i * 2.09) * 30, 34, '#ffffff', 0.92);
      s.line([cx, cy, cx + 18, cy + 84], '#ffffff', 12);
    }
    goal(s, 210, 330, 0.95);
    for (const x of [400, 1200]) beam(s, x, 0, x, 700, 220, '#fff4d8', 0.1);
  }),
  // Finals
  place('#ffd23f', '#ff5ac8', (s, when) => {
    arena(s, when, ['#0a0618', '#201040', '#3a1c58'], '#a86828', ['#ffd23f', '#ffffff', '#8a4ac8'], 101);
    s.layer();
    s.rect(560, 620, 480, 70, '#2a1c48').rect(640, 560, 320, 64, '#3a2a60');
    s.layer({ kind: 'bob', by: -10, dur: 4 });
    s.poly([736, 300, 864, 300, 842, 420, 816, 446, 816, 500, 858, 556, 742, 556, 784, 500, 784, 446, 758, 420], '#ffc81f', 1, 190);
    s.arc(736, 345, 46, 44, Math.PI * 0.5, Math.PI * 1.5, '#ffc81f', 13).arc(864, 345, 46, 44, -Math.PI * 0.5, Math.PI * 0.5, '#ffc81f', 13);
    s.poly([756, 314, 786, 314, 796, 430, 772, 416], '#fff0a0', 0.8);
    ball(s, 800, 270, 40);
    for (const x of [140, 420, 1180, 1460]) beam(s, x, 40, 800, 600, 110, x % 280 < 140 ? '#ff5ac8' : '#ffd23f', 0.16);
    firework(s, 280, 220, 90, '#ffd23f', 2.2);
    firework(s, 1330, 190, 110, '#ff5ac8', 3);
    particles(s, 102, 'fall', 110, ['#ffd23f', '#ffffff', '#ff5ac8', '#5ad0ff'], 8, 16);
  }),
];

// ---- elder scrolls -----------------------------------------------------------------------------

const SCROLLS: readonly Place[] = [
  // Whiterun
  place('#e8c15a', '#7ab8e8', (s, when) => {
    hour(s, when, ['#2a4a7a', '#7a9ac0', '#e8c890'], 111);
    clouds(s, 112, 6, '#f4e0c0', 100, 0.45);
    mountains(s, 113, 540, 300, '#4a5a80', 4, '#f0f4ff');
    hills(s, 114, 620, 90, '#6a6a48');
    s.layer();
    s.poly([520, 640, 640, 470, 760, 420, 960, 420, 1080, 500, 1180, 640], '#584a38');
    s.line([560, 600, 700, 560, 900, 560, 1140, 610], '#8a8070', 22);
    for (let i = 0; i < 7; i++) house(s, 640 + i * 76, 556 - (i % 3) * 22, 74, '#8a6a48', '#6a3a24');
    // Dragonsreach.
    s.rect(760, 340, 200, 90, '#7a5a3a').poly([730, 345, 860, 210, 990, 345], '#4a2c18').poly([780, 280, 860, 150, 940, 280], '#5a3820');
    s.line([860, 150, 860, 110], '#c8a860', 6);
    for (let i = 0; i < 5; i++) s.rect(778 + i * 36, 366, 14, 34, '#ffce6a', 1, 16);
    tower(s, 600, 600, 46, 140, '#7a7468', '#4a2c18');
    tower(s, 1100, 610, 46, 150, '#7a7468', '#4a2c18');
    smoke(s, 700, 480);
    hills(s, 115, 720, 50, '#8a7a40');
    hills(s, 116, 810, 40, '#5a5428');
    forest(s, 117, 880, 7, 180, '#2a3a1c', undefined, 0, 420);
    dragon(s, 1320, 220, 0.55, '#2a2a30', -1);
    particles(s, 118, 'rise', 30, ['#ffe0a0'], 4, 34);
  }),
  // Solitude
  place('#e0485a', '#e8c15a', (s, when) => {
    hour(s, when, ['#1e3560', '#5a7ab0', '#d0b0a0'], 121);
    clouds(s, 122, 5, '#dce4f0', 80, 0.4);
    mountains(s, 123, 560, 190, '#3a4a68', 6, '#e8eefc');
    water(s, 124, 620, '#1c3a5a', '#9ac8e8', 1180);
    // The great arch with the town on it.
    s.layer();
    s.poly([60, 620, 120, 330, 320, 250, 620, 250, 900, 300, 1010, 620, 850, 620, 780, 440, 620, 380, 420, 390, 330, 460, 300, 620], '#4a463e');
    s.poly([120, 330, 320, 250, 620, 250, 900, 300, 620, 280, 320, 282], '#6a6456');
    for (let i = 0; i < 9; i++) house(s, 190 + i * 76, 286 - (i % 2) * 14, 66, '#7a7060', '#8a2030');
    tower(s, 300, 270, 56, 130, '#8a8476', '#8a2030');
    tower(s, 700, 268, 66, 170, '#8a8476', '#8a2030');
    tower(s, 840, 300, 40, 100, '#8a8476', '#8a2030');
    s.layer({ kind: 'sway', deg: 4, at: [700, 60], dur: 4 });
    s.line([700, 100, 700, 30], '#c8a860', 5).poly([702, 34, 760, 44, 702, 62], '#c8102e');
    // A ship.
    s.layer({ kind: 'bob', by: 9, dur: 5 });
    s.poly([1220, 700, 1440, 700, 1400, 746, 1260, 746], '#3a2414').line([1330, 700, 1330, 560], '#3a2414', 8).poly([1338, 570, 1430, 660, 1338, 670], '#e8dcc0').poly([1322, 590, 1250, 670, 1322, 672], '#8a2030');
    forest(s, 125, 900, 6, 200, '#122018', undefined, 1100, W);
  }),
  // Windhelm
  place('#7ad0ff', '#e8f4ff', (s, when) => {
    hour(s, when, ['#2a3450', '#56688a', '#a8b8d0'], 131);
    mountains(s, 132, 520, 260, '#5a6a88', 5, '#ffffff');
    s.layer();
    s.rect(300, 330, 1000, 320, '#525866');
    for (let x = 300; x < 1300; x += 62) s.rect(x, 304, 34, 30, '#525866').rect(x, 304, 34, 9, '#eef4ff');
    for (let y = 370; y < 640; y += 46) s.line([300, y, 1300, y], '#383e4c', 4, 0.7);
    tower(s, 300, 660, 130, 430, '#626a7a', '#2a3044', '#8ae0ff');
    tower(s, 1300, 660, 130, 430, '#626a7a', '#2a3044', '#8ae0ff');
    tower(s, 800, 420, 170, 250, '#6a7282', '#2a3044', '#ffd27a');
    s.layer();
    s.poly([720, 650, 720, 500, 800, 440, 880, 500, 880, 650], '#20242e').line([800, 446, 800, 650], '#4a5060', 8);
    flame(s, 690, 560, 16);
    flame(s, 910, 560, 16);
    s.layer({ kind: 'sway', deg: 3, at: [560, 340], dur: 5 });
    s.rect(520, 340, 80, 170, '#2a4a8a').poly([520, 510, 560, 540, 600, 510], '#2a4a8a').circle(560, 410, 24, '#e8f4ff');
    water(s, 133, 700, '#2a3c54', '#cfe8ff');
    s.layer({ kind: 'drift', by: 40, dur: 14 });
    for (let i = 0; i < 9; i++) s.poly([i * 190, 730 + (i % 3) * 40, i * 190 + 90, 718 + (i % 3) * 40, i * 190 + 130, 744 + (i % 3) * 40, i * 190 + 30, 758 + (i % 3) * 40], '#e8f4ff', 0.85);
    forest(s, 134, 900, 6, 210, '#22323c', '#e8f0ff', 0, 300);
    particles(s, 135, 'fall', 140, ['#ffffff'], 7, 17);
    particles(s, 136, 'fall', 70, ['#dcecff'], 12, 11);
  }),
  // Riften
  place('#ffb04a', '#8fc77a', (s, when) => {
    hour(s, when, ['#241c34', '#6a4a48', '#d88a48'], 141);
    mountains(s, 142, 500, 170, '#3a2c3a', 5);
    const autumn = ['#c86a1a', '#a8381a', '#d89a2a'];
    const rand = seeded(143);
    s.layer();
    for (let i = 0; i < 46; i++) {
      const x = i * 36 + rand() * 30;
      const y = 470 + rand() * 90;
      s.line([x, y + 70, x, y], '#2a1a14', 9);
      for (let k = 0; k < 3; k++) s.circle(x + (rand() - 0.5) * 50, y - rand() * 40, 24 + rand() * 18, autumn[(i + k) % 3]!);
    }
    water(s, 144, 640, '#24242c', '#e89a50', 800);
    s.layer();
    for (let i = 0; i < 6; i++) house(s, 260 + i * 220, 612 - (i % 2) * 20, 150, '#6a4a30', '#3a2418');
    s.rect(120, 610, 1360, 24, '#5a3a22');
    for (let x = 140; x < 1470; x += 90) s.line([x, 634, x, 720], '#3a2414', 12);
    for (const x of [360, 800, 1240]) {
      s.line([x, 610, x, 520], '#2a1a10', 8);
      flame(s, x, 520, 14);
    }
    s.layer({ kind: 'bob', by: 6, dur: 4 });
    s.poly([960, 760, 1160, 760, 1120, 800, 990, 800], '#4a2c18');
    particles(s, 145, 'fall', 45, ['#d87a1a', '#b8481a', '#e8a83a'], 7, 24);
  }),
  // Markarth
  place('#d8a83a', '#6ae0c0', (s, when) => {
    hour(s, when, ['#203048', '#4a6a80', '#c0a878'], 151);
    mountains(s, 152, 420, 330, '#4a4e58', 3);
    s.layer();
    for (const [x, y, w] of [[0, 260, 460], [60, 420, 520], [1120, 220, 480], [1040, 400, 560]] as const) {
      s.rect(x, y, w, 700, '#6a6658');
      s.rect(x - 14, y - 18, w + 28, 22, '#b08a3a');
      for (let wx = x + 40; wx < x + w - 60; wx += 96) {
        s.rect(wx, y + 34, 44, 74, '#201c18').rect(wx + 10, y + 46, 24, 56, '#ffc86a', 1, 20);
        s.poly([wx - 8, y + 34, wx + 22, y + 8, wx + 52, y + 34], '#b08a3a');
      }
    }
    // Waterfall down the middle.
    s.layer().poly([720, 180, 880, 180, 960, 900, 640, 900], '#8ac8d8', 0.55);
    s.layer({ kind: 'fall', dur: 2.6 });
    const rand = seeded(153);
    for (let i = 0; i < 90; i++) {
      const x = 700 + rand() * 200;
      const y = rand() * H;
      s.line([x, y, x + (x - 800) * 0.08, y + 40], '#eaffff', 4, 0.6);
    }
    s.layer();
    s.rect(520, 600, 560, 40, '#8a8470').rect(520, 586, 560, 16, '#b08a3a');
    s.arc(800, 700, 150, 90, Math.PI, Math.PI * 2, '#8a8470', 30);
    for (let i = 0; i < 12; i++) s.circle(660 + i * 25, 860 - (i % 3) * 14, 34, '#eaffff', 0.3);
    flame(s, 560, 586, 16);
    flame(s, 1040, 586, 16);
  }),
  // Winterhold
  place('#9a8aff', '#5ee7d0', (s, when) => {
    s.sky = when === 2 ? ['#181840', '#4a4a80', '#d890a0'] : when === 1 ? ['#02040e', '#081028', '#142044'] : ['#060a20', '#102048', '#2a4470'];
    stars(s, 161, 100);
    aurora(s, 162, ['#3affb0', '#5ac8ff', '#a86aff']);
    mountains(s, 163, 640, 250, '#2a3a5c', 5, '#cfe0ff');
    // The College on its stack of rock.
    s.layer();
    s.poly([620, 640, 690, 430, 660, 380, 950, 380, 930, 430, 1010, 640, 900, 900, 720, 900], '#34405a');
    s.poly([950, 380, 930, 430, 1010, 640, 900, 900, 830, 900, 860, 420], '#232c42', 0.8);
    s.rect(670, 290, 270, 95, '#4a5670');
    for (let i = 0; i < 6; i++) s.rect(692 + i * 40, 314, 18, 40, '#8ae0ff', 1, 18);
    tower(s, 690, 300, 60, 130, '#525e7a', '#2a2f58', '#8ae0ff');
    tower(s, 920, 300, 60, 130, '#525e7a', '#2a2f58', '#8ae0ff');
    tower(s, 805, 292, 100, 130, '#5a6682', '#2a2f58', '#c8a0ff');
    s.line([120, 640, 400, 560, 660, 385], '#46506a', 16);
    s.layer({ kind: 'flicker', dur: 3 });
    s.line([805, 30, 805, 160], '#b0f0ff', 9, 0.85, 50);
    ground(s, 800, '#8a9ac0');
    hills(s, 164, 850, 40, '#c0cce4');
    forest(s, 165, 880, 8, 170, '#1c2c44', '#e8f0ff', 0, 450);
    forest(s, 166, 890, 6, 150, '#1c2c44', '#e8f0ff', 1200, W);
    particles(s, 167, 'fall', 100, ['#ffffff'], 6, 20);
  }),
  // Riverwood
  place('#a5d65a', '#ffd45e', (s, when) => {
    hour(s, when, ['#2a5a8a', '#7ab0c8', '#d8e8b0'], 171);
    clouds(s, 172, 4, '#ffffff', 90, 0.45);
    mountains(s, 173, 520, 330, '#4a6a78', 3, '#f4f8ff');
    forest(s, 174, 560, 34, 150, '#2a5a40');
    forest(s, 175, 630, 24, 190, '#1f4a30');
    ground(s, 640, '#4a7a30');
    s.layer();
    s.poly([760, 640, 860, 640, 1180, 900, 620, 900], '#3a88b0');
    s.line([780, 670, 830, 720], '#e0f8ff', 4, 0.6).line([860, 760, 940, 820], '#e0f8ff', 4, 0.6);
    house(s, 340, 720, 210, '#8a6440', '#5a3820');
    house(s, 590, 670, 140, '#96704a', '#6a4428');
    house(s, 1240, 700, 190, '#8a6440', '#5a3820');
    smoke(s, 390, 580);
    s.layer();
    s.poly([700, 720, 980, 720, 960, 748, 720, 748], '#7a5430');
    for (let x = 710; x < 980; x += 44) s.line([x, 720, x, 690], '#5a3a20', 8);
    s.line([704, 692, 972, 692], '#7a5430', 10);
    s.layer({ kind: 'sway', deg: 180, at: [1400, 690], dur: 30 });
    for (let i = 0; i < 4; i++) s.line([1400 - Math.cos(i * 0.785) * 84, 690 - Math.sin(i * 0.785) * 84, 1400 + Math.cos(i * 0.785) * 84, 690 + Math.sin(i * 0.785) * 84], '#6a4a2a', 10);
    forest(s, 176, 900, 5, 260, '#12301c', undefined, 0, 220);
    particles(s, 177, 'rise', 40, ['#fff6a0'], 4, 28);
  }),
  // Blackreach
  place('#4ae8d8', '#c07bff', (s, when) => {
    s.sky = when === 2 ? ['#0a1028', '#1a2a58', '#3a2a68'] : ['#010810', '#04202a', '#0a3438'];
    s.layer();
    const rand = seeded(181);
    for (let x = -40; x < W; x += 120) s.poly([x, -10, x + 130, -10, x + 40 + rand() * 50, 90 + rand() * 180], '#0c1a22');
    s.layer({ kind: 'bob', by: 14, dur: 7 });
    s.circle(800, 190, 84, when === 2 ? '#c8a0ff' : '#ffe0a0', 1, 260);
    s.arc(800, 190, 130, 34, 0, Math.PI * 2, '#b08a3a', 10).arc(800, 190, 34, 130, 0, Math.PI * 2, '#b08a3a', 8);
    mountains(s, 182, 660, 200, '#0c2832', 6);
    s.layer();
    for (let i = 0; i < 9; i++) {
      const x = 60 + i * 190 + rand() * 60;
      const h = 130 + rand() * 260;
      const y = 800;
      if (i === 4) continue;
      s.line([x, y, x + 14, y - h * 0.6, x, y - h], '#88a8a8', 18);
      s.oval(x, y - h, 56 + h * 0.16, 30 + h * 0.06, i % 2 ? '#3ae0d0' : '#a06aff', 0.92, 90);
      for (let k = 0; k < 5; k++) s.circle(x - 40 + k * 20, y - h - 8 - (k % 2) * 12, 7, '#eaffff', 0.9);
    }
    water(s, 183, 780, '#06242c', '#4ae8d8', 800);
    s.layer();
    crystal(s, 120, 870, 190, '#5ad8ff');
    crystal(s, 190, 890, 120, '#9a7aff');
    crystal(s, 1480, 880, 220, '#4ae8b0');
    particles(s, 184, 'rise', 80, ['#8affea'], 5, 30);
  }),
  // Vivec
  place('#e8a040', '#4ad0e8', (s, when) => {
    hour(s, when, ['#3a2a58', '#c06a58', '#f4c070'], 191);
    sun(s, 420, 380, 90, '#ffe0a0');
    water(s, 192, 640, '#2a5a6a', '#ffd090', 420);
    // Cantons: stepped stone blocks with bridges, and a moon held above the temple.
    s.layer();
    for (const [x, k] of [[260, 0.8], [760, 1], [1300, 1.15]] as const) {
      for (let tier = 0; tier < 4; tier++) {
        const half = (200 - tier * 44) * k;
        const top = 700 - (tier + 1) * 82 * k;
        s.poly([x - half - 16, top + 82 * k, x - half + 10, top, x + half - 10, top, x + half + 16, top + 82 * k], tier % 2 ? '#a8785a' : '#946a50');
        for (let wx = x - half + 30; wx < x + half - 30; wx += 48) s.rect(wx, top + 28 * k, 16, 26 * k, '#ffd27a', 0.95, 10);
      }
      s.circle(x, 700 - 4 * 82 * k - 20, 26 * k, '#c8903a');
      s.line([x, 700 - 4 * 82 * k - 40, x, 700 - 4 * 82 * k - 100], '#c8903a', 6);
    }
    s.line([440, 640, 580, 640], '#8a6448', 20).line([950, 620, 1080, 620], '#8a6448', 20);
    s.layer({ kind: 'bob', by: 18, dur: 8 });
    s.poly([700, 160, 740, 118, 800, 96, 868, 122, 906, 170, 870, 200, 838, 250, 790, 212, 732, 206], '#5a4a48', 1, 40);
    s.layer({ kind: 'fly', by: [400, 30], dur: 40 });
    // A silt strider in the distance.
    s.oval(1180, 420, 66, 26, '#4a2c34', 0.85);
    for (let i = 0; i < 4; i++) s.line([1140 + i * 28, 430, 1120 + i * 40, 520, 1130 + i * 38, 620], '#4a2c34', 6, 0.8);
  }),
  // Sovngarde
  place('#ffd27a', '#8ab8ff', (s, when) => {
    s.sky = when === 2 ? ['#201040', '#7a3a78', '#f0a060'] : when === 1 ? ['#02020c', '#0c0a2c', '#2a1c50'] : ['#0a0a2a', '#2a2060', '#6a4a8a'];
    stars(s, 201, 120);
    aurora(s, 202, ['#ffd27a', '#ff6ab0', '#6ab8ff']);
    mountains(s, 203, 620, 260, '#2a2450', 4, '#b8b0e8');
    // The Hall of Valor.
    s.layer();
    s.poly([520, 640, 560, 440, 1040, 440, 1080, 640], '#5a3a28');
    s.poly([500, 450, 800, 250, 1100, 450], '#7a4a2a').poly([590, 420, 800, 190, 1010, 420], '#8a5a30');
    s.line([590, 420, 800, 190, 1010, 420], '#ffd27a', 9);
    s.line([800, 195, 730, 110, 760, 90], '#ffd27a', 9).line([800, 195, 870, 110, 840, 90], '#ffd27a', 9);
    s.poly([750, 640, 750, 500, 800, 462, 850, 500, 850, 640], '#ffd27a', 1, 120);
    for (let i = 0; i < 4; i++) s.rect(590 + i * 34, 500, 16, 50, '#ffc86a', 1, 16).rect(894 + i * 34, 500, 16, 50, '#ffc86a', 1, 16);
    // The whalebone bridge.
    s.layer();
    s.poly([720, 640, 880, 640, 1010, 900, 590, 900], '#c8bca0');
    for (let i = 0; i < 6; i++) {
      const y = 660 + i * 40;
      const half = 80 + i * 22;
      s.arc(800, y, half, 60 + i * 8, Math.PI, Math.PI * 2, '#e8e0c8', 7 + i);
    }
    water(s, 204, 780, '#14102c', '#8a78d8');
    s.layer().poly([720, 780, 880, 780, 960, 900, 640, 900], '#c8bca0');
    flame(s, 690, 640, 22);
    flame(s, 910, 640, 22);
    particles(s, 205, 'rise', 90, ['#ffe0a0'], 6, 22);
  }),
];

// ---- america -----------------------------------------------------------------------------------

const cactus = (s: Scene, x: number, y: number, k: number, color: string): void => {
  s.line([x, y, x, y - 190 * k], color, 34 * k);
  s.line([x, y - 80 * k, x - 56 * k, y - 80 * k, x - 56 * k, y - 140 * k], color, 24 * k);
  s.line([x, y - 110 * k, x + 52 * k, y - 110 * k, x + 52 * k, y - 170 * k], color, 24 * k);
};
const mesa = (s: Scene, x: number, base: number, w: number, h: number, color: string): void => {
  s.poly([x - w * 0.7, base, x - w * 0.5, base - h * 0.45, x - w * 0.4, base - h, x + w * 0.4, base - h, x + w * 0.48, base - h * 0.5, x + w * 0.7, base], color);
  for (let k = 1; k < 4; k++) s.line([x - w * 0.44, base - h + k * h * 0.2, x + w * 0.45, base - h + k * h * 0.2], mix(color, '#000000', 0.25), 6, 0.6);
};

const USA: readonly Place[] = [
  // Texas
  place('#ffb02a', '#ff5a4a', (s, when) => {
    hour(s, when, ['#2a1c58', '#c84a5a', '#ffa040'], 211);
    if (when === 0) sun(s, 800, 540, 170, '#ffd060');
    clouds(s, 212, 6, '#ff8a6a', 120, 0.4);
    s.layer();
    mesa(s, 260, 620, 320, 180, '#7a2c34');
    mesa(s, 1340, 620, 380, 230, '#6a2432');
    ground(s, 610, '#5a2420');
    hills(s, 213, 700, 36, '#3e1818');
    s.layer();
    // A nodding oil pump.
    s.line([1100, 720, 1160, 580, 1220, 720], '#160a0c', 16);
    s.layer({ kind: 'sway', deg: 14, at: [1160, 580], dur: 3.5 });
    s.line([1060, 590, 1270, 570], '#160a0c', 20).poly([1250, 540, 1300, 560, 1290, 620, 1256, 610], '#160a0c');
    s.layer();
    cactus(s, 180, 860, 1.3, '#14301c');
    cactus(s, 380, 760, 0.7, '#1c3420');
    cactus(s, 1480, 850, 1.1, '#14301c');
    // A longhorn skull sign.
    s.circle(800, 130, 4, '#f4e8d0');
    s.poly([760, 790, 840, 790, 822, 860, 778, 860], '#e8dcc0').line([766, 798, 690, 770, 640, 786], '#e8dcc0', 16).line([834, 798, 910, 770, 960, 786], '#e8dcc0', 16).circle(782, 812, 10, '#3a1c14').circle(818, 812, 10, '#3a1c14');
    particles(s, 214, 'rise', 30, ['#ffc070'], 5, 36);
  }),
  // New York
  place('#ffd23f', '#4ac8ff', (s, when) => {
    hour(s, when, ['#141a48', '#3a3a7a', '#d07a80'], 221);
    city(s, 222, 640, '#2a2858', '#8ab0ff', 390);
    s.layer();
    // Empire State.
    s.rect(1030, 200, 150, 450, '#201c48').rect(1062, 130, 86, 74, '#201c48').rect(1090, 80, 30, 54, '#201c48').line([1105, 84, 1105, 10], '#c8c8e0', 6);
    for (let y = 220; y < 620; y += 26) for (let x = 1048; x < 1170; x += 28) if ((x + y) % 5) s.rect(x, y, 9, 14, '#ffd880', 0.85);
    city(s, 223, 660, '#161434', '#ffd27a', 250);
    water(s, 224, 690, '#101434', '#7a90d8', 420);
    // Liberty on her plinth.
    s.layer();
    s.poly([330, 700, 350, 600, 490, 600, 510, 700], '#8a8478').rect(370, 540, 100, 62, '#9a9486');
    const green = '#5aa890';
    s.poly([392, 540, 448, 540, 438, 420, 424, 396, 402, 420], green).circle(420, 376, 22, green);
    for (let i = -3; i <= 3; i++) s.line([420 + i * 6, 360, 420 + i * 16, 330 + Math.abs(i) * 6], green, 5);
    s.line([436, 420, 476, 360, 478, 318], green, 14).rect(466, 300, 26, 20, green);
    s.line([400, 440, 372, 470, 384, 500], green, 12).rect(362, 452, 26, 36, '#4a9078');
    flame(s, 479, 300, 14);
    s.layer({ kind: 'fly', by: [700, -20], dur: 24 });
    s.line([760, 200, 850, 196], '#dfe6f8', 8).poly([790, 198, 806, 168, 816, 198], '#dfe6f8').circle(852, 196, 4, '#ff3b47', 1, 16);
  }),
  // Grand Canyon
  place('#ff8a4a', '#8fd0ff', (s, when) => {
    hour(s, when, ['#1c4a8a', '#6aa0d0', '#ffd0a0'], 231);
    if (when === 0) sun(s, 1280, 170, 74, '#fff0b8');
    clouds(s, 232, 5, '#ffffff', 80, 0.45);
    const bands = ['#c87868', '#b85a44', '#9a4232', '#7a3028', '#581e1c'];
    bands.forEach((color, i) => {
      const rand = seeded(233 + i);
      s.layer();
      const base = 420 + i * 100;
      for (let x = -100 + i * 37; x < W; x += 300 - i * 18) {
        if (i > 1 && x > 520 && x < 980) continue;
        mesa(s, x + rand() * 90, base + 140, 180 + rand() * 120, 120 + rand() * 90, color);
      }
      s.rect(-40, base + 132, W + 80, 30, color);
    });
    ground(s, 830, '#3a1414');
    s.layer().line([800, 560, 760, 640, 860, 720, 780, 800, 840, 900], '#3ab0c8', 30).line([800, 560, 760, 640, 860, 720, 780, 800, 840, 900], '#b8f0ff', 6, 0.7);
    s.layer();
    pine(s, 80, 900, 250, '#1c3a24');
    pine(s, 1530, 890, 210, '#1c3a24');
    eagle(s, 620, 250, 0.9);
  }),
  // Route 66
  place('#ff3db8', '#3ae0ff', (s, when) => {
    hour(s, when, ['#120c38', '#4a2060', '#e05a70'], 241);
    stars(s, 242, 50, '#ffffff', 300);
    sun(s, 800, 560, 200, '#ff8a5a');
    s.layer();
    for (let k = 0; k < 7; k++) s.rect(590, 470 + k * 24, 420, 4 + k * 1.6, '#4a2060', 0.9);
    mountains(s, 243, 600, 130, '#2a1248', 6);
    ground(s, 600, '#24102c');
    s.layer();
    s.poly([770, 600, 830, 600, 1180, 900, 420, 900], '#14101c');
    s.line([770, 600, 420, 900], '#3ae0ff', 6, 0.9, 10).line([830, 600, 1180, 900], '#3ae0ff', 6, 0.9, 10);
    s.layer({ kind: 'flicker', dur: 1.8 });
    for (let k = 0; k < 6; k++) s.poly([797 - k, 610 + k * k * 8, 803 + k, 610 + k * k * 8, 806 + k * 2, 624 + k * k * 8 + k * 6, 794 - k * 2, 624 + k * k * 8 + k * 6], '#ffd23f', 1, 12);
    s.layer();
    s.line([300, 860, 300, 430], '#9aa0b0', 16);
    s.poly([220, 320, 300, 290, 380, 320, 374, 420, 300, 480, 226, 420], '#f4f4fa').line([220, 320, 300, 290, 380, 320, 374, 420, 300, 480, 226, 420, 220, 320], '#141420', 10);
    const six = (x: number): void => void s.line([x + 30, 366, x + 8, 366, x, 400, x, 430, x + 30, 430, x + 30, 400, x + 2, 400], '#141420', 10);
    six(256);
    six(314);
    s.layer({ kind: 'twinkle', dur: 1.2 });
    s.rect(1220, 440, 260, 120, '#20102c').line([1220, 440, 1480, 440, 1480, 560, 1220, 560, 1220, 440], '#ff3db8', 9, 1, 26);
    s.line([1260, 530, 1260, 470, 1300, 530, 1300, 470], '#3ae0ff', 10, 1, 14).arc(1360, 500, 26, 30, 0, Math.PI * 2, '#3ae0ff', 10).line([1406, 470, 1456, 470, 1431, 470, 1431, 530], '#3ae0ff', 10);
    s.line([1350, 560, 1350, 860], '#5a5a70', 16);
  }),
  // Alaska
  place('#6affc8', '#a8e8ff', (s, when) => {
    s.sky = when === 2 ? ['#16204a', '#5a6aa0', '#f0a8a0'] : ['#04081c', '#0c2040', '#1c4a60'];
    stars(s, 251, 100);
    aurora(s, 252, ['#3affa0', '#4ae0d0', '#b070ff']);
    mountains(s, 253, 600, 340, '#2c4466', 3, '#eef6ff');
    mountains(s, 254, 660, 170, '#1c3050', 6, '#b8d0f0');
    water(s, 255, 660, '#102844', '#6affc8', 800);
    hills(s, 256, 820, 36, '#d0e0f4');
    s.layer();
    house(s, 1180, 824, 180, '#5a3a24', '#e8f0ff');
    smoke(s, 1226, 690);
    forest(s, 257, 880, 9, 220, '#0e2430', '#e0ecff', 0, 560);
    forest(s, 258, 880, 5, 200, '#0e2430', '#e0ecff', 1320, W);
    s.layer();
    // A moose.
    s.oval(760, 790, 70, 40, '#140c0a').line([720, 810, 716, 876], '#140c0a', 14).line([800, 810, 804, 876], '#140c0a', 14).line([744, 812, 746, 870], '#140c0a', 12).line([780, 812, 782, 870], '#140c0a', 12).poly([806, 770, 846, 724, 884, 740, 866, 766, 830, 786], '#140c0a').line([848, 728, 836, 696, 808, 690, 800, 668], '#140c0a', 10).line([836, 696, 846, 668], '#140c0a', 8).line([864, 732, 890, 700, 922, 698, 926, 674], '#140c0a', 10);
    particles(s, 259, 'fall', 90, ['#ffffff'], 6, 22);
  }),
  // Yellowstone
  place('#8fe06a', '#ffcf3d', (s, when) => {
    hour(s, when, ['#1a4a7a', '#6ab0d0', '#e8f0c0'], 261);
    clouds(s, 262, 5, '#ffffff', 80, 0.5);
    mountains(s, 263, 500, 220, '#4a6a88', 4, '#f4f8ff');
    forest(s, 264, 540, 40, 110, '#2a5a3a');
    ground(s, 550, '#c8b078');
    s.layer();
    for (const [rx, ry, color] of [[420, 130, '#e07a20'], [350, 108, '#f0c030'], [270, 84, '#5ac86a'], [190, 60, '#20b8d8'], [100, 32, '#1458a8']] as const) s.oval(520, 760, rx, ry, color);
    smoke(s, 520, 750, '#ffffff');
    // Old Faithful.
    s.layer().oval(1180, 640, 150, 34, '#e8dcc0').poly([1130, 640, 1162, 590, 1200, 590, 1232, 640], '#d8c8a0');
    s.layer({ kind: 'bob', by: 22, dur: 2.4 });
    s.poly([1168, 594, 1150, 300, 1180, 190, 1212, 300, 1194, 594], '#eaf8ff', 0.85, 60);
    for (let i = 0; i < 22; i++) s.circle(1180 + Math.sin(i * 2.3) * (20 + i * 4), 210 + i * 12, 16 - i * 0.4, '#ffffff', 0.5);
    s.layer();
    s.oval(1330, 800, 110, 66, '#3a2214').circle(1420, 790, 46, '#2a180c').circle(1270, 760, 56, '#3a2214').line([1400, 750, 1384, 728], '#e8dcc0', 10).line([1448, 756, 1466, 736], '#e8dcc0', 10);
    for (const x of [1280, 1320, 1370, 1400]) s.line([x, 840, x, 892], '#2a180c', 18);
    particles(s, 265, 'rise', 30, ['#ffffff'], 6, 26);
  }),
  // Philadelphia
  place('#e8c15a', '#e3233b', (s, when) => {
    hour(s, when, ['#1c2c60', '#5a70a8', '#f0c8a0'], 271);
    clouds(s, 272, 4, '#f4ecdc', 90, 0.4);
    city(s, 273, 600, '#34406a', '#ffe0a0', 180);
    // Independence Hall.
    s.layer();
    s.rect(420, 440, 760, 260, '#9a4a34').rect(400, 424, 800, 20, '#e8dcc0');
    for (let x = 450; x < 1150; x += 70) for (const y of [476, 560]) s.rect(x, y, 36, 54, '#e8dcc0').rect(x + 6, y + 6, 24, 42, '#ffd890', 0.95, 8);
    s.rect(730, 260, 140, 200, '#a85640').rect(716, 252, 168, 16, '#e8dcc0').rect(752, 176, 96, 80, '#e8dcc0').rect(774, 120, 52, 60, '#f4ecd8').poly([770, 122, 800, 50, 830, 122], '#4a7a70').line([800, 52, 800, 20], '#e8c15a', 6);
    s.circle(800, 312, 34, '#f4ecd8').line([800, 312, 800, 290], '#2a1a14', 5).line([800, 312, 816, 320], '#2a1a14', 5);
    s.rect(772, 610, 56, 90, '#3a2014');
    ground(s, 700, '#3c4a3a');
    s.layer().poly([760, 700, 840, 700, 960, 900, 640, 900], '#b8a080');
    flag(s, 250, 420, 1.2);
    flag(s, 1340, 420, 1.2);
    // The bell.
    s.layer({ kind: 'sway', deg: 8, at: [800, 726], dur: 3 });
    s.poly([770, 736, 830, 736, 846, 790, 850, 834, 876, 856, 724, 856, 750, 834, 754, 790], '#b0782a', 1, 30).line([798, 740, 786, 780, 800, 800, 794, 852], '#3a2408', 6).circle(800, 866, 13, '#7a5018').line([740, 732, 860, 732], '#5a3a18', 18);
  }),
  // New Orleans
  place('#c07bff', '#3ddc84', (s, when) => {
    s.sky = when === 2 ? ['#2a1448', '#7a3a70', '#f09868'] : ['#0c0624', '#24104a', '#4a2468'];
    stars(s, 281, 50);
    moon(s, 800, 150, 66);
    s.layer();
    const walls = ['#8a3a5a', '#2a6a6a', '#8a6a2a', '#4a3a8a', '#2a5a3a'];
    for (let i = 0; i < 5; i++) {
      if (i === 2) continue;
      const x = i * 330 - 20;
      s.rect(x, 250, 320, 500, walls[i]!).rect(x - 8, 240, 336, 20, '#1c1024');
      for (let wx = x + 30; wx < x + 280; wx += 88) for (const y of [290, 460]) s.rect(wx, y, 50, 100, '#1c1024').rect(wx + 7, y + 8, 36, 86, '#ffc86a', (wx + y) % 3 ? 0.95 : 0.35, 14);
      // Iron balconies.
      for (const y of [410, 580]) {
        s.line([x, y, x + 320, y], '#0c0810', 9).line([x, y - 46, x + 320, y - 46], '#0c0810', 6);
        for (let bx = x + 8; bx < x + 320; bx += 22) s.line([bx, y - 46, bx, y], '#0c0810', 4);
        for (let bx = x + 18; bx < x + 320; bx += 64) s.circle(bx, y - 48, 16, '#2a8a4a');
      }
      s.line([x + 6, 410, x + 6, 750], '#0c0810', 10);
    }
    s.layer();
    s.rect(660, 420, 300, 330, '#241838').poly([660, 420, 810, 290, 960, 420], '#3a2858').line([810, 290, 810, 230], '#c8b060', 8).circle(810, 400, 36, '#ffd890', 1, 40);
    ground(s, 748, '#1c1428');
    s.layer();
    for (let row = 0; row < 5; row++) for (let x = (row % 2) * 30; x < W; x += 62) s.oval(x, 768 + row * 30, 27, 11, '#2c2240');
    for (const x of [420, 1200]) {
      s.line([x, 790, x, 540], '#100a14', 14).rect(x - 24, 500, 48, 46, '#100a14');
      flame(s, x, 540, 13);
    }
    // Beads and notes.
    particles(s, 282, 'fall', 50, ['#c07bff', '#3ddc84', '#ffd23f'], 7, 20);
  }),
  // Vegas
  place('#ff3db8', '#ffd23f', (s, when) => {
    s.sky = when === 2 ? ['#1c0c40', '#6a2868', '#f07868'] : ['#06041a', '#180a3c', '#3c145a'];
    stars(s, 291, 60);
    mountains(s, 292, 560, 120, '#1c0c34', 6);
    city(s, 293, 640, '#1c1040', '#ff7ae0', 300);
    s.layer();
    // Pyramid with its beam.
    s.poly([90, 660, 300, 400, 510, 660], '#24184a').line([90, 660, 300, 400, 510, 660], '#5ad8ff', 6, 1, 14);
    beam(s, 300, 400, 300, 0, 60, '#c8f0ff', 0.2);
    ground(s, 650, '#140a28');
    s.layer();
    s.poly([740, 650, 860, 650, 1140, 900, 460, 900], '#241438');
    for (let i = 0; i < 8; i++) s.line([800, 670 + i * 30, 800, 682 + i * 32], '#ffd23f', 5);
    // The welcome sign.
    s.line([1240, 820, 1240, 470], '#c8c8d8', 14).line([1390, 820, 1390, 470], '#c8c8d8', 14);
    s.poly([1150, 350, 1250, 290, 1380, 290, 1480, 350, 1380, 470, 1250, 470], '#f4f0ff').line([1150, 350, 1250, 290, 1380, 290, 1480, 350, 1380, 470, 1250, 470, 1150, 350], '#ff3db8', 12, 1, 22);
    s.line([1220, 360, 1410, 360], '#c8142e', 16).line([1250, 404, 1380, 404], '#1b2f6e', 20);
    s.layer({ kind: 'twinkle', dur: 0.8 });
    for (let i = 0; i < 16; i++) s.circle(1178 + i * 18.4, 290 + Math.abs(i - 7.5) * 4 - 16, 7, i % 2 ? '#ffd23f' : '#ffffff', 1, 14);
    s.layer({ kind: 'flicker', dur: 1.4 });
    s.poly([1315, 190, 1328, 232, 1372, 236, 1338, 262, 1350, 304, 1315, 280, 1280, 304, 1292, 262, 1258, 236, 1302, 232], '#ffd23f', 1, 60);
    firework(s, 640, 190, 90, '#ff3db8', 2.4);
    firework(s, 940, 120, 70, '#5ad8ff', 3.1);
  }),
  // Capitol Hill
  place('#e3233b', '#8fb8ff', (s, when) => {
    hour(s, when, ['#0c1844', '#22387a', '#7a78b0'], 301);
    stars(s, 302, 40, '#ffffff', 260);
    city(s, 303, 660, '#1c2450', '#ffe0a0', 110);
    s.layer();
    s.rect(380, 560, 840, 130, '#c8ccdc').rect(360, 544, 880, 20, '#e8ecf8');
    for (let x = 400; x < 1200; x += 46) s.rect(x, 572, 16, 110, '#e8ecf8').rect(x + 20, 580, 18, 96, '#5a648a');
    s.rect(640, 450, 320, 100, '#d8dcea');
    for (let x = 656; x < 950; x += 36) s.rect(x, 456, 13, 90, '#f4f6ff');
    s.rect(622, 434, 356, 20, '#e8ecf8');
    // The dome.
    s.poly([660, 434, 668, 350, 700, 286, 750, 244, 800, 230, 850, 244, 900, 286, 932, 350, 940, 434], '#d8dcea', 1, 30);
    for (const x of [-90, -46, 0, 46, 90]) s.line([800 + x, 432, 800 + x * 0.45, 244], '#98a0c0', 6);
    s.rect(776, 178, 48, 58, '#e8ecf8').poly([772, 180, 800, 148, 828, 180], '#d8dcea').line([800, 150, 800, 112], '#c8b060', 7);
    s.layer().poly([690, 690, 910, 690, 1010, 760, 590, 760], '#b0b4c8');
    water(s, 304, 760, '#101c44', '#aab8e8', 800);
    flag(s, 200, 430, 1.25);
    flag(s, 1330, 430, 1.25);
    firework(s, 320, 210, 100, '#ff4a5a', 2.3);
    firework(s, 1280, 170, 120, '#ffffff', 3.2);
    firework(s, 1060, 300, 70, '#5a9aff', 2.7);
    particles(s, 305, 'fall', 40, ['#ff4a5a', '#ffffff', '#5a9aff'], 6, 26);
  }),
];

// ---- magic -------------------------------------------------------------------------------------

/** A robed figure with a staff, seen from behind. */
function walker(s: Scene, x: number, y: number, k: number, robe: string, light: string): void {
  s.layer();
  s.poly([x - 40 * k, y, x - 20 * k, y - 90 * k, x + 20 * k, y - 90 * k, x + 48 * k, y], robe);
  s.circle(x, y - 104 * k, 17 * k, robe).poly([x - 20 * k, y - 100 * k, x, y - 134 * k, x + 20 * k, y - 100 * k], robe);
  s.line([x + 44 * k, y - 4 * k, x + 54 * k, y - 140 * k], '#3a2418', 7 * k);
  s.layer({ kind: 'flicker', dur: 2 });
  s.circle(x + 55 * k, y - 152 * k, 13 * k, light, 1, 60 * k);
}

const MAGIC: readonly Place[] = [
  // Academy
  place('#8fd0ff', '#f8e7a0', (s, when) => {
    hour(s, when, ['#1a2460', '#4a68a8', '#c8b0d0'], 311);
    clouds(s, 312, 6, '#e8e0f8', 100, 0.4);
    water(s, 313, 700, '#24406a', '#d8e8ff', 800);
    // Spires floating on rock.
    s.layer({ kind: 'bob', by: 14, dur: 9 });
    s.poly([520, 560, 1080, 560, 940, 650, 860, 720, 800, 680, 720, 730, 640, 640], '#4a3a58');
    s.rect(560, 440, 480, 124, '#d8d0e8');
    for (let i = 0; i < 9; i++) s.rect(584 + i * 50, 470, 22, 60, '#8ad8ff', 1, 12);
    for (const [x, h, w] of [[590, 200, 54], [700, 290, 62], [800, 390, 90], [900, 270, 62], [1010, 210, 54]] as const) tower(s, x, 450, w, h * 0.75, '#e0d8f0', '#3a58a8', '#8ad8ff');
    s.layer({ kind: 'bob', by: -18, dur: 7 });
    s.poly([180, 420, 340, 420, 290, 480, 240, 520, 200, 470], '#4a3a58');
    tower(s, 260, 424, 56, 130, '#e0d8f0', '#3a58a8', '#8ad8ff');
    s.poly([1260, 340, 1400, 340, 1360, 392, 1310, 424, 1280, 380], '#4a3a58');
    tower(s, 1330, 344, 46, 110, '#e0d8f0', '#3a58a8', '#8ad8ff');
    circleOfPower(s, 800, 180, 190, 56, '#f8e7a0', 314);
    walker(s, 190, 880, 1.2, '#14143a', '#8ad8ff');
    ground(s, 868, '#181440');
    particles(s, 315, 'rise', 60, ['#c8f0ff'], 5, 26);
  }),
  // Swamp
  place('#9aff5a', '#c07bff', (s, when) => {
    s.sky = when === 2 ? ['#181428', '#4a3458', '#a8785a'] : ['#040a0c', '#101c20', '#2a3a2c'];
    moon(s, 1150, 170, 90, '#d8f0b8');
    clouds(s, 321, 5, '#3a4a40', 140, 0.6);
    mountains(s, 322, 560, 90, '#142420', 8);
    water(s, 323, 620, '#0c1c18', '#7ab868', 1150);
    const dead = (x: number, y: number, k: number, color: string): void => {
      s.line([x, y, x - 12 * k, y - 140 * k, x + 8 * k, y - 250 * k, x - 6 * k, y - 330 * k], color, 26 * k);
      s.line([x - 8 * k, y - 150 * k, x - 90 * k, y - 230 * k, x - 100 * k, y - 290 * k], color, 13 * k).line([x - 74 * k, y - 215 * k, x - 140 * k, y - 224 * k], color, 8 * k);
      s.line([x + 6 * k, y - 230 * k, x + 80 * k, y - 290 * k, x + 130 * k, y - 282 * k], color, 12 * k).line([x + 74 * k, y - 285 * k, x + 80 * k, y - 340 * k], color, 7 * k);
    };
    s.layer();
    for (const [x, k] of [[520, 0.7], [860, 0.55], [1380, 0.8]] as const) dead(x, 660, k, '#0e1a16');
    s.layer({ kind: 'drift', by: 130, dur: 22 });
    for (let i = 0; i < 6; i++) s.oval(i * 320, 650 + (i % 2) * 40, 240, 34, '#8ab89a', 0.18);
    s.layer();
    dead(170, 880, 1.45, '#050c0a');
    dead(1510, 890, 1.2, '#050c0a');
    s.oval(400, 830, 150, 30, '#0a140c').oval(1080, 860, 190, 34, '#0a140c');
    s.circle(1060, 828, 30, '#c8c0a0').circle(1050, 824, 8, '#101810').circle(1072, 824, 8, '#101810');
    s.layer({ kind: 'bob', by: -30, dur: 5 });
    for (const [x, y] of [[360, 640], [700, 720], [980, 600], [1260, 700]] as const) s.circle(x, y, 12, '#b0ff6a', 1, 80);
    particles(s, 324, 'rise', 70, ['#9aff5a'], 4, 28);
  }),
  // Island
  place('#3ae0ff', '#ffe0a0', (s, when) => {
    hour(s, when, ['#0c3a7a', '#2a80c0', '#a8e8e8'], 331);
    if (when === 0) sun(s, 800, 330, 80, '#fff4c0');
    clouds(s, 332, 6, '#ffffff', 90, 0.55);
    water(s, 333, 500, '#0c5a90', '#c8f4ff', 800);
    s.layer();
    s.poly([330, 560, 460, 500, 560, 430, 640, 450, 720, 390, 800, 500, 940, 560], '#2a4a50');
    tower(s, 690, 420, 40, 150, '#d8e8f0', '#2a6ab0', '#8ae8ff');
    s.poly([1100, 540, 1190, 480, 1260, 500, 1350, 540], '#3a5a60');
    s.layer();
    // A great wave on the left.
    s.poly([-40, 900, -40, 500, 90, 420, 220, 410, 300, 470, 300, 540, 250, 500, 190, 500, 170, 560, 220, 660, 420, 740, 620, 900], '#1a80b8');
    s.line([-40, 500, 90, 420, 220, 410, 300, 470, 300, 540], '#eaffff', 16);
    for (let i = 0; i < 12; i++) s.circle(270 + Math.sin(i * 2.2) * 50, 500 + i * 6, 6 + (i % 3) * 3, '#eaffff', 0.85);
    s.layer();
    s.oval(1330, 880, 400, 130, '#e8d0a0');
    s.line([1360, 830, 1340, 700, 1290, 600], '#7a5430', 24);
    for (const [dx, dy] of [[-170, 30], [-130, -60], [0, -100], [130, -50], [160, 50]] as const) s.poly([1290, 600, 1290 + dx * 0.55, 600 + dy * 0.9 - 24, 1290 + dx, 600 + dy, 1290 + dx * 0.55, 600 + dy * 0.6 + 6], '#1c8a58');
    s.layer({ kind: 'bob', by: 10, dur: 4.5 });
    s.poly([960, 660, 1080, 660, 1054, 694, 984, 694], '#4a2c18').line([1020, 660, 1020, 560], '#4a2c18', 6).poly([1026, 566, 1090, 640, 1026, 648], '#f4f0e0');
    s.layer({ kind: 'fly', by: [500, -30], dur: 28 });
    for (let i = 0; i < 4; i++) bird(s, 480 + i * 80, 170 + (i % 2) * 34, 0.9, '#ffffff');
  }),
  // Mountain
  place('#ff5a3a', '#ffb04a', (s, when) => {
    s.sky = when === 2 ? ['#2a1030', '#a83a40', '#ffb060'] : ['#14060c', '#48101a', '#a83418'];
    clouds(s, 341, 5, '#2a1014', 60, 0.75);
    mountains(s, 342, 560, 230, '#4a1820', 5);
    // The volcano.
    s.layer();
    s.poly([420, 720, 720, 260, 880, 260, 1180, 720], '#2a1014').poly([880, 260, 1180, 720, 960, 720], '#1c0a0e');
    s.layer({ kind: 'flicker', dur: 2.2 });
    s.oval(800, 260, 80, 18, '#ffb02a', 1, 160);
    s.line([780, 270, 750, 380, 790, 470, 720, 600, 700, 720], '#ff6a1a', 18, 1, 18).line([830, 270, 870, 400, 850, 500, 930, 640], '#ff6a1a', 12, 1, 14).line([786, 300, 760, 380, 786, 460], '#ffd04a', 7);
    smoke(s, 800, 230, '#5a3a40');
    s.layer();
    ground(s, 712, '#1c080a');
    s.layer({ kind: 'flicker', dur: 3 });
    s.poly([-40, 790, 260, 770, 480, 820, 760, 786, 1010, 840, 1340, 790, 1640, 820, 1640, 880, 1300, 850, 1000, 890, 720, 840, 440, 880, 200, 830, -40, 860], '#ff5a12', 1, 30);
    s.line([-40, 826, 260, 802, 480, 850, 760, 816, 1010, 866, 1340, 822, 1640, 850], '#ffd04a', 9);
    s.layer();
    for (const [x, h] of [[90, 300], [200, 180], [1420, 230], [1540, 340]] as const) s.poly([x - 90, 900, x - 20, 900 - h, x + 16, 900 - h * 0.7, x + 90, 900], '#0e0406');
    dragon(s, 360, 190, 0.8, '#0e0406');
    particles(s, 343, 'rise', 110, ['#ff8a2a'], 6, 14);
  }),
  // Forest
  place('#4fd66a', '#c8f08a', (s, when) => {
    hour(s, when, ['#0c3028', '#2a7050', '#c8e890'], 351);
    sun(s, 800, 330, 90, '#f0ffc0');
    forest(s, 352, 620, 30, 230, '#2a6a48');
    forest(s, 353, 690, 18, 300, '#1a4a34');
    for (const x of [500, 800, 1100]) beam(s, x, 0, x + 80, 800, 110, '#f8ffc8', 0.1);
    ground(s, 700, '#163820');
    s.layer();
    s.poly([750, 700, 830, 700, 1010, 900, 640, 900], '#6a7a48');
    // Two giant trunks framing the view, and their crowns.
    for (const [x, way] of [[150, 1], [1450, -1]] as const) {
      s.poly([x - 110, 900, x - 50, 640, x - 66, 120, x + 66, 120, x + 50, 640, x + 130, 900, x + 30, 850, x, 900, x - 40, 846], '#2a1a10');
      s.line([x, 420, x + way * 190, 250, x + way * 300, 270], '#2a1a10', 30);
      for (let i = 0; i < 6; i++) s.line([x - 40 + i * 17, 160 + i * 30, x - 46 + i * 17, 560 + (i % 3) * 60], '#4a3018', 6, 0.7);
    }
    s.layer({ kind: 'bob', by: 8, dur: 8 });
    const rand = seeded(354);
    for (let i = 0; i < 80; i++) {
      const side = i % 2 ? rand() * 520 : W - rand() * 520;
      s.circle(side, rand() * 170, 40 + rand() * 50, mix('#2a8a40', '#06200c', rand()));
    }
    s.layer();
    s.circle(560, 820, 26, '#e04a3a').rect(552, 830, 16, 36, '#f4ecd8').circle(610, 846, 16, '#e04a3a').rect(605, 852, 10, 22, '#f4ecd8');
    walker(s, 800, 790, 0.7, '#0c2414', '#c8ff8a');
    particles(s, 355, 'rise', 90, ['#e8ff8a'], 5, 30);
  }),
  // Plains
  place('#f8e7a0', '#ffffff', (s, when) => {
    hour(s, when, ['#3a6ab8', '#8ab8e8', '#fff0c0'], 361);
    sun(s, 800, 300, 110, '#fffae0');
    s.layer({ kind: 'sway', deg: 40, at: [800, 300], dur: 40 });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      s.poly([800, 300, 800 + Math.cos(a - 0.05) * 900, 300 + Math.sin(a - 0.05) * 900, 800 + Math.cos(a + 0.05) * 900, 300 + Math.sin(a + 0.05) * 900], '#fff8d0', 0.13);
    }
    clouds(s, 362, 7, '#ffffff', 150, 0.6);
    hills(s, 363, 600, 90, '#a8b070');
    s.layer();
    // A white citadel on the rise.
    s.rect(1050, 440, 260, 130, '#f4ecd8');
    tower(s, 1070, 560, 56, 180, '#fff8e8', '#d8a83a');
    tower(s, 1180, 500, 80, 210, '#fff8e8', '#d8a83a');
    tower(s, 1290, 560, 56, 180, '#fff8e8', '#d8a83a');
    hills(s, 364, 690, 56, '#d8b85a');
    hills(s, 365, 790, 40, '#b8923a');
    s.layer({ kind: 'drift', by: 16, dur: 4 });
    const rand = seeded(366);
    for (let i = 0; i < 180; i++) {
      const x = rand() * W;
      const y = 760 + rand() * 150;
      s.line([x, y, x + 8, y - 40 - rand() * 40], '#e8cc70', 4, 0.85);
      s.oval(x + 9, y - 66 - rand() * 14, 5, 13, '#f8e090', 0.9);
    }
    walker(s, 290, 800, 1, '#7a6a48', '#fff8c0');
    s.layer({ kind: 'fly', by: [420, -40], dur: 30 });
    for (let i = 0; i < 5; i++) bird(s, 420 + i * 66, 200 + (i % 3) * 26, 0.8, '#4a5a78');
  }),
  // Phyrexia
  place('#ff3a3a', '#d8d0c0', (s, when) => {
    s.sky = when === 2 ? ['#1c1014', '#6a2a20', '#c87a40'] : ['#060404', '#201410', '#4a2014'];
    s.layer();
    s.circle(800, 250, 130, '#e82a1a', 1, 220).oval(800, 250, 24, 118, '#140404').circle(778, 206, 14, '#ffb0a0', 0.8);
    s.layer({ kind: 'sway', deg: 360, at: [800, 250], dur: 90 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      s.line([800 + Math.cos(a) * 165, 250 + Math.sin(a) * 165, 800 + Math.cos(a + 0.16) * 245, 250 + Math.sin(a + 0.16) * 245], '#c8c0b0', 12, 0.7);
    }
    s.arc(800, 250, 170, 170, 0, Math.PI * 2, '#c8c0b0', 7, 0.6);
    const spire = (x: number, h: number, w: number, color: string): void => {
      s.poly([x - w, 900, x - w * 0.4, 900 - h * 0.55, x - w * 0.6, 900 - h * 0.62, x, 900 - h, x + w * 0.16, 900 - h * 0.7, x + w * 0.6, 900 - h * 0.6, x + w * 0.35, 900 - h * 0.5, x + w, 900], color);
      for (let k = 1; k < 6; k++) s.line([x - w * (1 - k * 0.14), 900 - h * k * 0.11, x + w * (1 - k * 0.14), 900 - h * k * 0.11 - 12], '#d8d0c0', 4, 0.45);
      s.circle(x, 900 - h * 0.45, 9, '#ff3a1a', 1, 40);
    };
    s.layer();
    for (const [x, h] of [[320, 430], [620, 320], [1000, 340], [1300, 450]] as const) spire(x, h, 90, '#241a18');
    water(s, 371, 780, '#140808', '#e83a1a', 800);
    s.layer();
    for (const [x, h] of [[90, 640], [220, 380], [1420, 420], [1540, 660]] as const) spire(x, h, 110, '#0c0808');
    s.layer();
    for (const x of [430, 1170]) s.line([x, -20, x + 40, 260, x - 20, 500, x + 10, 640], '#1c1410', 16).line([x, -20, x + 40, 260, x - 20, 500, x + 10, 640], '#c8c0b0', 3, 0.4);
    particles(s, 372, 'rise', 60, ['#ff5a3a'], 5, 24);
  }),
  // Zendikar
  place('#2ee6d6', '#ff8a4a', (s, when) => {
    hour(s, when, ['#14406a', '#3a98a0', '#f0d090'], 381);
    clouds(s, 382, 6, '#ffffff', 120, 0.4);
    mountains(s, 383, 700, 160, '#3a6a70', 6);
    const island = (x: number, y: number, k: number, dur: number): void => {
      s.layer({ kind: 'bob', by: 20 * k, dur });
      s.poly([x - 140 * k, y, x - 100 * k, y - 20 * k, x + 90 * k, y - 26 * k, x + 140 * k, y + 4 * k, x + 70 * k, y + 60 * k, x + 36 * k, y + 160 * k, x - 6 * k, y + 80 * k, x - 66 * k, y + 110 * k], '#6a4a40');
      s.poly([x - 140 * k, y, x - 100 * k, y - 20 * k, x + 90 * k, y - 26 * k, x + 140 * k, y + 4 * k, x, y + 14 * k], '#4a9a50');
      for (let i = 0; i < 4; i++) pine(s, x - 80 * k + i * 50 * k, y - 10 * k, 60 * k, '#1c6a44');
      s.line([x + 60 * k, y + 12 * k, x + 66 * k, y + 190 * k], '#c8f8ff', 9 * k, 0.6);
    };
    island(260, 300, 1.2, 8);
    island(1330, 250, 1, 10);
    island(1040, 480, 0.6, 6);
    island(520, 520, 0.5, 7);
    // Hedrons.
    const hedron = (x: number, y: number, h: number, tilt: number, dur: number): void => {
      s.layer({ kind: 'sway', deg: 4, at: [x, y], dur });
      const c = Math.cos(tilt);
      const n = Math.sin(tilt);
      const at = (u: number, v: number): Pt => [x + u * c - v * n, y + u * n + v * c];
      s.poly([at(0, -h), at(h * 0.3, 0), at(0, h), at(-h * 0.3, 0)], '#8a948c', 1, h * 0.2);
      s.poly([at(0, -h), at(h * 0.3, 0), at(0, h)], '#626c68');
      s.line([at(0, -h * 0.6), at(h * 0.12, 0), at(0, h * 0.6), at(-h * 0.12, 0), at(0, -h * 0.6)], '#5affea', 5, 1, 14);
    };
    hedron(800, 270, 190, 0.18, 9);
    hedron(580, 200, 70, -0.5, 6);
    hedron(1110, 160, 56, 0.7, 7);
    ground(s, 800, '#2a4a3a');
    hills(s, 384, 850, 46, '#1c3428');
    walker(s, 800, 830, 0.9, '#10201c', '#5affea');
    particles(s, 385, 'rise', 50, ['#8affea'], 5, 30);
  }),
  // Ravnica
  place('#ffb04a', '#8a9aff', (s, when) => {
    hour(s, when, ['#141a38', '#3a3a68', '#b87a70'], 391);
    clouds(s, 392, 6, '#6a6a98', 70, 0.55);
    const spires = (seed: number, base: number, color: string, glass: string, tall: number): void => {
      const rand = seeded(seed);
      s.layer();
      for (let x = -20; x < W + 40; x += 66 + rand() * 70) {
        const w = 46 + rand() * 60;
        const h = tall * (0.35 + rand() * 0.65);
        s.rect(x - w / 2, base - h, w, h + 300, color);
        if (rand() > 0.35) s.poly([x - w * 0.6, base - h, x, base - h - w * (1 + rand()), x + w * 0.6, base - h], color).line([x, base - h - w, x, base - h - w * 2], color, 5);
        else s.oval(x, base - h, w / 2, w * 0.62, color);
        for (let y = base - h + 18; y < base; y += 46) if (rand() > 0.45) s.rect(x - 6, y, 12, 24, glass, 0.95, 8).circle(x, y, 6, glass);
      }
    };
    spires(393, 560, '#3a3660', '#ffd890', 280);
    spires(394, 690, '#272448', '#ffb04a', 260);
    s.layer();
    // A great round window and a bridge.
    s.rect(660, 300, 280, 500, '#1c1a36').poly([640, 302, 800, 130, 960, 302], '#1c1a36').line([800, 134, 800, 60], '#c8a860', 7);
    s.circle(800, 420, 92, '#ffc86a', 1, 90);
    for (let i = 0; i < 8; i++) s.line([800, 420, 800 + Math.cos(i * 0.785) * 92, 420 + Math.sin(i * 0.785) * 92], '#1c1a36', 8);
    s.arc(800, 420, 52, 52, 0, Math.PI * 2, '#1c1a36', 8);
    ground(s, 780, '#14122a');
    s.layer().rect(-40, 720, W + 80, 46, '#201c3c');
    for (let x = 60; x < W; x += 260) s.arc(x, 850, 100, 90, Math.PI, Math.PI * 2, '#201c3c', 30);
    for (const x of [300, 560, 1040, 1300]) {
      s.line([x, 720, x, 640], '#0c0a18', 9);
      flame(s, x, 640, 10);
    }
    spires(395, 960, '#0e0c20', '#8a9aff', 160);
    s.layer({ kind: 'fly', by: [700, -50], dur: 34 });
    s.poly([700, 220, 660, 196, 620, 206, 646, 222, 690, 232, 730, 222, 776, 206, 736, 196], '#0c0a18');
    particles(s, 396, 'fall', 70, ['#aab8ff'], 3, 9);
  }),
  // The Void
  place('#9d8bff', '#5ee7ff', (s, when) => {
    s.sky = when === 2 ? ['#12041c', '#4a1a58', '#c0607a'] : when === 1 ? ['#000004', '#0a0420', '#1c0a3a'] : ['#02010c', '#140a34', '#34105a'];
    stars(s, 401, 160, '#ffffff', 900);
    s.layer({ kind: 'drift', by: 80, dur: 30 });
    for (const [x, y, rx, color] of [[300, 260, 320, '#7a2ac8'], [1240, 620, 380, '#1a7ac8'], [860, 180, 260, '#c82a8a']] as const) for (let k = 1; k <= 4; k++) s.oval(x + k * 14, y - k * 8, (rx * k) / 4, (rx * k) / 9, color, 0.14);
    // The rift.
    s.layer({ kind: 'sway', deg: 360, at: [800, 400], dur: 70 });
    for (let arm = 0; arm < 3; arm++) {
      const pts: Pt[] = Array.from({ length: 40 }, (_, i): Pt => {
        const a = arm * 2.09 + i * 0.16;
        const r = 40 + i * 8;
        return [800 + Math.cos(a) * r, 400 + Math.sin(a) * r];
      });
      s.line(pts, ['#9d8bff', '#5ee7ff', '#ff6ad0'][arm]!, 14, 0.75).line(pts.slice(0, 22), '#ffffff', 5, 0.8);
    }
    s.layer({ kind: 'flicker', dur: 3 });
    s.circle(800, 400, 66, '#ffffff', 1, 180).circle(800, 400, 42, '#06020f');
    const rock = (x: number, y: number, k: number, dur: number): void => {
      s.layer({ kind: 'bob', by: 24, dur });
      s.poly([x - 90 * k, y, x - 30 * k, y - 34 * k, x + 70 * k, y - 20 * k, x + 100 * k, y + 8 * k, x + 30 * k, y + 80 * k, x - 16 * k, y + 40 * k, x - 56 * k, y + 56 * k], '#2a1c48');
      s.line([x - 90 * k, y, x - 30 * k, y - 34 * k, x + 70 * k, y - 20 * k, x + 100 * k, y + 8 * k], '#9d8bff', 5 * k, 0.9);
    };
    rock(240, 620, 1.3, 8);
    rock(1390, 300, 0.9, 6);
    rock(1150, 760, 1.6, 10);
    rock(520, 160, 0.5, 5);
    crystal(s, 240, 590, 150, '#5ee7ff');
    crystal(s, 1150, 726, 190, '#ff6ad0');
    circleOfPower(s, 800, 790, 280, 76, '#9d8bff', 402);
    walker(s, 800, 806, 1.1, '#0c0820', '#5ee7ff');
    particles(s, 403, 'rise', 90, ['#c8b8ff'], 4, 26);
  }),
];

export const PLACES: Record<SetTheme, readonly Place[]> = { hoops: HOOPS, scrolls: SCROLLS, usa: USA, magic: MAGIC };
export { ball, dragon, eagle, crystal, H, W };
