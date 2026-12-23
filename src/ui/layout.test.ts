import { describe, expect, it } from "vitest";
import {
  DEFAULT_LAYOUT,
  dropTarget,
  floatingPosition,
  FRONT_STACKING_INDEX,
  isCollapsed,
  layoutReducer,
  parseLayout,
  serialiseLayout,
  stackingIndex,
  type Layout,
  type PagePoint,
  type PageRect,
  type PanelId,
} from "./layout";

describe("the default Layout", () => {
  it("Docks the Species list then the Population Graph left, the Environment then the Species Card right", () => {
    expect(DEFAULT_LAYOUT.docks.left).toEqual(["speciesList", "population"]);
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
    expect(isCollapsed(collapsed, "speciesList")).toBe(false);
    expect(isCollapsed(collapsed, "speciesCard")).toBe(false);

    const expanded = layoutReducer(collapsed, { type: "toggleCollapsed", panel: "environment" });
    expect(isCollapsed(expanded, "environment")).toBe(false);
  });

  it("leaves every Panel Docked where it was", () => {
    const collapsed = layoutReducer(DEFAULT_LAYOUT, {
      type: "toggleCollapsed",
      panel: "speciesList",
    });
    expect(collapsed.docks).toEqual(DEFAULT_LAYOUT.docks);
  });
});

const PAGE = { widthPx: 1000, heightPx: 600 };
const SIZE = { widthPx: 200, heightPx: 150 };

describe("floating a Panel", () => {
  it("takes a Docked Panel out of its Dock to where it is put, and the Dock closes up", () => {
    const floated = layoutReducer(DEFAULT_LAYOUT, {
      type: "float",
      panel: "speciesList",
      panelPx: { xPx: 300, yPx: 120, ...SIZE },
      pagePx: PAGE,
    });
    expect(floated.docks.left).toEqual(["population"]);
    expect(floatingPosition(floated, "speciesList")).toEqual({ xPx: 300, yPx: 120 });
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
    const pastBottomRight = floatAt(DEFAULT_LAYOUT, "speciesList", { xPx: 950, yPx: 590 });
    expect(floatingPosition(pastBottomRight, "speciesList")).toEqual({ xPx: 800, yPx: 450 });
    const pastTopLeft = floatAt(DEFAULT_LAYOUT, "speciesList", { xPx: -40, yPx: -10 });
    expect(floatingPosition(pastTopLeft, "speciesList")).toEqual({ xPx: 0, yPx: 0 });
  });

  it("keeps the top left of a Panel bigger than the page in view, so its title bar stays in reach", () => {
    const floated = layoutReducer(DEFAULT_LAYOUT, {
      type: "float",
      panel: "speciesCard",
      panelPx: rect(50, 50, 1200, 900),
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
      floatAt(DEFAULT_LAYOUT, "speciesList", { xPx: 100, yPx: 100 }),
      "population",
      { xPx: 300, yPx: 100 },
    );
    const populationBack = layoutReducer(bothFloating, {
      type: "returnToDock",
      panel: "population",
    });
    expect(populationBack.docks.left).toEqual(["population"]);
    const bothBack = layoutReducer(populationBack, { type: "returnToDock", panel: "speciesList" });
    expect(bothBack.docks.left).toEqual(["speciesList", "population"]);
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
    expect(docked.docks.left).toEqual(["speciesList", "speciesCard", "population"]);
    expect(docked.docks.right).toEqual(["environment"]);
    expect(floatingPosition(docked, "speciesCard")).toBeUndefined();
  });

  it("reorders a Panel within its own Dock", () => {
    const docked = layoutReducer(DEFAULT_LAYOUT, {
      type: "dock",
      panel: "speciesList",
      place: { side: "left", index: 1 },
    });
    expect(docked.docks.left).toEqual(["population", "speciesList"]);
  });

  it("moves a Docked Panel across to the other Dock", () => {
    const docked = layoutReducer(DEFAULT_LAYOUT, {
      type: "dock",
      panel: "environment",
      place: { side: "left", index: 0 },
    });
    expect(docked.docks.left).toEqual(["environment", "speciesList", "population"]);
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
    expect(returned.docks.left).toEqual(["speciesList", "population", "environment"]);
  });
});

describe("finding where a dragged Panel would land", () => {
  // The Species Card Floating on a page 1000 wide, over the default Layout's other Panels, which
  // the Docks line up from just below the Toolbar with gaps of 12 between them.
  const cardFloating = floatAt(DEFAULT_LAYOUT, "speciesCard", { xPx: 400, yPx: 300 });
  const ON_PAGE = {
    docksPx: { left: rect(12, 50, 322, 300), right: rect(746, 50, 242, 150) },
    panelsPx: {
      speciesList: rect(12, 50, 242, 200),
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
    const allFloating = (["speciesList", "population", "environment"] as const).reduce(
      (layout, panel) => floatAt(layout, panel, { xPx: 400, yPx: 300 }),
      cardFloating,
    );
    const emptyDocks = { docksPx: { left: rect(12, 50, 0, 0), right: rect(988, 50, 0, 0) } };

    const left = dropTarget(allFloating, {
      panel: "speciesList",
      pointer: { xPx: 60, yPx: 70 },
      panelsPx: {},
      ...emptyDocks,
    });
    expect(left?.place).toEqual({ side: "left", index: 0 });
    expect(left?.line).toMatchObject({ xPx: 12, yPx: 50 });

    const right = dropTarget(allFloating, {
      panel: "speciesList",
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
      panel: "speciesList",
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
      dropTarget(DEFAULT_LAYOUT, { panel: "speciesList", pointer, ...ON_PAGE });
    expect(speciesDragged({ xPx: 900, yPx: 60 })?.place).toEqual({ side: "right", index: 0 });
    expect(speciesDragged({ xPx: 900, yPx: 220 })).toEqual({
      place: { side: "right", index: 2 },
      line: { xPx: 746, yPx: 200, widthPx: 242 },
    });
  });
});

describe("bringing a Panel to the front", () => {
  const ALL_PANELS: readonly PanelId[] = [
    "speciesList",
    "population",
    "environment",
    "speciesCard",
  ];

  function isInFrontOfAllOthers(layout: Layout, panel: PanelId): boolean {
    return ALL_PANELS.every(
      (other) => other === panel || stackingIndex(layout, panel) > stackingIndex(layout, other),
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
    const speciesFront = layoutReducer(cardFront, { type: "bringToFront", panel: "speciesList" });
    expect(stackingIndex(speciesFront, "speciesCard")).toBeGreaterThan(
      stackingIndex(speciesFront, "environment"),
    );
  });

  it("happens to a Panel as it floats", () => {
    const floated = floatAt(DEFAULT_LAYOUT, "population", { xPx: 0, yPx: 0 });
    expect(isInFrontOfAllOthers(floated, "population")).toBe(true);
  });

  it("leaves a stacking index in front of every Panel, for the Drop line", () => {
    const floated = floatAt(DEFAULT_LAYOUT, "speciesCard", { xPx: 0, yPx: 0 });
    for (const panel of ALL_PANELS) {
      expect(stackingIndex(floated, panel)).toBeLessThan(FRONT_STACKING_INDEX);
    }
  });

  it("leaves the Layout as it is when the Panel is already in front", () => {
    const fronted = layoutReducer(DEFAULT_LAYOUT, { type: "bringToFront", panel: "speciesList" });
    expect(layoutReducer(fronted, { type: "bringToFront", panel: "speciesList" })).toBe(fronted);
  });
});

describe("fitting the Layout to the page", () => {
  const twoFloating = floatAt(
    floatAt(DEFAULT_LAYOUT, "speciesList", { xPx: 700, yPx: 400 }),
    "environment",
    { xPx: 50, yPx: 420 },
  );

  it("pulls every Floating Panel fully back on-screen when the page shrinks", () => {
    const fitted = layoutReducer(twoFloating, {
      type: "fitToPage",
      pagePx: { widthPx: 600, heightPx: 450 },
      sizesPx: { speciesList: SIZE, environment: SIZE },
    });
    expect(floatingPosition(fitted, "speciesList")).toEqual({ xPx: 400, yPx: 300 });
    expect(floatingPosition(fitted, "environment")).toEqual({ xPx: 50, yPx: 300 });
    expect(fitted.docks).toEqual(twoFloating.docks);
  });

  it("leaves a Floating Panel with no size where it is, since it isn't showing", () => {
    const fitted = layoutReducer(twoFloating, {
      type: "fitToPage",
      pagePx: { widthPx: 600, heightPx: 450 },
      sizesPx: { environment: SIZE },
    });
    expect(floatingPosition(fitted, "speciesList")).toEqual({ xPx: 700, yPx: 400 });
  });

  it("leaves the Layout as it is when every Floating Panel already fits", () => {
    const fitted = layoutReducer(twoFloating, {
      type: "fitToPage",
      pagePx: PAGE,
      sizesPx: { speciesList: SIZE, environment: SIZE },
    });
    expect(fitted).toBe(twoFloating);
  });
});

describe("saving the Layout", () => {
  it("restores a rearranged, collapsed and Floating Layout just as it was saved", () => {
    const rearranged = layoutReducer(DEFAULT_LAYOUT, {
      type: "dock",
      panel: "population",
      place: { side: "right", index: 0 },
    });
    // Floated from below the Population Graph, so not from its default place.
    const floated = floatAt(rearranged, "environment", { xPx: 400, yPx: 50 });
    const arranged = layoutReducer(
      layoutReducer(floated, { type: "toggleCollapsed", panel: "speciesList" }),
      { type: "bringToFront", panel: "population" },
    );
    expect(parseLayout(serialiseLayout(arranged))).toEqual(arranged);
  });

  it("starts from the default Layout when none was saved", () => {
    expect(parseLayout(null)).toEqual(DEFAULT_LAYOUT);
  });

  it("falls back to the default Layout, without throwing, when the saved one is corrupt", () => {
    for (const corrupt of ["", "{", "not a Layout", "null", "42", '"speciesList"', "[]", "{}"]) {
      expect(parseLayout(corrupt)).toEqual(DEFAULT_LAYOUT);
    }
  });

  it("falls back to the default Layout when it was saved by a version that arranged Panels differently", () => {
    const saved = JSON.parse(
      serialiseLayout(floatAt(DEFAULT_LAYOUT, "speciesList", { xPx: 300, yPx: 120 })),
    );
    expect(parseLayout(JSON.stringify({ ...saved, version: 0 }))).toEqual(DEFAULT_LAYOUT);
    expect(parseLayout(JSON.stringify({ ...saved, version: undefined }))).toEqual(DEFAULT_LAYOUT);
  });

  it("puts a Panel the saved Layout lacks, as from before that Panel existed, in its default place", () => {
    const saved = savedLayout({
      docks: { left: ["population"], right: ["speciesCard"] },
      floating: [
        {
          panel: "speciesList",
          position: { xPx: 300, yPx: 120 },
          lastDockPlace: { side: "left", index: 0 },
        },
      ],
      stackingOrder: ["population", "speciesList", "speciesCard"],
      collapsed: ["population"],
    });
    const parsed = parseLayout(saved);
    expect(parsed.docks).toEqual({ left: ["population"], right: ["environment", "speciesCard"] });
    expect(floatingPosition(parsed, "speciesList")).toEqual({ xPx: 300, yPx: 120 });
    expect(parsed.stackingOrder).toEqual([
      "environment",
      "population",
      "speciesList",
      "speciesCard",
    ]);
    expect(parsed.collapsed).toEqual(["population"]);
  });

  it("drops Panels it doesn't know, and keeps a Panel saved in two places in the first", () => {
    const parsed = parseLayout(
      savedLayout({
        docks: {
          left: ["speciesList", "minimap", "population"],
          right: ["speciesCard", "speciesList", 7],
        },
        floating: [
          {
            panel: "population",
            position: { xPx: 5, yPx: 5 },
            lastDockPlace: { side: "left", index: 1 },
          },
          {
            panel: "ghost",
            position: { xPx: 5, yPx: 5 },
            lastDockPlace: { side: "left", index: 0 },
          },
        ],
        stackingOrder: [
          "ghost",
          "speciesCard",
          "speciesCard",
          "speciesList",
          "population",
          "environment",
        ],
        collapsed: ["ghost", "environment", "environment"],
      }),
    );
    expect(parsed.docks).toEqual({
      left: ["speciesList", "population"],
      right: ["environment", "speciesCard"],
    });
    expect(parsed.floating).toEqual([]);
    expect(parsed.stackingOrder).toEqual([
      "speciesCard",
      "speciesList",
      "population",
      "environment",
    ]);
    expect(parsed.collapsed).toEqual(["environment"]);
  });

  it("Docks a Floating Panel whose saved position is unreadable in its default place", () => {
    // JSON has no Infinity, but reads a number too big for a double as one.
    const tooBig = "TOO_BIG";
    for (const position of [
      undefined,
      null,
      { xPx: "300", yPx: 120 },
      { xPx: 300 },
      7,
      { xPx: tooBig, yPx: 0 },
    ]) {
      const parsed = parseLayout(
        savedLayout({
          ...DEFAULT_LAYOUT,
          docks: { left: ["population"], right: ["environment", "speciesCard"] },
          floating: [
            { panel: "speciesList", position, lastDockPlace: { side: "right", index: 2 } },
          ],
        }).replace(`"${tooBig}"`, "1e999"),
      );
      expect(parsed.docks).toEqual(DEFAULT_LAYOUT.docks);
      expect(parsed.floating).toEqual([]);
    }
  });

  it("returns a Floating Panel whose saved Dock place is unreadable to its default place", () => {
    for (const lastDockPlace of [
      undefined,
      { side: "top", index: 0 },
      // Left, where a bad index would still put it somewhere other than its default place.
      { side: "left", index: -1 },
      { side: "left", index: 0.5 },
    ]) {
      const parsed = parseLayout(
        savedLayout({
          ...DEFAULT_LAYOUT,
          docks: { left: ["speciesList", "population"], right: ["speciesCard"] },
          floating: [{ panel: "environment", position: { xPx: 40, yPx: 60 }, lastDockPlace }],
        }),
      );
      expect(floatingPosition(parsed, "environment")).toEqual({ xPx: 40, yPx: 60 });
      expect(layoutReducer(parsed, { type: "returnToDock", panel: "environment" }).docks).toEqual(
        DEFAULT_LAYOUT.docks,
      );
    }
  });

  it("falls back to the default for each part it cannot read, keeping the parts it can", () => {
    const parsed = parseLayout(
      savedLayout({
        docks: "left",
        floating: [
          {
            panel: "speciesCard",
            position: { xPx: 40, yPx: 60 },
            lastDockPlace: { side: "right", index: 1 },
          },
        ],
        stackingOrder: { front: "speciesList" },
        collapsed: null,
      }),
    );
    expect(parsed.docks).toEqual({ left: ["speciesList", "population"], right: ["environment"] });
    expect(floatingPosition(parsed, "speciesCard")).toEqual({ xPx: 40, yPx: 60 });
    expect(parsed.stackingOrder).toEqual(DEFAULT_LAYOUT.stackingOrder);
    expect(parsed.collapsed).toEqual([]);
  });

  it("is pulled fully onto a smaller page than the one it was saved on", () => {
    const savedOnLargePage = layoutReducer(DEFAULT_LAYOUT, {
      type: "float",
      panel: "speciesCard",
      panelPx: { xPx: 1700, yPx: 900, ...SIZE },
      pagePx: { widthPx: 1920, heightPx: 1080 },
    });
    const fitted = layoutReducer(parseLayout(serialiseLayout(savedOnLargePage)), {
      type: "fitToPage",
      pagePx: { widthPx: 768, heightPx: 400 },
      sizesPx: { speciesCard: SIZE },
    });
    expect(floatingPosition(fitted, "speciesCard")).toEqual({ xPx: 568, yPx: 250 });
  });
});

describe("resetting the Layout", () => {
  it("Docks every Panel in its default place, expanded, with nothing Floating, and so it reloads", () => {
    const arranged = layoutReducer(
      layoutReducer(floatAt(DEFAULT_LAYOUT, "speciesList", { xPx: 300, yPx: 120 }), {
        type: "dock",
        panel: "speciesCard",
        place: { side: "left", index: 0 },
      }),
      { type: "toggleCollapsed", panel: "environment" },
    );
    const reset = layoutReducer(arranged, { type: "reset" });
    expect(reset).toEqual(DEFAULT_LAYOUT);
    expect(parseLayout(serialiseLayout(reset))).toEqual(DEFAULT_LAYOUT);
  });
});

/** A Layout saved as by this code, with whatever parts are given. */
function savedLayout(parts: Record<string, unknown>): string {
  return JSON.stringify({ ...JSON.parse(serialiseLayout(DEFAULT_LAYOUT)), ...parts });
}

function floatAt(layout: Layout, panel: PanelId, position: PagePoint): Layout {
  return layoutReducer(layout, {
    type: "float",
    panel,
    panelPx: { ...position, ...SIZE },
    pagePx: PAGE,
  });
}

function rect(xPx: number, yPx: number, widthPx: number, heightPx: number): PageRect {
  return { xPx, yPx, widthPx, heightPx };
}
