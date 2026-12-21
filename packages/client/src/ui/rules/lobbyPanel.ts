// A rules room's part of the waiting room: that the room plays with the rules engine, how the engine
// reads each player's deck (in numbers for everyone, card by card for the deck's owner), and the
// host's card-reading file.
import './rules.css';
import '../lobby.css';
import type { PlayerView, RulesCardReport, RulesSeatSummary } from '@proxytable/shared';
import { h, setChildren, setText } from '../dom.js';
import { heading } from '../lobbyKit.js';
import type { RulesRoomState } from '../../net/roomClient.js';

export interface RulesLobby {
  element: HTMLElement;
  update(view: PlayerView, rules: RulesRoomState, connected: boolean): void;
}

/** The three parts of the report: what the game does by itself, what it reads but leaves partly to the players, and what it cannot read. */
export type ReportGroup = 'auto' | 'part' | 'hand';
const GROUPS: readonly ReportGroup[] = ['auto', 'part', 'hand'];
export const GROUP_TITLE: Record<ReportGroup, string> = {
  auto: 'The game does these for you',
  part: 'The game reads these, but you do part by hand',
  hand: 'You do these by hand',
};
/** The same three parts in a few words, for counts: "12 done for you". */
export const GROUP_SHORT: Record<ReportGroup, string> = {
  auto: 'done for you',
  part: 'partly by hand',
  hand: 'by hand',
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

/** Cards per part of the report, tokens left out (the table summary counts the same way). */
export function reportCounts(report: NonNullable<RulesRoomState['report']>): Record<ReportGroup, number> {
  const counts: Record<ReportGroup, number> = { auto: 0, part: 0, hand: 0 };
  for (const card of report.cards) if (!card.token) counts[reportGroup(card)] += 1;
  return counts;
}

/**
 * A seat's deck in the report's three parts. The viewer's own deck is counted from its report. The
 * server's summary of another deck says only how fully each card is read, so a fully read card
 * counts as done for you there, as `reportGroup` does for a report without `automatic`.
 */
export function seatCounts(seat: RulesSeatSummary, ownReport: RulesRoomState['report'] | null): Record<ReportGroup, number> {
  if (ownReport) return reportCounts(ownReport);
  return { auto: seat.full, part: seat.partly, hand: seat.none };
}

/** "3 done for you · 1 partly by hand · 0 by hand": the words of the report, for any counts. */
export function countsLine(counts: Record<ReportGroup, number>, separator = ' · '): string {
  return GROUPS.map((g) => counts[g] + ' ' + GROUP_SHORT[g]).join(separator);
}

/** A bar split in the three parts' colours, sized by their counts. */
export function countsBar(counts: Record<ReportGroup, number>): HTMLElement {
  const total = GROUPS.reduce((sum, g) => sum + counts[g], 0);
  return h(
    'span.ptl-meter',
    { role: 'img', 'aria-label': countsLine(counts, ', ') },
    ...GROUPS.filter((g) => counts[g] > 0).map((g) => h('span.ptl-meter-part', { dataset: { group: g }, style: { flexGrow: String(counts[g] / Math.max(1, total)) } })),
  );
}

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
  if (warnings.length === 0) return h('p.r-deck-ok.ptl-alert.ok', null, 'Deck check: no problems found for Commander.');
  return h(
    'div.r-deck-warnings.ptl-alert.warn',
    { role: 'note' },
    h('p.warn-text', null, 'Deck check: ' + plural(warnings.length, 'thing') + ' to look at. The game starts anyway; this is only advice.'),
    h('ul', null, ...warnings.map((w) => h('li', null, w))),
  );
}

/**
 * The report on the viewer's own deck: a summary bar with the counts, then the three parts (done for
 * you, partly by hand, by hand), each one a section that opens and closes.
 */
export function reportList(report: NonNullable<RulesRoomState['report']>): HTMLElement {
  const counts = reportCounts(report);
  const parts = GROUPS.map((group) => {
    const cards = report.cards.filter((c) => reportGroup(c) === group);
    if (cards.length === 0) return null;
    const tokens = cards.length - counts[group];
    return h(
      'details.r-report-part',
      { dataset: { group }, open: group !== 'auto' },
      h(
        'summary',
        null,
        h('span.ptl-group-dot', { dataset: { group }, 'aria-hidden': 'true' }),
        h('span.r-part-title', null, GROUP_TITLE[group]),
        h('span.ptl-count', null, plural(counts[group], 'card') + (tokens > 0 ? ', ' + plural(tokens, 'token') : '')),
      ),
      h('p.ptl-hint', null, GROUP_HELP[group]),
      h('ul.r-report-cards', null, ...cards.map(reportCard)),
    );
  });
  return h(
    'div.r-report',
    null,
    h('div.ptl-report-bar', null, h('span.r-report-sum', null, 'How the game reads your deck: ' + countsLine(counts, ', ')), countsBar(counts)),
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
  const overridesLine = h('p.ptl-hint.r-overrides-line');
  const input = h('input.r-overrides-input', { type: 'file', accept: '.json,application/json', 'aria-label': 'Choose a card-reading file' });
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (!file) return;
    void file.text().then((text) => {
      const parsed = parseOverrideFile(text);
      if (parsed.ok) onOverrides(parsed.file);
      else setChildren(result, [h('p.form-error.ptl-alert.danger', null, parsed.error)]);
      input.value = '';
    });
  });
  const remove = h('button.ptl-btn.small', { type: 'button', onclick: () => onOverrides(null) }, 'Remove the file');
  const host = h(
    'div.r-host',
    null,
    heading('Card-reading file', 'host only, optional', 'h3'),
    h('p.ptl-hint', null, 'A file that tells the game how to read cards it gets wrong. It applies to every deck at this table.'),
    h('div.ptl-file-row', null, h('label.ptl-btn.ptl-file', null, input, h('span', null, 'Choose a file…')), remove),
    result,
  );
  const yours = h('div.ptl-yours', null, heading('Your deck as the game reads it', null, 'h3'), report);
  const element = h(
    'section.r-lobby.ptl-card.ptl-rules',
    null,
    h(
      'div.ptl-rules-banner',
      null,
      h('span.ptl-tag.rules', null, 'Rules table'),
      h('p.r-mode', null, 'This room plays with the rules engine: the game enforces turns, mana and combat. Anything it cannot do, you do by hand with the fix tool.'),
    ),
    h('div.ptl-rules-grid', null, yours, h('div.ptl-seat-reads', null, heading('Decks as the game reads them', null, 'h3'), summary, overridesLine, host)),
  );
  let shownReport: unknown = null;
  let shownResult: unknown = null;
  return {
    element,
    update(view, rules, connected) {
      const s = rules.summary;
      setChildren(
        summary,
        (s?.seats ?? []).map((seat) => {
          const counts = seat.hasDeck ? seatCounts(seat, seat.seat === view.seat ? rules.report : null) : null;
          return h(
            'li.ptl-seat-read',
            null,
            h('span.ptl-seat-read-top', null, h('span.seat-name', null, seat.name), counts ? h('span.ptl-dim', null, plural(seat.cards, 'different card')) : null),
            counts ? countsBar(counts) : null,
            h(
              'span.ptl-seat-read-line',
              null,
              counts ? countsLine(counts) : 'no deck yet',
              seat.hasDeck && (seat.warnings ?? 0) > 0
                ? h('span.warn-text', { title: 'Commander deck-building advice; the game starts anyway' }, ' · ' + plural(seat.warnings ?? 0, 'deck warning'))
                : null,
            ),
          );
        }),
      );
      const o = s?.overrides ?? null;
      setText(overridesLine, o ? 'Card-reading file in use: ' + o.cards + ' cards, ' + o.keywords + ' keywords, ' + o.typos + ' typos.' : '');
      overridesLine.hidden = o === null;
      if (rules.report !== shownReport) {
        shownReport = rules.report;
        setChildren(
          report,
          rules.report
            ? [reportList(rules.report), deckWarnings(rules.report)].filter((el): el is HTMLElement => el !== null)
            : [h('p.ptl-hint', null, view.players.find((p) => p.seat === view.seat)?.hasDeck ? 'Reading your deck…' : 'Choose a deck to see how the game reads it.')],
        );
      }
      yours.hidden = view.seat < 0;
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
                h(r.ok ? 'p.r-ok.ptl-alert.ok' : 'p.form-error.ptl-alert.danger', null, r.ok ? 'The file was accepted.' : 'The file was not accepted.'),
                ...r.messages.map((m) => h('p.ptl-hint', null, m)),
              ]
            : [],
        );
      }
    },
  };
}
