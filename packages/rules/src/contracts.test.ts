import { describe, expect, it } from 'vitest';
import * as answers from './answers.js';
import * as casting from './casting.js';
import * as characteristics from './characteristics.js';
import * as combat from './combat.js';
import * as commander from './commander.js';
import { MODULE_ITEM, notImplemented, PROMPT_OWNER, TASK_OWNER, type ModuleName, type Modules } from './contracts.js';
import * as costs from './costs.js';
import * as engine from './engine.js';
import * as fix from './fix.js';
import * as index from './index.js';
import { KEYWORD_IDS, STAGE1_KEYWORDS, STAGE4_KEYWORDS } from './ir.js';
import * as keywords from './keywords.js';
import * as layers from './layers.js';
import * as log from './log.js';
import * as mana from './mana.js';
import * as mulligan from './mulligan.js';
import * as multiplayer from './multiplayer.js';
import * as payment from './payment.js';
import * as priority from './priority.js';
import * as sba from './sba.js';
import * as stack from './stack.js';
import type { TaskKind } from './state.js';
import * as triggers from './triggers.js';
import * as turn from './turn.js';
import * as view from './view.js';
import * as zones from './zones.js';

/**
 * Every module, checked against its interface in contracts.ts by the type of this constant:
 * renaming a contract function, or changing its signature, fails the type check right here.
 */
const MODULES: Modules = {
  zones, view, log, fix,
  turn, priority, stack, casting, engine,
  mana, costs, payment,
  combat, keywords,
  sba, triggers, commander, mulligan, multiplayer,
  characteristics, layers, answers,
};

/** The functions each module must export; kept next to the interfaces so that a missing one fails at run time too. */
const EXPORTS: Record<ModuleName, string[]> = {
  zones: ['moveObject', 'moveObjects', 'createToken', 'createStackAbility', 'draw', 'shuffleLibrary', 'runTask'],
  view: ['viewFor'],
  log: ['describe'],
  fix: ['applyFix', 'fixFor'],
  turn: ['stepTurnBasedActions', 'nextStep', 'runTask'],
  priority: ['advance', 'pass', 'givePriority', 'runTask'],
  stack: ['resolveTop', 'removeFromStack'],
  casting: ['startCast', 'startActivate', 'continueCast', 'playLand', 'canCancel', 'checkAnswer'],
  engine: ['newGame', 'apply', 'legalActions', 'defaultAnswer', 'waitingOn'],
  mana: ['activateManaAbility', 'manaSources', 'addMana', 'emptyPools'],
  costs: ['totalCost', 'payCost', 'canPay', 'runTask', 'checkAnswer'],
  payment: ['planPayment'],
  combat: ['declareAttackers', 'declareBlockers', 'dealCombatDamage', 'attackOptions', 'blockOptions', 'needsFirstStrikeStep', 'removeFromCombat', 'runTask', 'checkAnswer'],
  keywords: ['keywordByName'],
  sba: ['performSBAs', 'runTask'],
  triggers: ['collect', 'putPendingTriggers', 'runTask'],
  commander: ['setup', 'tax', 'identity', 'checkDeck'],
  mulligan: ['runTask', 'cardsToBottom', 'checkAnswer'],
  multiplayer: ['eliminate', 'concede', 'checkGameEnd'],
  characteristics: ['chars', 'allChars'],
  layers: ['applyLayers'],
  answers: ['validateAnswer'],
};

describe('the module contracts', () => {
  it.each(Object.keys(EXPORTS) as ModuleName[])('%s exports every function of its contract', (name) => {
    const mod = MODULES[name] as unknown as Record<string, unknown>;
    for (const fn of EXPORTS[name]) expect(typeof mod[fn], name + '.' + fn).toBe('function');
  });

  it('gives every module an owner among the items A to F', () => {
    expect(Object.keys(MODULE_ITEM).sort()).toStrictEqual(Object.keys(EXPORTS).sort());
    expect([...new Set(Object.values(MODULE_ITEM))].sort()).toStrictEqual(['A', 'B', 'C', 'D', 'E', 'F']);
  });

  it('sends every task kind to a module that has a runner for it', () => {
    // Record<Exclude<TaskKind, 'custom'>, ...> makes a missing kind a type error; this checks the runners exist.
    const kinds = Object.keys(TASK_OWNER) as Exclude<TaskKind, 'custom'>[];
    expect(kinds.length).toBeGreaterThan(10);
    const runner: Partial<Record<TaskKind, string>> = {
      resolveTop: 'resolveTop', cast: 'continueCast', declareAttackers: 'runTask', declareBlockers: 'runTask', combatDamage: 'runTask',
    };
    for (const kind of kinds) {
      const mod = MODULES[TASK_OWNER[kind]] as unknown as Record<string, unknown>;
      expect(typeof mod[runner[kind] ?? 'runTask'], kind + ' in ' + TASK_OWNER[kind]).toBe('function');
    }
  });

  it('sends rule-bound prompt kinds to a module with checkAnswer', () => {
    for (const [kind, name] of Object.entries(PROMPT_OWNER)) {
      const mod = MODULES[name] as unknown as Record<string, unknown>;
      expect(typeof mod.checkAnswer, kind + ' in ' + name).toBe('function');
    }
  });

  it('notImplemented names the function and the item', () => {
    expect(() => notImplemented('zones.moveObject', 'A')).toThrow('zones.moveObject: not implemented (Stage 1 item A)');
  });
});

describe('the keyword table (CR 702)', () => {
  it('has an entry for every keyword id, under its own id', () => {
    expect(Object.keys(keywords.KEYWORDS).sort()).toStrictEqual([...KEYWORD_IDS].sort());
    for (const id of KEYWORD_IDS) expect(keywords.KEYWORDS[id].id).toBe(id);
    expect(new Set(KEYWORD_IDS).size).toBe(STAGE1_KEYWORDS.length + STAGE4_KEYWORDS.length);
  });

  it('puts the twelve data keywords in Stage 1 and the rest in Stage 4', () => {
    expect(STAGE1_KEYWORDS).toHaveLength(12);
    for (const id of STAGE1_KEYWORDS) expect(keywords.KEYWORDS[id].stage).toBe(1);
    for (const id of STAGE4_KEYWORDS) expect(keywords.KEYWORDS[id].stage).toBe(4);
  });

  it.each<[string, string | null]>([
    ['Flying', 'flying'],
    ['first strike', 'firstStrike'],
    ['First Strike', 'firstStrike'],
    ['DOUBLE  STRIKE', 'doubleStrike'],
    ['doublestrike', 'doubleStrike'],
    ['Partner with', 'partnerWith'],
    ['partner', 'partner'],
    ['Ward', 'ward'],
    ['banding', null],
    ['', null],
  ])('keywordByName(%s)', (name, id) => {
    expect(keywords.keywordByName(name)).toBe(id);
  });

  it('cites a rule in 702 for every keyword', () => {
    for (const id of KEYWORD_IDS) expect(keywords.KEYWORDS[id].cr).toMatch(/^702\.\d+$/);
  });
});

describe('the public entry point', () => {
  it.each(['newGame', 'apply', 'viewFor', 'legalActions', 'defaultAnswer', 'waitingOn', 'describeEvent'] as const)('exports %s', (name) => {
    expect(typeof index[name]).toBe('function');
  });

  it('re-exports the contract helpers a caller needs', () => {
    for (const name of ['makeLibrary', 'makeDef', 'seedFrom', 'hashState', 'clone', 'invariants', 'isAnswerShape', 'parseTypeLine'] as const) {
      expect(typeof index[name], name).toBe('function');
    }
  });
});
