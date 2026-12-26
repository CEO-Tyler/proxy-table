// The game table. `renderTable` is called with every `state` message; the first call builds the
// layout inside the root element, later calls update it in place, so images do not flicker and
// open menus, panels and half-typed chat survive.
import type { CardView, ClientMsg, PlayerView, PublicZone, Zone } from '@proxytable/shared';
import type { CardIndex } from '../data/cardIndex.js';
import { imageUrl } from '../data/imageResolver.js';
import { ImageCache, type ImageProvider } from './cardFace.js';
import { watchCardSize } from './cardSize.js';
import { cancelAttach, CardElements } from './cards.js';
import { analyzeCasts, type CastInfo } from './castable.js';
import { ChatPanel } from './chat.js';
import { h, setChildren } from './dom.js';
import { Hand } from './hand.js';
import { hoverZoomPref } from './hoverZoom.js';
import { closeConfirm } from './confirm.js';
import { cardArt } from './cardFace.js';
import { GhostLayer, type Ghost } from './ghosts.js';
import { closeMenu } from './menus.js';
import { Overlays } from './overlays.js';
import type { Overrides } from './overrides.js';
import { OpponentArea, OwnArea } from './playerArea.js';
import { Rail } from './rail.js';
import type { RulesController } from './rules/controller.js';
import { RulesBar } from './rules/rulesBar.js';
import './features.js';
import { settingsButton } from './settingsDialog.js';
import { SourcesPanel } from './sourcesPanel.js';
import { createFeatures, type TableFeature } from './tableFeatures.js';
import { TurnBar } from './turnBar.js';
import type { Pov, Slot, Ui } from './uiTypes.js';
import { arrangeSeats, MAX_OPPONENTS, opponentsOf } from './viewModel.js';
import { CompendiumPanel } from './compendium.js';
import { ZoomPanel } from './zoom.js';

export { castableMap, analyzeCasts } from './castable.js';
export { Overrides } from './overrides.js';

export interface TableContext {
  index: CardIndex;
  send: (m: ClientMsg) => void;
  overrides: Overrides;
  /** Where to draw. Default: the #app element. */
  root?: HTMLElement;
  /** Card images. Default: `imageUrl(index, ref)` (local custom art, Scryfall for real cards). */
  images?: ImageProvider;
  /** Text for the top of the side panel, such as the room code. */
  title?: string;
  /** Adds a Leave button beside the title. */
  onLeave?: () => void;
  /**
   * A room played with the rules engine: the view is adapted from the engine's (rules/adapter.ts),
   * the turn bar is the rules bar, and the table's controls become engine actions and fixes.
   */
  rules?: RulesController;
  /**
   * Watching a free table without a seat: the view is the public one (seat -1, no hand), so there
   * is no area of one's own to draw. Every player's area fills the table instead.
   */
  watching?: boolean;
  /** A watcher's switch between sides, shown in the side panel. */
  povBar?: HTMLElement;
  /** The side being watched from. */
  pov?: Pov;
  /** Watching without a seat, from a side or not. */
  spectating?: boolean;
  onPickSeat?: (seat: number) => void;
  /** The players' pointers to draw over the table (watchers only). */
  ghosts?: readonly Ghost[];
}

const COUNTER_KINDS = ['+1/+1', '-1/-1', 'charge', 'loyalty', 'defense', 'shield', 'stun', 'oil', 'time', 'lore', 'flood'];

class Table {
  private view: PlayerView;
  private ctx: TableContext;
  private casts = new Map<string, CastInfo>();
  readonly images: ImageCache;
  private readonly cards: CardElements;
  private readonly zoom: ZoomPanel;
  private readonly sources: SourcesPanel;
  private readonly chat: ChatPanel;
  private readonly overlays: Overlays;
  private readonly own: OwnArea;
  private readonly hand: Hand;
  private readonly opponents = new Map<number, OpponentArea>();
  private readonly oppRow = h('div.opponents');
  private readonly povSlot = h('div.pov-slot');
  private readonly ghostLayer = new GhostLayer();
  private readonly pageElement: HTMLElement;
  private readonly reghost = (): void => this.showGhosts(this.ctx.ghosts ?? []);
  private readonly turnBar: { element: HTMLElement; render(): void };
  private readonly titleEl = h('span.room-title');
  private readonly rail: Rail;
  private readonly main: HTMLElement;
  private readonly unsubscribe: () => void;
  private readonly stopCardSize: () => void;
  readonly ui: Ui;
  private readonly features: TableFeature[];
  private previous: PlayerView | null = null;

  constructor(
    private readonly root: HTMLElement,
    view: PlayerView,
    ctx: TableContext,
  ) {
    this.view = view;
    this.ctx = ctx;
    const index = ctx.index;
    this.images = new ImageCache(ctx.images ?? ((ref) => imageUrl(index, ref)));
    const self = this;
    this.ui = {
      get view() {
        return self.view;
      },
      get index() {
        return self.ctx.index;
      },
      get overrides() {
        return self.ctx.overrides;
      },
      get casts() {
        return self.casts;
      },
      get rules() {
        return self.ctx.rules;
      },
      get pov() {
        return self.ctx.pov;
      },
      get spectating() {
        return self.ctx.spectating;
      },
      get pickSeat() {
        return self.ctx.onPickSeat;
      },
      images: this.images,
      send: (msg) => {
        self.overlays.noteSent(msg);
        for (const feature of self.features ?? []) feature.sent?.(msg);
        if (self.ctx.rules) self.ctx.rules.sendManual(msg);
        else self.ctx.send(msg);
      },
      card: (slot: Slot, card: CardView, zone: Zone, opts?: { small?: boolean }) => self.cards.get(slot, card, zone, opts),
      showDetails: (card, zone) => {
        self.zoom.show(card, zone);
        // Without the enlarged copy beside the pointer, the Card tab is where a card is read.
        if (!hoverZoomPref().on) self.rail.select('card', false);
      },
      openPile: (seat: number, zone: PublicZone) => self.overlays.openPile(seat, zone),
      openTokenPicker: () => self.overlays.openTokens(),
      editSource: (name: string) => self.sources.edit(name),
      clearSource: (name: string) => self.sources.clear(name),
      rerender: () => self.update(self.view, self.ctx),
    };
    const get = (): Ui => this.ui;
    this.cards = new CardElements(get);
    this.zoom = new ZoomPanel(get);
    this.sources = new SourcesPanel(get);
    this.chat = new ChatPanel(get);
    this.overlays = new Overlays(get);
    this.own = new OwnArea(get);
    this.hand = new Hand(get, { cards: this.own.handCards, bar: this.own.handBar });
    this.turnBar = ctx.rules ? new RulesBar(get) : new TurnBar(get);
    this.unsubscribe = ctx.overrides.onChange(() => this.ui.rerender());
    this.stopCardSize = watchCardSize();

    const datalist = h('datalist', { id: 'counter-kinds' }, ...COUNTER_KINDS.map((k) => h('option', { value: k })));
    this.rail = new Rail({
      brand: h(
        'div.brand',
        null,
        h('span.brand-mark', null, 'PT'),
        h('span.brand-name', null, 'Proxy Table'),
        this.titleEl,
        settingsButton(),
        ctx.onLeave ? h('button.btn.ghost.small', { type: 'button', title: 'Leave the table', onclick: () => this.ctx.onLeave?.() }, 'Leave') : null,
      ),
      extra: this.povSlot, panels: { log: this.chat.element, card: this.zoom.element, mana: this.sources.element, words: new CompendiumPanel().element },
      dock: this.turnBar.element,
    });
    // Mana in a rules game is the engine's: the manual table's source editor does not apply.
    this.rail.setAvailable('mana', ctx.rules === undefined);
    const side = this.rail.element;
    const main = h('main.table', { dataset: { aim: 'table' } }, this.oppRow, this.own.element);
    this.main = main;
    main.classList.toggle('rules-game', ctx.rules !== undefined);
    const ptRoot = h('div.pt-root', null, main, side, this.overlays.element, datalist, this.ghostLayer.element);
    this.pageElement = ptRoot;
    window.addEventListener?.('resize', this.reghost);
    this.rail.attach(ptRoot);
    root.replaceChildren(ptRoot);
    this.features = createFeatures(
      {
        root: ptRoot,
        main,
        side,
        opponents: this.oppRow,
        turnBar: this.turnBar.element,
        own: this.own.element,
        opponentArea: (seat) => this.opponents.get(seat)?.element,
        rail: this.rail.body,
        dock: this.rail.dock,
      },
      this.ui,
    );
  }

  /** Draws the players' pointers where they are now. */
  showGhosts(ghosts: readonly Ghost[]): void {
    this.ctx.ghosts = ghosts;
    this.ghostLayer.show(this.pageElement, ghosts, (iid) => {
      const card = this.find(iid)?.card;
      return card?.ref && !card.faceDown ? cardArt(card.ref, this.ctx.index.findCard(card.ref), this.images) : null;
    });
  }

  update(view: PlayerView, ctx: TableContext): void {
    this.view = view;
    this.ctx = ctx;
    // In a rules game what can be played comes from the engine's legal actions (rules/cardRules.ts).
    this.casts = ctx.rules ? new Map() : analyzeCasts(view, ctx.index, ctx.overrides);
    this.titleEl.textContent = ctx.title ?? '';
    // A watcher switches between the whole table and one side.
    this.main.classList.toggle('watching', ctx.watching === true);
    this.main.classList.toggle('pov', ctx.pov !== undefined);
    this.main.classList.toggle('spectating', ctx.spectating === true);
    this.main.dataset.me = String(view.seat);
    // A watcher has no mana to set up, and a rules game's is the engine's.
    this.rail.setAvailable('mana', ctx.rules === undefined && !ctx.spectating);
    setChildren(this.povSlot, ctx.povBar ? [ctx.povBar] : []);

    this.cards.beginRender();
    this.turnBar.render();
    this.own.render();
    this.hand.render();
    this.renderOpponents();
    this.overlays.render();
    this.sources.render();
    this.chat.render();
    this.rail.noteLog(view.log.length);
    this.cards.endRender();
    this.zoom.refresh((iid) => this.find(iid));
    for (const feature of this.features) feature.update?.(view, this.previous);
    this.previous = view;
    this.showGhosts(ctx.ghosts ?? []);
  }

  notice(text: string): void {
    this.chat.notice(text);
  }

  destroy(): void {
    window.removeEventListener?.('resize', this.reghost);
    this.unsubscribe();
    this.stopCardSize();
    this.rail.destroy();
    this.chat.destroy();
    this.overlays.destroy();
    this.sources.destroy();
    for (const feature of this.features) feature.destroy?.();
    cancelAttach();
    closeMenu();
    closeConfirm();
    this.root.replaceChildren();
  }

  private renderOpponents(): void {
    const opps = opponentsOf(this.view).slice(0, MAX_OPPONENTS);
    const seats = arrangeSeats(opps.length);
    const areas: HTMLElement[] = [];
    for (const [i, p] of opps.entries()) {
      let area = this.opponents.get(p.seat);
      if (!area) {
        area = new OpponentArea(() => this.ui);
        this.opponents.set(p.seat, area);
      }
      area.render(p);
      // The area's place in the grid above the viewer (viewModel.arrangeSeats).
      const spot = seats.spots[i]!;
      area.element.dataset.row = String(spot.row);
      area.element.dataset.column = String(spot.column);
      area.element.style.gridRow = String(spot.row);
      area.element.style.gridColumn = `${spot.column} / span ${spot.span}`;
      areas.push(area.element);
    }
    for (const seat of this.opponents.keys()) if (!opps.some((p) => p.seat === seat)) this.opponents.delete(seat);
    if (areas.length === 0) areas.push(h('div.opp-empty', null, this.view.started ? 'No opponents at this table.' : 'Waiting for other players to join…'));
    this.oppRow.dataset.count = String(opps.length);
    this.oppRow.dataset.rows = String(seats.rows);
    this.oppRow.dataset.columns = String(seats.columns);
    this.main.dataset.seats = String(opps.length + 1);
    setChildren(this.oppRow, areas);
  }

  private find(iid: string): { card: CardView; zone: Zone } | undefined {
    const v = this.view;
    for (const card of v.hand) if (card.iid === iid) return { card, zone: 'hand' };
    for (const card of v.looking) if (card.iid === iid) return { card, zone: 'library' };
    for (const p of v.players) {
      for (const zone of ['battlefield', 'graveyard', 'exile', 'command'] as const) {
        const card = p.zones[zone].find((c) => c.iid === iid);
        if (card) return { card, zone };
      }
    }
    return undefined;
  }
}

const tables = new WeakMap<HTMLElement, Table>();

function rootOf(ctx: { root?: HTMLElement }): HTMLElement {
  const root = ctx.root ?? document.getElementById('app');
  if (!root) throw new Error('renderTable: no root element (pass ctx.root or add #app).');
  return root;
}

/**
 * Draws the table for this view. Call it with every `state` message; it updates in place.
 * A different `ctx.index` (a reloaded card database) rebuilds the table.
 */
export function renderTable(view: PlayerView, ctx: TableContext): void {
  const root = rootOf(ctx);
  let table = tables.get(root);
  if (table && table.ui.index !== ctx.index) {
    table.destroy();
    table = undefined;
  }
  if (!table) {
    table = new Table(root, view, ctx);
    tables.set(root, table);
  }
  table.update(view, ctx);
}

/** Shows a short-lived line in the log panel, for `{t:'error'}` messages from the server. */
export function tableNotice(text: string, root?: HTMLElement): void {
  tables.get(rootOf({ ...(root ? { root } : {}) }))?.notice(text);
}

/** Moves the players' pointers without drawing the table again. */
export function showGhosts(ghosts: readonly Ghost[], root?: HTMLElement): void {
  tables.get(rootOf({ ...(root ? { root } : {}) }))?.showGhosts(ghosts);
}

/** Removes the table from its root (leaving the game). */
export function disposeTable(root?: HTMLElement): void {
  const el = rootOf({ ...(root ? { root } : {}) });
  tables.get(el)?.destroy();
  tables.delete(el);
}
