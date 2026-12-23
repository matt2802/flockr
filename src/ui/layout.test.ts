import { describe, expect, it } from "vitest";
import {
  DEFAULT_LAYOUT,
  dropTarget,
  floatingPosition,
  isCollapsed,
  layoutReducer,
  stackLevel,
  type Layout,
  type PagePoint,
  type PageRect,
  type PanelId,
} from "./layout";

describe("the default Layout", () => {
  it("Docks the Species list then the Population Graph left, the Environment then the Species Card right", () => {
    expect(DEFAULT_LAYOUT.docks.left).toEqual(["species", "population"]);
    expect(DEFAULT_LAYOUT.docks.right).toEqual(["environment", "speciesCard"]);
  });
});

describe("collapsing a Panel", () => {
  it("shrinks that Panel alone to its title bar, and collapsing it again expands it", () => {
    const collapsed = layoutReducer(DEFAULT_LAYOUT, {
      type: "toggleCollapsed",
      panel: "environment",
    });
    expect(isCollapsed(collapsed, "environment")).toBe(true);
    expect(isCollapsed(collapsed, "species")).toBe(false);
    expect(isCollapsed(collapsed, "speciesCard")).toBe(false);

    const expanded = layoutReducer(collapsed, { type: "toggleCollapsed", panel: "environment" });
    expect(isCollapsed(expanded, "environment")).toBe(false);
  });

  it("leaves every Panel Docked where it was", () => {
    const collapsed = layoutReducer(DEFAULT_LAYOUT, { type: "toggleCollapsed", panel: "species" });
    expect(collapsed.docks).toEqual(DEFAULT_LAYOUT.docks);
  });
});

const PAGE = { widthPx: 1000, heightPx: 600 };
const SIZE = { widthPx: 200, heightPx: 150 };

describe("floating a Panel", () => {
  it("takes a Docked Panel out of its Dock to where it is put, and the Dock closes up", () => {
    const floated = layoutReducer(DEFAULT_LAYOUT, {
      type: "float",
      panel: "species",
      position: { xPx: 300, yPx: 120 },
      sizePx: SIZE,
      pagePx: PAGE,
    });
    expect(floated.docks.left).toEqual(["population"]);
    expect(floatingPosition(floated, "species")).toEqual({ xPx: 300, yPx: 120 });
    expect(floatingPosition(floated, "population")).toBeUndefined();
  });

  it("moves a Floating Panel to where it is put, leaving the Docks as they were", () => {
    const floated = floatAt(DEFAULT_LAYOUT, "environment", { xPx: 400, yPx: 50 });
    const moved = floatAt(floated, "environment", { xPx: 120, yPx: 300 });
    expect(floatingPosition(moved, "environment")).toEqual({ xPx: 120, yPx: 300 });
    expect(moved.docks).toEqual(floated.docks);
    expect(moved.floating).toHaveLength(1);
  });

  it("keeps a Floating Panel fully on the page, however far past an edge it is put", () => {
    const pastBottomRight = floatAt(DEFAULT_LAYOUT, "species", { xPx: 950, yPx: 590 });
    expect(floatingPosition(pastBottomRight, "species")).toEqual({ xPx: 800, yPx: 450 });
    const pastTopLeft = floatAt(DEFAULT_LAYOUT, "species", { xPx: -40, yPx: -10 });
    expect(floatingPosition(pastTopLeft, "species")).toEqual({ xPx: 0, yPx: 0 });
  });

  it("keeps the top left of a Panel bigger than the page in view, so its title bar stays in reach", () => {
    const floated = layoutReducer(DEFAULT_LAYOUT, {
      type: "float",
      panel: "speciesCard",
      position: { xPx: 50, yPx: 50 },
      sizePx: { widthPx: 1200, heightPx: 900 },
      pagePx: PAGE,
    });
    expect(floatingPosition(floated, "speciesCard")).toEqual({ xPx: 0, yPx: 0 });
  });
});

describe("returning a Panel to its Dock", () => {
  it("Docks a Floating Panel back in the place it last had", () => {
    const floated = floatAt(DEFAULT_LAYOUT, "speciesCard", { xPx: 100, yPx: 100 });
    const moved = floatAt(floated, "speciesCard", { xPx: 500, yPx: 300 });
    const returned = layoutReducer(moved, { type: "returnToDock", panel: "speciesCard" });
    expect(returned.docks).toEqual(DEFAULT_LAYOUT.docks);
    expect(floatingPosition(returned, "speciesCard")).toBeUndefined();
  });

  it("puts it at the foot of its Dock when the Panels that sat above it have left", () => {
    const bothFloating = floatAt(
      floatAt(DEFAULT_LAYOUT, "species", { xPx: 100, yPx: 100 }),
      "population",
      { xPx: 300, yPx: 100 },
    );
    const populationBack = layoutReducer(bothFloating, {
      type: "returnToDock",
      panel: "population",
    });
    expect(populationBack.docks.left).toEqual(["population"]);
    const bothBack = layoutReducer(populationBack, { type: "returnToDock", panel: "species" });
    expect(bothBack.docks.left).toEqual(["species", "population"]);
  });

  it("leaves a Docked Panel where it is", () => {
    const returned = layoutReducer(DEFAULT_LAYOUT, { type: "returnToDock", panel: "environment" });
    expect(returned.docks).toEqual(DEFAULT_LAYOUT.docks);
  });
});

describe("dropping a Panel on a Dock", () => {
  it("Docks a Floating Panel at the spot it is dropped", () => {
    const floated = floatAt(DEFAULT_LAYOUT, "speciesCard", { xPx: 400, yPx: 300 });
    const docked = layoutReducer(floated, {
      type: "dock",
      panel: "speciesCard",
      place: { side: "left", index: 1 },
    });
    expect(docked.docks.left).toEqual(["species", "speciesCard", "population"]);
    expect(docked.docks.right).toEqual(["environment"]);
    expect(floatingPosition(docked, "speciesCard")).toBeUndefined();
  });

  it("reorders a Panel within its own Dock", () => {
    const docked = layoutReducer(DEFAULT_LAYOUT, {
      type: "dock",
      panel: "species",
      place: { side: "left", index: 1 },
    });
    expect(docked.docks.left).toEqual(["population", "species"]);
  });

  it("moves a Docked Panel across to the other Dock", () => {
    const docked = layoutReducer(DEFAULT_LAYOUT, {
      type: "dock",
      panel: "environment",
      place: { side: "left", index: 0 },
    });
    expect(docked.docks.left).toEqual(["environment", "species", "population"]);
    expect(docked.docks.right).toEqual(["speciesCard"]);
  });

  it("then returns the Panel to its new place when it is floated and its dock button pressed", () => {
    const moved = layoutReducer(DEFAULT_LAYOUT, {
      type: "dock",
      panel: "environment",
      place: { side: "left", index: 2 },
    });
    const floated = floatAt(moved, "environment", { xPx: 400, yPx: 300 });
    const returned = layoutReducer(floated, { type: "returnToDock", panel: "environment" });
    expect(returned.docks.left).toEqual(["species", "population", "environment"]);
  });
});

describe("finding where a dragged Panel would land", () => {
  // The Species Card Floating on a page 1000 wide, over the default Layout's other Panels, which
  // the Docks stack from just below the Toolbar with gaps of 12 between them.
  const cardFloating = floatAt(DEFAULT_LAYOUT, "speciesCard", { xPx: 400, yPx: 300 });
  const ON_PAGE = {
    docksPx: { left: rect(12, 50, 322, 300), right: rect(746, 50, 242, 150) },
    panelsPx: {
      species: rect(12, 50, 242, 200),
      population: rect(12, 262, 322, 88),
      environment: rect(746, 50, 242, 150),
    },
  };

  function cardDroppedAt(pointer: PagePoint) {
    return dropTarget(cardFloating, { panel: "speciesCard", pointer, ...ON_PAGE });
  }

  it("lands above a Docked Panel when over its upper half, with the line at its top", () => {
    expect(cardDroppedAt({ xPx: 100, yPx: 90 })).toEqual({
      place: { side: "left", index: 0 },
      line: { xPx: 12, yPx: 50, widthPx: 322 },
    });
  });

  it("lands between two Docked Panels when over the lower half of the upper one, with the line in the gap", () => {
    expect(cardDroppedAt({ xPx: 100, yPx: 200 })).toEqual({
      place: { side: "left", index: 1 },
      line: { xPx: 12, yPx: 256, widthPx: 322 },
    });
  });

  it("lands at the foot of a Dock when just below its last Panel, so a short Dock is easy to drop on", () => {
    expect(cardDroppedAt({ xPx: 100, yPx: 380 })).toEqual({
      place: { side: "left", index: 2 },
      line: { xPx: 12, yPx: 350, widthPx: 322 },
    });
  });

  it("stays Floating when dropped on the World away from the Docks", () => {
    expect(cardDroppedAt({ xPx: 500, yPx: 300 })).toBeUndefined();
    expect(cardDroppedAt({ xPx: 100, yPx: 500 })).toBeUndefined();
  });

  it("lands in an empty Dock when near its top, by the page's edge, with the line along that edge", () => {
    const allFloating = (["species", "population", "environment"] as const).reduce(
      (layout, panel) => floatAt(layout, panel, { xPx: 400, yPx: 300 }),
      cardFloating,
    );
    const emptyDocks = { docksPx: { left: rect(12, 50, 0, 0), right: rect(988, 50, 0, 0) } };

    const left = dropTarget(allFloating, {
      panel: "species",
      pointer: { xPx: 60, yPx: 70 },
      panelsPx: {},
      ...emptyDocks,
    });
    expect(left?.place).toEqual({ side: "left", index: 0 });
    expect(left?.line).toMatchObject({ xPx: 12, yPx: 50 });

    const right = dropTarget(allFloating, {
      panel: "species",
      pointer: { xPx: 940, yPx: 70 },
      panelsPx: {},
      ...emptyDocks,
    });
    expect(right?.place).toEqual({ side: "right", index: 0 });
    expect(right && right.line.xPx + right.line.widthPx).toBe(988);
    expect(right?.line.yPx).toBe(50);
  });

  it("reorders a Docked Panel among the others in its Dock, paying no heed to its own box", () => {
    const speciesDragged = dropTarget(DEFAULT_LAYOUT, {
      panel: "species",
      pointer: { xPx: 100, yPx: 330 },
      docksPx: ON_PAGE.docksPx,
      panelsPx: ON_PAGE.panelsPx,
    });
    expect(speciesDragged).toEqual({
      place: { side: "left", index: 1 },
      line: { xPx: 12, yPx: 350, widthPx: 322 },
    });
  });

  it("moves a Panel to the other Dock, counting the Panels there with nothing to show", () => {
    // The Species Card is Docked under the Environment, but shows nothing while no Species is selected.
    const speciesDragged = (pointer: PagePoint) =>
      dropTarget(DEFAULT_LAYOUT, { panel: "species", pointer, ...ON_PAGE });
    expect(speciesDragged({ xPx: 900, yPx: 60 })?.place).toEqual({ side: "right", index: 0 });
    expect(speciesDragged({ xPx: 900, yPx: 220 })).toEqual({
      place: { side: "right", index: 2 },
      line: { xPx: 746, yPx: 200, widthPx: 242 },
    });
  });
});

describe("bringing a Panel to the front", () => {
  const ALL_PANELS: readonly PanelId[] = ["species", "population", "environment", "speciesCard"];

  function isInFrontOfAllOthers(layout: Layout, panel: PanelId): boolean {
    return ALL_PANELS.every(
      (other) => other === panel || stackLevel(layout, panel) > stackLevel(layout, other),
    );
  }

  it("puts the Panel in front of every other, Docked or Floating", () => {
    const floated = floatAt(DEFAULT_LAYOUT, "speciesCard", { xPx: 0, yPx: 0 });
    for (const panel of ALL_PANELS) {
      const fronted = layoutReducer(floated, { type: "bringToFront", panel });
      expect(isInFrontOfAllOthers(fronted, panel)).toBe(true);
    }
  });

  it("keeps the order of the Panels behind it", () => {
    const cardFront = layoutReducer(DEFAULT_LAYOUT, { type: "bringToFront", panel: "speciesCard" });
    const speciesFront = layoutReducer(cardFront, { type: "bringToFront", panel: "species" });
    expect(stackLevel(speciesFront, "speciesCard")).toBeGreaterThan(
      stackLevel(speciesFront, "environment"),
    );
  });

  it("happens to a Panel as it floats", () => {
    const floated = floatAt(DEFAULT_LAYOUT, "population", { xPx: 0, yPx: 0 });
    expect(isInFrontOfAllOthers(floated, "population")).toBe(true);
  });

  it("leaves the Layout as it is when the Panel is already in front", () => {
    const fronted = layoutReducer(DEFAULT_LAYOUT, { type: "bringToFront", panel: "species" });
    expect(layoutReducer(fronted, { type: "bringToFront", panel: "species" })).toBe(fronted);
  });
});

describe("fitting the Layout to the page", () => {
  const twoFloating = floatAt(
    floatAt(DEFAULT_LAYOUT, "species", { xPx: 700, yPx: 400 }),
    "environment",
    { xPx: 50, yPx: 420 },
  );

  it("pulls every Floating Panel fully back on-screen when the page shrinks", () => {
    const fitted = layoutReducer(twoFloating, {
      type: "fitToPage",
      pagePx: { widthPx: 600, heightPx: 450 },
      sizesPx: { species: SIZE, environment: SIZE },
    });
    expect(floatingPosition(fitted, "species")).toEqual({ xPx: 400, yPx: 300 });
    expect(floatingPosition(fitted, "environment")).toEqual({ xPx: 50, yPx: 300 });
    expect(fitted.docks).toEqual(twoFloating.docks);
  });

  it("leaves a Floating Panel with no size where it is, since it isn't showing", () => {
    const fitted = layoutReducer(twoFloating, {
      type: "fitToPage",
      pagePx: { widthPx: 600, heightPx: 450 },
      sizesPx: { environment: SIZE },
    });
    expect(floatingPosition(fitted, "species")).toEqual({ xPx: 700, yPx: 400 });
  });

  it("leaves the Layout as it is when every Floating Panel already fits", () => {
    const fitted = layoutReducer(twoFloating, {
      type: "fitToPage",
      pagePx: PAGE,
      sizesPx: { species: SIZE, environment: SIZE },
    });
    expect(fitted).toBe(twoFloating);
  });
});

function floatAt(layout: Layout, panel: PanelId, position: PagePoint): Layout {
  return layoutReducer(layout, { type: "float", panel, position, sizePx: SIZE, pagePx: PAGE });
}

function rect(xPx: number, yPx: number, widthPx: number, heightPx: number): PageRect {
  return { xPx, yPx, widthPx, heightPx };
}
