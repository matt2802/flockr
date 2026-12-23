/**
 * The Layout: how the Panels are arranged over the World. It belongs to the UI alone, as plain data
 * that never enters the sim core. This module stays free of React and the DOM so that it can be
 * tested on its own; App renders it.
 */

const PANEL_IDS = ["tools", "environment", "speciesList", "population", "speciesCard"] as const;

export type PanelId = (typeof PANEL_IDS)[number];

/** Something for each Panel, or for some of them. */
export type PerPanel<Value> = { readonly [Panel in PanelId]?: Value };

export const DOCK_SIDES = ["left", "right"] as const;

export type DockSide = (typeof DOCK_SIDES)[number];

/**
 * The end of the page's width that each Dock lines its Panels up along, `start` being the left: a
 * Dock sits against the page's edge on its side.
 */
export const DOCK_PAGE_EDGE: { readonly [Side in DockSide]: "start" | "end" } = {
  left: "start",
  right: "end",
};

/** A stacking index in front of every Panel's, for what must be drawn over them all. */
export const FRONT_STACKING_INDEX = PANEL_IDS.length;

// A Dock's Drop area reaches a little past its foot, about a collapsed Panel's height, so that a
// short or empty Dock is still easy to reach.
const DROP_AREA_REACH_PX = 48;
// And at least this wide, out from the page's edge, though an empty Dock has no width at all.
const DROP_AREA_MIN_WIDTH_PX = 160;

/** A point on the page, in pixels from its top-left corner. */
export interface PagePoint {
  readonly xPx: number;
  readonly yPx: number;
}

/** A width and height on the page, in pixels. */
export interface PageSize {
  readonly widthPx: number;
  readonly heightPx: number;
}

/** A box on the page: its top-left corner and its size, in pixels. */
export interface PageRect extends PagePoint, PageSize {}

/** A Panel's place in a Dock: which one, and how many Panels sit above it. */
export interface DockPlace {
  readonly side: DockSide;
  readonly index: number;
}

/** A Panel out of the Docks, where it sits on the page and the place it last had in a Dock. */
export interface FloatingPanel {
  readonly panel: PanelId;
  readonly position: PagePoint;
  readonly lastDockPlace: DockPlace;
}

export interface Layout {
  /** Each Dock's Panels, top to bottom. */
  readonly docks: { readonly [Side in DockSide]: readonly PanelId[] };
  readonly floating: readonly FloatingPanel[];
  /** Every Panel, back to front. */
  readonly stackingOrder: readonly PanelId[];
  /** The Panels shrunk to just their title bar. */
  readonly collapsed: readonly PanelId[];
}

/**
 * The Layout before the user changes it. By convention the Left Dock holds what the user steers the
 * World with, and the Right Dock what tells them about its Species, so a new Panel goes in the Dock
 * its kind belongs to.
 */
export const DEFAULT_LAYOUT: Layout = {
  docks: { left: ["tools", "environment"], right: ["speciesList", "population", "speciesCard"] },
  floating: [],
  stackingOrder: PANEL_IDS,
  collapsed: [],
};

/** A change the user makes to the Layout. */
export type LayoutAction =
  | { readonly type: "toggleCollapsed"; readonly panel: PanelId }
  | {
      /** Makes a Panel Floating at `panelPx`, taking it out of its Dock if it is Docked. */
      readonly type: "float";
      readonly panel: PanelId;
      readonly panelPx: PageRect;
      readonly pagePx: PageSize;
    }
  /**
   * Docks a Panel at `place`, as when it is dropped on a Dock: out of wherever it was, Floating or
   * Docked. The index counts the Panels of that Dock other than this one.
   */
  | { readonly type: "dock"; readonly panel: PanelId; readonly place: DockPlace }
  /** Docks a Floating Panel back in the place it last had in a Dock. */
  | { readonly type: "returnToDock"; readonly panel: PanelId }
  /** Puts a Panel in front of every other, as when the user clicks it. */
  | { readonly type: "bringToFront"; readonly panel: PanelId }
  /**
   * Pulls every Floating Panel fully onto a page of `pagePx`, as when it shrinks. `sizesPx` holds the
   * size of each Panel showing; a Panel with nothing to show has none, and stays where it is.
   */
  | {
      readonly type: "fitToPage";
      readonly pagePx: PageSize;
      readonly sizesPx: PerPanel<PageSize>;
    }
  /** Puts back the default Layout: every Panel Docked in its default place, and none collapsed. */
  | { readonly type: "reset" };

export function layoutReducer(layout: Layout, action: LayoutAction): Layout {
  switch (action.type) {
    case "toggleCollapsed":
      return {
        ...layout,
        collapsed: isCollapsed(layout, action.panel)
          ? layout.collapsed.filter((panel) => panel !== action.panel)
          : [...layout.collapsed, action.panel],
      };
    case "float":
      return bringToFront(
        float(layout, action.panel, onPage(action.panelPx, action.pagePx)),
        action.panel,
      );
    case "dock":
      return dock(layout, action.panel, action.place);
    case "returnToDock": {
      const floating = floatingPanel(layout, action.panel);
      return floating ? dock(layout, action.panel, floating.lastDockPlace) : layout;
    }
    case "bringToFront":
      return bringToFront(layout, action.panel);
    case "fitToPage":
      return fitToPage(layout, action.pagePx, action.sizesPx);
    case "reset":
      return DEFAULT_LAYOUT;
  }
}

// Raise this when a saved Layout would mean something else to this code, and older ones are dropped.
const SAVED_LAYOUT_VERSION = 1;

/** The Layout as text, to be saved in the browser and read back by `parseLayout`. */
export function serialiseLayout(layout: Layout): string {
  return JSON.stringify({ version: SAVED_LAYOUT_VERSION, ...layout });
}

/**
 * The Layout saved as `text`, which is null when none was saved. It never throws: whatever it cannot use, from
 * corrupt text to a version saved by older code, falls back to the default Layout.
 */
export function parseLayout(text: string | null): Layout {
  if (text === null) return DEFAULT_LAYOUT;
  let saved: unknown;
  try {
    saved = JSON.parse(text);
  } catch {
    return DEFAULT_LAYOUT;
  }
  if (!isRecord(saved) || saved.version !== SAVED_LAYOUT_VERSION) return DEFAULT_LAYOUT;

  // Each Panel goes in the first place the saved Layout gives it; a second place is ignored.
  const placed = new Set<PanelId>();
  const savedDocks = isRecord(saved.docks) ? saved.docks : {};
  const docks = {
    left: parsePanelIds(savedDocks.left, placed),
    right: parsePanelIds(savedDocks.right, placed),
  };
  const floating = parseEachPanelOnce(
    saved.floating,
    placed,
    parseFloatingPanel,
    ({ panel }) => panel,
  );
  const savedOrder = parsePanelIds(saved.stackingOrder, new Set());
  let layout: Layout = {
    docks,
    floating,
    // A Panel the saved order lacks goes behind the rest.
    stackingOrder: [
      ...DEFAULT_LAYOUT.stackingOrder.filter((panel) => !savedOrder.includes(panel)),
      ...savedOrder,
    ],
    collapsed: parsePanelIds(saved.collapsed, new Set()),
  };
  // A Panel the saved Layout has no usable place for goes back to its place in the default Layout.
  for (const side of DOCK_SIDES) {
    for (const [index, panel] of DEFAULT_LAYOUT.docks[side].entries()) {
      if (!placed.has(panel)) layout = dock(layout, panel, { side, index });
    }
  }
  return layout;
}

/** Where on the page the Docks and the Panels showing in them are, as a Panel is dragged. */
export interface DragOnPage {
  /** The Panel being dragged. */
  readonly panel: PanelId;
  readonly pointer: PagePoint;
  readonly docksPx: { readonly [Side in DockSide]: PageRect };
  /** Each Panel showing; a Panel with nothing to show has no box. */
  readonly panelsPx: PerPanel<PageRect>;
}

/** Where a dragged Panel would be Docked if dropped now, and where to draw the line marking it. */
export interface DropTarget {
  readonly place: DockPlace;
  /** A line across the Dock, centred on `yPx`. */
  readonly line: { readonly xPx: number; readonly yPx: number; readonly widthPx: number };
}

/**
 * Where a Panel dragged to `pointer` would be Docked if dropped there, or undefined if it isn't over
 * a Dock and would stay Floating. Over a Dock, it lands above the first of the Dock's Panels whose
 * middle is below the pointer.
 */
export function dropTarget(layout: Layout, drag: DragOnPage): DropTarget | undefined {
  for (const side of DOCK_SIDES) {
    const areaPx = dropArea(side, drag.docksPx[side]);
    if (!isWithin(drag.pointer, areaPx)) continue;
    // The Dock's Panels as they will be once the dragged one has left it.
    const others = layout.docks[side].filter((panel) => panel !== drag.panel);
    let above: PageRect | undefined;
    for (const [index, panel] of others.entries()) {
      const panelPx = drag.panelsPx[panel];
      if (!panelPx) continue;
      if (drag.pointer.yPx < panelPx.yPx + panelPx.heightPx / 2) {
        const lineYPx = above ? (bottom(above) + panelPx.yPx) / 2 : panelPx.yPx;
        return { place: { side, index }, line: lineAcross(areaPx, lineYPx) };
      }
      above = panelPx;
    }
    return {
      place: { side, index: others.length },
      line: lineAcross(areaPx, above ? bottom(above) : areaPx.yPx),
    };
  }
  return undefined;
}

export function isCollapsed(layout: Layout, panel: PanelId): boolean {
  return layout.collapsed.includes(panel);
}

/** Where a Floating Panel sits on the page, or undefined for a Docked Panel. */
export function floatingPosition(layout: Layout, panel: PanelId): PagePoint | undefined {
  return floatingPanel(layout, panel)?.position;
}

/** How far in front a Panel is: of two that overlap, the one in front has the higher number. */
export function stackingIndex(layout: Layout, panel: PanelId): number {
  return layout.stackingOrder.indexOf(panel);
}

function bringToFront(layout: Layout, panel: PanelId): Layout {
  if (layout.stackingOrder.at(-1) === panel) return layout;
  return {
    ...layout,
    stackingOrder: [...layout.stackingOrder.filter((other) => other !== panel), panel],
  };
}

function floatingPanel(layout: Layout, panel: PanelId): FloatingPanel | undefined {
  return layout.floating.find((floating) => floating.panel === panel);
}

function dockPlace(layout: Layout, panel: PanelId): DockPlace | undefined {
  for (const side of DOCK_SIDES) {
    const index = layout.docks[side].indexOf(panel);
    if (index !== -1) return { side, index };
  }
  return undefined;
}

function float(layout: Layout, panel: PanelId, position: PagePoint): Layout {
  const docked = dockPlace(layout, panel);
  const lastDockPlace = docked ?? floatingPanel(layout, panel)?.lastDockPlace;
  if (!lastDockPlace) return layout;
  return {
    ...layout,
    docks: docked ? withoutPanel(layout.docks, panel) : layout.docks,
    floating: [
      ...layout.floating.filter((floating) => floating.panel !== panel),
      { panel, position, lastDockPlace },
    ],
  };
}

function fitToPage(layout: Layout, page: PageSize, sizes: PerPanel<PageSize>): Layout {
  let moved = false;
  const floating = layout.floating.map((floating) => {
    const size = sizes[floating.panel];
    if (!size) return floating;
    const position = onPage({ ...floating.position, ...size }, page);
    if (position.xPx === floating.position.xPx && position.yPx === floating.position.yPx) {
      return floating;
    }
    moved = true;
    return { ...floating, position };
  });
  // The same Layout when nothing moved, so that React needn't re-render on every resize.
  return moved ? { ...layout, floating } : layout;
}

/** Docks `panel` at `place`, or at the foot of that Dock if it is shorter now. */
function dock(layout: Layout, panel: PanelId, place: DockPlace): Layout {
  const docks = withoutPanel(layout.docks, panel);
  const panels = [...docks[place.side]];
  panels.splice(Math.min(place.index, panels.length), 0, panel);
  return {
    ...layout,
    docks: { ...docks, [place.side]: panels },
    floating: layout.floating.filter((floating) => floating.panel !== panel),
  };
}

/**
 * The nearest place to `panel`'s that keeps it fully on the page. A Panel bigger than the page keeps
 * its top left in view, since that is where its title bar is.
 */
function onPage(panel: PageRect, page: PageSize): PagePoint {
  return {
    xPx: Math.max(0, Math.min(panel.xPx, page.widthPx - panel.widthPx)),
    yPx: Math.max(0, Math.min(panel.yPx, page.heightPx - panel.heightPx)),
  };
}

function withoutPanel(docks: Layout["docks"], panel: PanelId): Layout["docks"] {
  return {
    left: docks.left.filter((docked) => docked !== panel),
    right: docks.right.filter((docked) => docked !== panel),
  };
}

/** The Drop area of the Dock at `dockPx`. */
function dropArea(side: DockSide, dockPx: PageRect): PageRect {
  const widthPx = Math.max(dockPx.widthPx, DROP_AREA_MIN_WIDTH_PX);
  return {
    // Grown away from the page's edge, which the Dock's Panels line up along.
    xPx: DOCK_PAGE_EDGE[side] === "start" ? dockPx.xPx : dockPx.xPx + dockPx.widthPx - widthPx,
    yPx: dockPx.yPx,
    widthPx,
    heightPx: dockPx.heightPx + DROP_AREA_REACH_PX,
  };
}

function isWithin(point: PagePoint, rect: PageRect): boolean {
  return (
    point.xPx >= rect.xPx &&
    point.xPx <= rect.xPx + rect.widthPx &&
    point.yPx >= rect.yPx &&
    point.yPx <= bottom(rect)
  );
}

function bottom(rect: PageRect): number {
  return rect.yPx + rect.heightPx;
}

function lineAcross(areaPx: PageRect, yPx: number): DropTarget["line"] {
  return { xPx: areaPx.xPx, yPx, widthPx: areaPx.widthPx };
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The Panels named in `saved`, in order, leaving out anything else and any Panel in `placed`. */
function parsePanelIds(saved: unknown, placed: Set<PanelId>): PanelId[] {
  return parseEachPanelOnce(
    saved,
    placed,
    (value) => (isPanelId(value) ? value : undefined),
    (panel) => panel,
  );
}

/**
 * What `parse` reads from each entry of the array `saved`, in order, leaving out what it cannot
 * read and any entry for a Panel in `placed`, to which each Panel kept is added.
 */
function parseEachPanelOnce<Entry>(
  saved: unknown,
  placed: Set<PanelId>,
  parse: (value: unknown) => Entry | undefined,
  panelOf: (entry: Entry) => PanelId,
): Entry[] {
  const entries: Entry[] = [];
  for (const value of Array.isArray(saved) ? saved : []) {
    const entry = parse(value);
    if (entry === undefined || placed.has(panelOf(entry))) continue;
    placed.add(panelOf(entry));
    entries.push(entry);
  }
  return entries;
}

function parseFloatingPanel(saved: unknown): FloatingPanel | undefined {
  if (!isRecord(saved) || !isPanelId(saved.panel)) return undefined;
  const position = parsePagePoint(saved.position);
  if (!position) return undefined;
  return {
    panel: saved.panel,
    position,
    lastDockPlace: parseDockPlace(saved.lastDockPlace) ?? defaultDockPlace(saved.panel),
  };
}

function parsePagePoint(saved: unknown): PagePoint | undefined {
  if (!isRecord(saved)) return undefined;
  const { xPx, yPx } = saved;
  return isFiniteNumber(xPx) && isFiniteNumber(yPx) ? { xPx, yPx } : undefined;
}

function parseDockPlace(saved: unknown): DockPlace | undefined {
  if (!isRecord(saved)) return undefined;
  const { side, index } = saved;
  return isDockSide(side) && typeof index === "number" && Number.isSafeInteger(index) && index >= 0
    ? { side, index }
    : undefined;
}

function defaultDockPlace(panel: PanelId): DockPlace {
  // Every Panel is Docked in the default Layout.
  return dockPlace(DEFAULT_LAYOUT, panel) ?? { side: "left", index: 0 };
}

function isPanelId(value: unknown): value is PanelId {
  return PANEL_IDS.some((panel) => panel === value);
}

function isDockSide(value: unknown): value is DockSide {
  return DOCK_SIDES.some((side) => side === value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}
