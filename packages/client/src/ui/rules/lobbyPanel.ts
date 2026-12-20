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

/** The three parts of the report: what the game does by itself, what it reads but leaves partly to the players, and what it cannot read. */
export type ReportGroup = 'auto' | 'part' | 'hand';
const GROUP_TITLE: Record<ReportGroup, string> = {
  auto: 'The game does these for you',
  part: 'The game reads these, but you do part by hand',
  hand: 'You do these by hand',
};
const GROUP_HELP: Record<ReportGroup, string> = {
  auto: 'Every ability on these cards happens by itself when it should.',
  part: 'The game understands some of the text. When the rest comes up, it stops and shows you what to do; you do it with the fix tool and press Done.',
  hand: 'The game cannot read the abilities on these cards (it still knows their cost, type and power). When one resolves, it shows the text and you do what it says with the fix tool.',
};
const CONF_LABEL = { understood: 'read', partial: 'partly read', none: 'by hand' } as const;

/**
 * Which part of the report a card goes in. A server that sends `automatic` decides "for you"; an
 * older one does not, and a fully read card counts as done for you.
 */
export function reportGroup(card: RulesCardReport): ReportGroup {
  if (card.reading === 'none') return 'hand';
  if (card.automatic === true || (card.automatic === undefined && card.reading === 'full')) return 'auto';
  return 'part';
}

const plural = (n: number, one: string, many = one + 's'): string => n + ' ' + (n === 1 ? one : many);

const CONF_ORDER = ['none', 'partial', 'understood'] as const;

/**
 * One row per line of card text: a line with several abilities ("Reach, first strike.") comes as
 * one row per ability, each with the whole line; they are shown once, with the readings together.
 */
export function mergeLines(abilities: RulesCardReport['abilities']): RulesCardReport['abilities'] {
  const out: RulesCardReport['abilities'] = [];
  for (const a of abilities) {
    const last = out.at(-1);
    if (last && last.text === a.text) {
      const conf = CONF_ORDER.find((c) => c === last.conf || c === a.conf) ?? a.conf;
      out[out.length - 1] = { text: a.text, conf, reads: [last.reads, a.reads].filter((r) => r !== null).join('; ') || null };
    } else out.push({ ...a });
  }
  return out;
}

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
      ...mergeLines(card.abilities).map((a) =>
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

/** The deck-building warnings on the viewer's own deck (never enforced), or null from an older server. */
export function deckWarnings(report: NonNullable<RulesRoomState['report']>): HTMLElement | null {
  const warnings = report.warnings;
  if (warnings === undefined) return null;
  if (warnings.length === 0) return h('p.r-deck-ok', null, 'Deck check: no problems found for Commander.');
  return h(
    'div.r-deck-warnings',
    { role: 'note' },
    h('p.warn-text', null, 'Deck check: ' + plural(warnings.length, 'thing') + ' to look at. The game starts anyway; this is only advice.'),
    h('ul', null, ...warnings.map((w) => h('li', null, w))),
  );
}

/** The report on the viewer's own deck, in three parts: done for you, partly by hand, by hand. */
export function reportList(report: NonNullable<RulesRoomState['report']>): HTMLElement {
  const groups = (['auto', 'part', 'hand'] as const).map((group) => ({ group, cards: report.cards.filter((c) => reportGroup(c) === group) }));
  // Counted without tokens, as the table summary counts.
  const count = (cards: RulesCardReport[]): number => cards.filter((c) => !c.token).length;
  const parts = groups.map(({ group, cards }) => {
    if (cards.length === 0) return null;
    const tokens = cards.length - count(cards);
    return h(
      'div.r-report-part',
      { dataset: { group } },
      h('h4', null, GROUP_TITLE[group] + ' (' + plural(count(cards), 'card') + (tokens > 0 ? ', ' + plural(tokens, 'token') : '') + ')'),
      h('p.muted', null, GROUP_HELP[group]),
      h('ul.r-report-cards', null, ...cards.map(reportCard)),
    );
  });
  const [auto, part, hand] = groups.map((g) => count(g.cards));
  return h(
    'details.r-report',
    { open: (part ?? 0) + (hand ?? 0) > 0 },
    h('summary', null, 'How the game reads your deck: ' + auto + ' done for you, ' + part + ' partly by hand, ' + hand + ' by hand'),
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
            seat.hasDeck && (seat.warnings ?? 0) > 0 ? h('span.warn-text', { title: 'Commander deck-building advice; the game starts anyway' }, ' · ' + plural(seat.warnings ?? 0, 'deck warning')) : null,
          ),
        ),
      );
      const o = s?.overrides ?? null;
      setText(overridesLine, o ? 'Card-reading file in use: ' + o.cards + ' cards, ' + o.keywords + ' keywords, ' + o.typos + ' typos.' : '');
      overridesLine.hidden = o === null;
      if (rules.report !== shownReport) {
        shownReport = rules.report;
        setChildren(report, rules.report ? [deckWarnings(rules.report), reportList(rules.report)].filter((el): el is HTMLElement => el !== null) : []);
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
