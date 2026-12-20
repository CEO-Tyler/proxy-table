// Legality of answers to prompts: the generic checks, then the asking module's own.
//
// STUB. Stage 1 item F owns this file and replaces every body below. The names and
// signatures are the contract in contracts.ts (AnswersModule): other modules call them, so keep
// them; add whatever else the module needs.
import type { AnswersModule } from './contracts.js';
import { notImplemented } from './contracts.js';

export const validateAnswer: AnswersModule['validateAnswer'] = () => notImplemented('answers.validateAnswer', 'F');
