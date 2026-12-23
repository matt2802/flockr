/**
 * The Layout: how the Panels are arranged over the World. It belongs to the UI alone, as plain data
 * that never enters the sim core. This module stays free of React and the DOM so that it can be
 * tested on its own; App renders it.
 */

export type PanelId = "species" | "population" | "environment" | "speciesCard";

export type DockSide = "left" | "right";

export const DOCK_SIDES: readonly DockSide[] = ["left", "right"];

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
  /** The Panels out of the Docks. */
  readonly floating: readonly FloatingPanel[];
  /**
   * Every Panel, back to front, for where Panels overlap: a Floating Panel may lie over another, or
   * over a Docked Panel.
   */
  readonly stack: readonly PanelId[];
  /** The Panels shrunk to just their title bar. */
  readonly collapsed: readonly PanelId[];
}

export const DEFAULT_LAYOUT: Layout = {
  docks: { left: ["species", "population"], right: ["environment", "speciesCard"] },
  floating: [],
  stack: ["species", "population", "environment", "speciesCard"],
  collapsed: [],
};

/** A change the user makes to the Layout. */
export type LayoutAction =
  | { readonly type: "toggleCollapsed"; readonly panel: PanelId }
  | {
      /** Makes a Panel Floating at `position`, taking it out of its Dock if it is Docked. */
      readonly type: "float";
      readonly panel: PanelId;
      readonly position: PagePoint;
      readonly sizePx: PageSize;
      readonly pagePx: PageSize;
    }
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
      readonly sizesPx: { readonly [Panel in PanelId]?: PageSize };
    };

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
        float(layout, action.panel, onPage(action.position, action.sizePx, action.pagePx)),
        action.panel,
      );
    case "returnToDock": {
      const floating = layout.floating.find(({ panel }) => panel === action.panel);
      return floating ? dock(layout, action.panel, floating.lastDockPlace) : layout;
    }
    case "bringToFront":
      return bringToFront(layout, action.panel);
    case "fitToPage":
      return fitToPage(layout, action.pagePx, action.sizesPx);
  }
}

export function isCollapsed(layout: Layout, panel: PanelId): boolean {
  return layout.collapsed.includes(panel);
}

/** Where a Floating Panel sits on the page, or undefined for a Docked Panel. */
export function floatingPosition(layout: Layout, panel: PanelId): PagePoint | undefined {
  return layout.floating.find((floating) => floating.panel === panel)?.position;
}

/** How far in front a Panel is: of two that overlap, the one in front has the higher number. */
export function stackLevel(layout: Layout, panel: PanelId): number {
  return layout.stack.indexOf(panel);
}

function bringToFront(layout: Layout, panel: PanelId): Layout {
  if (layout.stack.at(-1) === panel) return layout;
  return { ...layout, stack: [...layout.stack.filter((other) => other !== panel), panel] };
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
  const lastDockPlace =
    docked ?? layout.floating.find((floating) => floating.panel === panel)?.lastDockPlace;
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

function fitToPage(
  layout: Layout,
  page: PageSize,
  sizes: { readonly [Panel in PanelId]?: PageSize },
): Layout {
  let moved = false;
  const floating = layout.floating.map((floating) => {
    const size = sizes[floating.panel];
    if (!size) return floating;
    const position = onPage(floating.position, size, page);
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
 * The nearest point to `position` that keeps a Panel of `size` fully on the page. A Panel bigger
 * than the page keeps its top left in view, since that is where its title bar is.
 */
function onPage(position: PagePoint, size: PageSize, page: PageSize): PagePoint {
  return {
    xPx: Math.max(0, Math.min(position.xPx, page.widthPx - size.widthPx)),
    yPx: Math.max(0, Math.min(position.yPx, page.heightPx - size.heightPx)),
  };
}

function withoutPanel(docks: Layout["docks"], panel: PanelId): Layout["docks"] {
  return {
    left: docks.left.filter((docked) => docked !== panel),
    right: docks.right.filter((docked) => docked !== panel),
  };
}
