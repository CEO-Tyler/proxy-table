// Public entry point of @proxytable/shared.
export type { Card, Printing } from './types.js';
export { parseCardDatabase } from './cockatriceXml.js';
export { customImageCandidates, imageFileName } from './imagePaths.js';
export type { Color, CostSymbol } from './manaCost.js';
export { parseManaCost } from './manaCost.js';
export type { ManaChoice, SourceProfile } from './manaSources.js';
export { parseManaSource } from './manaSources.js';
export type { CastVerdict, PayInput } from './affordability.js';
export { evaluateCast } from './affordability.js';
export type { DeckEntry, DeckList, DeckZone } from './deck.js';
export { buildNameIndex, parseCod, resolveDeck } from './deck.js';
export type {
  CardRef,
  CardView,
  ClientMsg,
  GameSettings,
  Phase,
  PlayerSummary,
  PlayerView,
  PublicZone,
  RoomSummary,
  ServerMsg,
  TurnInfo,
  Zone,
} from './protocol.js';
export { DEFAULT_SETTINGS, LIMITS, PHASES, PUBLIC_ZONES, ROOM_GONE, ZONES } from './protocol.js';
export type {
  AbilityConfidence,
  AnyClientMsg,
  AnyServerMsg,
  DeckRefs,
  Reading,
  RoomMode,
  RulesCard,
  RulesCardReport,
  RulesClientMsg,
  RulesSeatSummary,
  RulesServerMsg,
} from './rulesProtocol.js';
export { RULES_LIMITS, RULES_PROTOCOL_VERSION } from './rulesProtocol.js';
export { colorIdentityOf } from './colorIdentity.js';
export type { Playmat, PlaymatFit, PlaymatPreset } from './playmat.js';
export { isPlaymatImage, parsePlaymat, PLAYMAT_LIMITS, PLAYMAT_PRESETS } from './playmat.js';
