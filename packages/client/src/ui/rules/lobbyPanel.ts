// A rules room's part of the waiting room: that the room plays with the rules engine, how the engine
// reads each player's deck (in numbers for everyone, card by card for the deck's owner), and the
// host's card-reading file.
import './rules.css';
import type { PlayerView, RulesCardReport } from '@proxytable/shared';
import { h, setChildren, setText } from '../dom.js';
import type { RulesRoomState } from '../../net/roomClient.js';

export interface RulesLobby {
  element: HTMLElement;
  update(view: PlayerView, rules: RulesRoomState, connected: boolean): void;
}

const READING_TITLE = { full: 'Reads fully', partly: 'Reads partly', none: 'You resolve it by hand' } as const;
const CONF_LABEL = { understood: 'read', partial: 'partly read', none: 'by hand' } as const;

/** One card of the report: its name, then each ability with how it is read. */
export function reportCard(card: RulesCardReport): HTMLElement {
  return h(
    'li.r-report-card',
    { dataset: { reading: card.reading } },
    h('span.r-report-name', null, card.name + (card.token ? ' (token)' : '')),
    card.abilities.length === 0 ? h('span.muted', null, ' no rules text') : null,
    h(
      'ul.r-report-abilities',
      null,
      ...card.abilities.map((a) =>
        h(
          'li',
          { dataset: { conf: a.conf } },
          h('span.r-conf', null, CONF_LABEL[a.conf] ?? a.conf),
          ' ',
          h('span.r-ability-text', null, a.text),
          a.reads ? h('div.r-reads', null, 'The game reads: ' + a.reads) : null,
        ),
      ),
      ...card.notes.map((n) => h('li.muted', null, 'Note: ' + n)),
      ...card.warnings.map((w) => h('li.warn-text', null, 'Warning: ' + w)),
    ),
  );
}

/** The report on the viewer's own deck, as a plain list in three parts. */
export function reportList(report: NonNullable<RulesRoomState['report']>): HTMLElement {
  const parts = (['full', 'partly', 'none'] as const).map((reading) => {
    const cards = report.cards.filter((c) => c.reading === reading);
    return cards.length === 0
      ? null
      : h('div.r-report-part', { dataset: { reading } }, h('h4', null, READING_TITLE[reading] + ' (' + cards.length + ')'), h('ul.r-report-cards', null, ...cards.map(reportCard)));
  });
  return h(
    'details.r-report',
    { open: report.none + report.partly > 0 },
    h('summary', null, 'How the game reads your deck: ' + report.full + ' fully, ' + report.partly + ' partly, ' + report.none + ' by hand'),
    h('p.muted', null, '"By hand" is fine: when such a card resolves, the game shows its text and you do what it says with the fix tool.'),
    ...parts,
  );
}

/** Reads an override file the host picked: JSON, or an error for the player. */
export function parseOverrideFile(text: string): { ok: true; file: unknown } | { ok: false; error: string } {
  try {
    return { ok: true, file: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, error: 'That file is not a card-reading file (it is not JSON).' };
  }
}

export function createRulesLobby(onOverrides: (file: unknown | null) => void): RulesLobby {
  const summary = h('ul.r-summary');
  const report = h('div.r-report-box');
  const result = h('div.r-overrides-result');
  const overridesLine = h('p.muted.r-overrides-line');
  const input = h('input.r-overrides-input', { type: 'file', accept: '.json,application/json' });
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (!file) return;
    void file.text().then((text) => {
      const parsed = parseOverrideFile(text);
      if (parsed.ok) onOverrides(parsed.file);
      else setChildren(result, [h('p.form-error', null, parsed.error)]);
      input.value = '';
    });
  });
  const remove = h('button.btn.small', { type: 'button', onclick: () => onOverrides(null) }, 'Remove the file');
  const host = h(
    'div.r-host',
    null,
    h('h4', null, 'Card-reading file (host only, optional)'),
    h('p.muted', null, 'A file that tells the game how to read cards it gets wrong. It applies to every deck at this table.'),
    h('div.field-row', null, input, remove),
    result,
  );
  const element = h(
    'div.r-lobby',
    null,
    h('p.r-mode', null, 'This room plays with the rules engine: the game enforces turns, mana and combat. Anything it cannot do, you do by hand with the fix tool.'),
    h('h3', null, 'Decks as the game reads them'),
    summary,
    overridesLine,
    report,
    host,
  );
  let shownReport: unknown = null;
  let shownResult: unknown = null;
  return {
    element,
    update(view, rules, connected) {
      const s = rules.summary;
      setChildren(
        summary,
        (s?.seats ?? []).map((seat) =>
          h(
            'li',
            null,
            h('span.seat-name', null, seat.name),
            ' ',
            seat.hasDeck ? seat.cards + ' different cards: ' + seat.full + ' read fully, ' + seat.partly + ' partly, ' + seat.none + ' by hand' : 'no deck yet',
          ),
        ),
      );
      const o = s?.overrides ?? null;
      setText(overridesLine, o ? 'Card-reading file in use: ' + o.cards + ' cards, ' + o.keywords + ' keywords, ' + o.typos + ' typos.' : '');
      overridesLine.hidden = o === null;
      if (rules.report !== shownReport) {
        shownReport = rules.report;
        setChildren(report, rules.report ? [reportList(rules.report)] : []);
      }
      host.hidden = view.seat !== 0;
      input.disabled = !connected;
      remove.disabled = !connected || o === null;
      if (rules.overridesResult !== shownResult) {
        shownResult = rules.overridesResult;
        const r = rules.overridesResult;
        setChildren(
          result,
          r
            ? [
                h(r.ok ? 'p.r-ok' : 'p.form-error', null, r.ok ? 'The file was accepted.' : 'The file was not accepted.'),
                ...r.messages.map((m) => h('p.muted', null, m)),
              ]
            : [],
        );
      }
    },
  };
}
