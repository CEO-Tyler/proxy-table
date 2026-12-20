// The keyword table (CR 702): one entry per KeywordId, as data.
//
// Stage 1 item D owns this file. The table and the name lookup below are complete for what the
// contract asks (KeywordsModule); D adds the combat-facing data and helpers it needs (evasion,
// damage modifiers) here, next to the table.
import type { KeywordInfo, KeywordsModule } from './contracts.js';
import { KEYWORD_IDS } from './ir.js';
import type { KeywordId } from './ir.js';

const info = (id: KeywordId, name: string, cr: string, stage: 1 | 4, takes: KeywordInfo['takes'] = 'nothing'): KeywordInfo =>
  ({ id, name, cr, stage, takes });

export const KEYWORDS: KeywordsModule['KEYWORDS'] = {
  // Stage 1: enforced from data, no text reading.
  flying: info('flying', 'Flying', '702.9', 1),
  reach: info('reach', 'Reach', '702.17', 1),
  haste: info('haste', 'Haste', '702.10', 1),
  vigilance: info('vigilance', 'Vigilance', '702.20', 1),
  firstStrike: info('firstStrike', 'First strike', '702.7', 1),
  doubleStrike: info('doubleStrike', 'Double strike', '702.4', 1),
  deathtouch: info('deathtouch', 'Deathtouch', '702.2', 1),
  lifelink: info('lifelink', 'Lifelink', '702.15', 1),
  trample: info('trample', 'Trample', '702.19', 1),
  menace: info('menace', 'Menace', '702.111', 1),
  defender: info('defender', 'Defender', '702.3', 1),
  indestructible: info('indestructible', 'Indestructible', '702.12', 1),
  // Stage 4.
  hexproof: info('hexproof', 'Hexproof', '702.11', 4),
  shroud: info('shroud', 'Shroud', '702.18', 4),
  ward: info('ward', 'Ward', '702.21', 4, 'cost'),
  protection: info('protection', 'Protection', '702.16', 4, 'quality'),
  flash: info('flash', 'Flash', '702.8', 4),
  equip: info('equip', 'Equip', '702.6', 4, 'cost'),
  enchant: info('enchant', 'Enchant', '702.5', 4, 'quality'),
  partner: info('partner', 'Partner', '702.124', 4),
  partnerWith: info('partnerWith', 'Partner with', '702.124', 4, 'name'),
  prowess: info('prowess', 'Prowess', '702.108', 4),
  undying: info('undying', 'Undying', '702.93', 4),
  persist: info('persist', 'Persist', '702.79', 4),
  crew: info('crew', 'Crew', '702.122', 4, 'number'),
  cascade: info('cascade', 'Cascade', '702.85', 4),
};

const squash = (text: string): string => text.toLowerCase().replace(/[^a-z]/g, '');

export const keywordByName: KeywordsModule['keywordByName'] = (name) => {
  const want = squash(name);
  return KEYWORD_IDS.find((id) => squash(KEYWORDS[id].name) === want) ?? null;
};
