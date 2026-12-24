// The soundboard: names, prices and pictures. What each one sounds like is in ../sound/recipes.ts,
// computed when first played: no files, nothing borrowed.
import { retier } from '../../cosmetics/rarity.js';
import type { Rarity } from '../types.js';
import { PACK_SOUNDS } from './soundPack.js';

export interface Sound {
  id: string;
  name: string;
  rarity: Rarity;
  blurb: string;
  icon: string;
}

function sound(id: string, name: string, icon: string, rarity: Rarity, blurb: string): Sound {
  return { id: `sound-${id}`, name, icon, rarity, blurb };
}

const BASE: readonly Sound[] = [
  sound('airhorn', 'Air Horn', '📢', 'epic', 'BWA BWA BWAAA.'),
  sound('buzzer', 'Shot Clock', '🚨', 'common', 'Violation.'),
  sound('swish', 'Swish', '🏀', 'common', 'Nothing but net.'),
  sound('brick', 'Brick', '🧱', 'common', 'Clank off the iron.'),
  sound('dribble', 'Dribble', '⛹️', 'common', 'Bounce, bounce, bounce.'),
  sound('whistle', 'Ref Whistle', '😗', 'common', 'Foul!'),
  sound('cheer', 'Home Crowd', '🙌', 'rare', 'The building goes off.'),
  sound('boo', 'Boo Birds', '👎', 'common', 'They did not like that.'),
  sound('organ', 'Arena Organ', '🎹', 'rare', 'Da-da-da-DA-da-DA!'),
  sound('charge', 'Charge!', '🎺', 'rare', 'Everybody now.'),
  sound('trombone', 'Sad Trombone', '😞', 'epic', 'Wah wah wah waaah.'),
  sound('drumroll', 'Drum Roll', '🥁', 'common', 'Wait for it...'),
  sound('rimshot', 'Ba Dum Tss', '😏', 'rare', 'For your best material.'),
  sound('cricket', 'Crickets', '🦗', 'rare', 'Tough crowd.'),
  sound('boing', 'Boing', '🤸', 'common', 'Spring loaded.'),
  sound('slide-up', 'Slide Whistle', '⤴️', 'common', 'Going up.'),
  sound('slide-down', 'Deflate', '⤵️', 'common', 'Going down.'),
  sound('coin', 'Cha-Ching', '🪙', 'rare', 'Secure the bag.'),
  sound('level-up', 'Level Up', '🆙', 'rare', 'You have grown.'),
  sound('game-over', 'Game Over', '💀', 'rare', 'Insert coin.'),
  sound('victory', 'Victory Fanfare', '🏆', 'legendary', 'The full parade.'),
  sound('explosion', 'Kaboom', '💥', 'epic', 'Big one.'),
  sound('laser', 'Pew Pew', '🔫', 'common', 'Space rules apply.'),
  sound('bruh', 'Bruh', '😐', 'epic', 'Deeply unimpressed.'),
  sound('oh-yeah', 'Power Chord', '🎸', 'epic', 'Turn it up.'),
  sound('bell', 'Fight Bell', '🔔', 'common', 'Round one.'),
  sound('heartbeat', 'Heartbeat', '💓', 'rare', 'Clutch time.'),
  sound('suspense', 'Dun Dun DUNNN', '😨', 'legendary', 'The plot thickens.'),
  sound('squeak', 'Sneaker Squeak', '👟', 'common', 'Hard cut.'),
  sound('mic-drop', 'Mic Drop', '🎤', 'legendary', 'Nothing left to say.'),
];

export const SOUNDS: readonly Sound[] = [...retier(BASE), ...PACK_SOUNDS];
