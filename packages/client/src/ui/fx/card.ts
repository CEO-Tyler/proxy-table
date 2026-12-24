// Puts a table card's keyword looks on it, whichever kind of table it is on.
import type { CardView, Zone } from '@proxytable/shared';
import { lookup } from '../viewModel.js';
import type { Ui } from '../uiTypes.js';
import { arrive, decorate, printedKeywords } from './director.js';
import { mergeKeywords, type FxCard } from './spec.js';
import './fx.css';
import './looks/all.css';

const NONE: FxCard = { ids: [], protection: [], land: null };

export function showKeywords(ui: Ui, el: HTMLElement, card: CardView, zone: Zone, arrived: boolean): void {
  if (zone !== 'battlefield' || card.faceDown || card.ref === null) return decorate(el, NONE);
  const data = lookup(ui.index, card);
  const printed = printedKeywords(data?.text ?? '');
  const engine = ui.rules?.object(card.iid)?.rules?.keywords;
  // In a rules game the engine says what the card has now, gained and lost keywords included.
  const fx = engine ? mergeKeywords(engine, printed) : printed;
  decorate(el, fx, data?.colors ?? []);
  if (arrived) arrive(el, fx);
}
