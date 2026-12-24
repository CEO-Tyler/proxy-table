// The crate opening: a strip of prizes runs past a marker and slows to a stop on yours.
import { playSound } from '../store/audio.js';

export interface Prize {
  name: string;
  tier: string;
  label: string;
  color: string;
  weight: number;
  picture: HTMLCanvasElement;
}

const TILE = 132;
const LENGTH = 70;
const LAND = 62;
const SPIN_MS = 6800;

function pick(prizes: readonly Prize[]): Prize {
  let at = Math.random() * prizes.reduce((n, p) => n + p.weight, 0);
  return prizes.find((p) => (at -= p.weight) < 0) ?? prizes[0]!;
}

let audio: AudioContext | null = null;
/** The click as a tile passes the marker. */
function tick(): void {
  audio ??= new AudioContext();
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = 'square';
  osc.frequency.value = 1500;
  gain.gain.setValueAtTime(0.07, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.03);
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + 0.035);
}

/** Runs one spin inside `host` and resolves with what it stopped on. */
export function spin(host: HTMLElement, prizes: readonly Prize[]): Promise<Prize> {
  const won = pick(prizes);
  const strip = document.createElement('div');
  strip.className = 'cr-strip';
  for (let i = 0; i < LENGTH; i++) {
    const prize = i === LAND ? won : pick(prizes);
    const tile = document.createElement('div');
    tile.className = 'cr-tile';
    tile.style.setProperty('--tier', prize.color);
    const picture = document.createElement('canvas');
    picture.width = prize.picture.width;
    picture.height = prize.picture.height;
    picture.getContext('2d')!.drawImage(prize.picture, 0, 0);
    const name = document.createElement('b');
    name.textContent = prize.name;
    tile.append(picture, name);
    strip.append(tile);
  }
  const marker = document.createElement('div');
  marker.className = 'cr-marker';
  host.replaceChildren(strip, marker);

  // Anywhere on the winning tile, so it does not always stop dead centre.
  const end = LAND * TILE + TILE * (0.12 + Math.random() * 0.76) - host.clientWidth / 2;
  const start = performance.now();
  let passed = -1;
  return new Promise((done) => {
    const step = (now: number): void => {
      const k = Math.min(1, (now - start) / SPIN_MS);
      const x = end * (1 - (1 - k) ** 4.5);
      strip.style.transform = `translateX(${-x}px)`;
      const under = Math.floor((x + host.clientWidth / 2) / TILE);
      if (under !== passed) {
        passed = under;
        tick();
      }
      if (k < 1 && strip.isConnected) requestAnimationFrame(step);
      else {
        strip.children[LAND]!.classList.add('won');
        playSound(won.tier === 'super-epic-legendary' || won.tier === 'legendary' ? 'sound-victory' : won.tier === 'epic' ? 'sound-level-up' : 'sound-coin');
        done(won);
      }
    };
    requestAnimationFrame(step);
  });
}
