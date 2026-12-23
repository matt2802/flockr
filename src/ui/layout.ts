/**
 * The Layout: how the Panels are arranged over the World. It belongs to the UI alone, as plain data
 * that never enters the sim core. This module stays free of React and the DOM so that it can be
 * tested on its own; App renders it.
 */

export type PanelId = "species" | "population" | "environment" | "speciesCard";

export type DockSide = "left" | "right";

export const DOCK_SIDES: readonly DockSide[] = ["left", "right"];

export interface Layout {
  /** Each Dock's Panels, top to bottom. */
  readonly docks: { readonly [Side in DockSide]: readonly PanelId[] };
  /** The Panels shrunk to just their title bar. */
  readonly collapsed: readonly PanelId[];
}

export const DEFAULT_LAYOUT: Layout = {
  docks: { left: ["species", "population"], right: ["environment", "speciesCard"] },
  collapsed: [],
};

/** A change the user makes to the Layout. */
export type LayoutAction = { readonly type: "toggleCollapsed"; readonly panel: PanelId };

export function layoutReducer(layout: Layout, action: LayoutAction): Layout {
  switch (action.type) {
    case "toggleCollapsed":
      return {
        ...layout,
        collapsed: isCollapsed(layout, action.panel)
          ? layout.collapsed.filter((panel) => panel !== action.panel)
          : [...layout.collapsed, action.panel],
      };
  }
}

export function isCollapsed(layout: Layout, panel: PanelId): boolean {
  return layout.collapsed.includes(panel);
}
