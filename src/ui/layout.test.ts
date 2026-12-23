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
  it("Docks the controls left, the Tools then the Environment, and the Species right, the Population Graph then the Species Panel", () => {
    expect(DEFAULT_LAYOUT.docks.left).toEqual(["tools", "environment"]);
    expect(DEFAULT_LAYOUT.docks.right).toEqual(["population", "species"]);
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
    expect(isCollapsed(collapsed, "population")).toBe(false);

    const expanded = layoutReducer(collapsed, { type: "toggleCollapsed", panel: "environment" });
    expect(isCollapsed(expanded, "environment")).toBe(false);
  });

  it("leaves every Panel Docked where it was", () => {
    const collapsed = layoutReducer(DEFAULT_LAYOUT, {
      type: "toggleCollapsed",
      panel: "species",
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
      panel: "species",
      panelPx: { xPx: 300, yPx: 120, ...SIZE },
      pagePx: PAGE,
    });
    expect(floated.docks.right).toEqual(["population"]);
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
      panel: "population",
      panelPx: rect(50, 50, 1200, 900),
      pagePx: PAGE,
    });
    expect(floatingPosition(floated, "population")).toEqual({ xPx: 0, yPx: 0 });
  });
});

describe("returning a Panel to its Dock", () => {
  it("Docks a Floating Panel back in the place it last had", () => {
    const floated = floatAt(DEFAULT_LAYOUT, "population", { xPx: 100, yPx: 100 });
    const moved = floatAt(floated, "population", { xPx: 500, yPx: 300 });
    const returned = layoutReducer(moved, { type: "returnToDock", panel: "population" });
    expect(returned.docks).toEqual(DEFAULT_LAYOUT.docks);
    expect(floatingPosition(returned, "population")).toBeUndefined();
  });

  it("puts it at the foot of its Dock when the Panels that sat above it have left", () => {
    const bothFloating = floatAt(
      floatAt(DEFAULT_LAYOUT, "tools", { xPx: 100, yPx: 100 }),
      "environment",
      { xPx: 300, yPx: 100 },
    );
    const environmentBack = layoutReducer(bothFloating, {
      type: "returnToDock",
      panel: "environment",
    });
    expect(environmentBack.docks.left).toEqual(["environment"]);
    const bothBack = layoutReducer(environmentBack, { type: "returnToDock", panel: "tools" });
    expect(bothBack.docks.left).toEqual(["tools", "environment"]);
  });

  it("leaves a Docked Panel where it is", () => {
    const returned = layoutReducer(DEFAULT_LAYOUT, { type: "returnToDock", panel: "environment" });
    expect(returned.docks).toEqual(DEFAULT_LAYOUT.docks);
  });
});

describe("dropping a Panel on a Dock", () => {
  it("Docks a Floating Panel at the spot it is dropped", () => {
    const floated = floatAt(DEFAULT_LAYOUT, "population", { xPx: 400, yPx: 300 });
    const docked = layoutReducer(floated, {
      type: "dock",
      panel: "population",
      place: { side: "left", index: 1 },
    });
    expect(docked.docks.left).toEqual(["tools", "population", "environment"]);
    expect(docked.docks.right).toEqual(["species"]);
    expect(floatingPosition(docked, "population")).toBeUndefined();
  });

  it("reorders a Panel within its own Dock", () => {
    const docked = layoutReducer(DEFAULT_LAYOUT, {
      type: "dock",
      panel: "tools",
      place: { side: "left", index: 1 },
    });
    expect(docked.docks.left).toEqual(["environment", "tools"]);
  });

  it("moves a Docked Panel across to the other Dock", () => {
    const docked = layoutReducer(DEFAULT_LAYOUT, {
      type: "dock",
      panel: "population",
      place: { side: "left", index: 0 },
    });
    expect(docked.docks.left).toEqual(["population", "tools", "environment"]);
    expect(docked.docks.right).toEqual(["species"]);
  });

  it("then returns the Panel to its new place when it is floated and its dock button pressed", () => {
    const moved = layoutReducer(DEFAULT_LAYOUT, {
      type: "dock",
      panel: "population",
      place: { side: "left", index: 2 },
    });
    const floated = floatAt(moved, "population", { xPx: 400, yPx: 300 });
    const returned = layoutReducer(floated, { type: "returnToDock", panel: "population" });
    expect(returned.docks.left).toEqual(["tools", "environment", "population"]);
  });
});

describe("finding where a dragged Panel would land", () => {
  // The Species Panel Floating on a page 1000 wide, over the default Layout's other Panels, which
  // the Docks line up from just below the Toolbar with gaps of 12 between them.
  const listFloating = floatAt(DEFAULT_LAYOUT, "species", { xPx: 400, yPx: 300 });
  const ON_PAGE = {
    docksPx: { left: rect(12, 50, 322, 300), right: rect(746, 50, 242, 150) },
    panelsPx: {
      tools: rect(12, 50, 242, 200),
      environment: rect(12, 262, 322, 88),
      population: rect(746, 50, 242, 150),
    },
  };

  function listDroppedAt(pointer: PagePoint) {
    return dropTarget(listFloating, { panel: "species", pointer, ...ON_PAGE });
  }

  it("lands above a Docked Panel when over its upper half, with the line at its top", () => {
    expect(listDroppedAt({ xPx: 100, yPx: 90 })).toEqual({
      place: { side: "left", index: 0 },
      line: { xPx: 12, yPx: 50, widthPx: 322 },
    });
  });

  it("lands between two Docked Panels when over the lower half of the upper one, with the line in the gap", () => {
    expect(listDroppedAt({ xPx: 100, yPx: 200 })).toEqual({
      place: { side: "left", index: 1 },
      line: { xPx: 12, yPx: 256, widthPx: 322 },
    });
  });

  it("lands at the foot of a Dock when just below its last Panel, so a short Dock is easy to drop on", () => {
    expect(listDroppedAt({ xPx: 100, yPx: 380 })).toEqual({
      place: { side: "left", index: 2 },
      line: { xPx: 12, yPx: 350, widthPx: 322 },
    });
  });

  it("stays Floating when dropped on the World away from the Docks", () => {
    expect(listDroppedAt({ xPx: 500, yPx: 300 })).toBeUndefined();
    expect(listDroppedAt({ xPx: 100, yPx: 500 })).toBeUndefined();
  });

  it("lands in an empty Dock when near its top, by the page's edge, with the line along that edge", () => {
    const allFloating = (["tools", "environment", "population"] as const).reduce(
      (layout, panel) => floatAt(layout, panel, { xPx: 400, yPx: 300 }),
      listFloating,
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
    const toolsDragged = dropTarget(DEFAULT_LAYOUT, {
      panel: "tools",
      pointer: { xPx: 100, yPx: 330 },
      docksPx: ON_PAGE.docksPx,
      panelsPx: ON_PAGE.panelsPx,
    });
    expect(toolsDragged).toEqual({
      place: { side: "left", index: 1 },
      line: { xPx: 12, yPx: 350, widthPx: 322 },
    });
  });

  it("moves a Panel to the other Dock, counting the Panels there with nothing to show", () => {
    // The Environment is Docked under the Tools, but shows nothing until the World's first
    // snapshot.
    const populationDragged = (pointer: PagePoint) =>
      dropTarget(listFloating, {
        panel: "population",
        pointer,
        docksPx: ON_PAGE.docksPx,
        panelsPx: { tools: ON_PAGE.panelsPx.tools, population: ON_PAGE.panelsPx.population },
      });
    expect(populationDragged({ xPx: 100, yPx: 60 })?.place).toEqual({ side: "left", index: 0 });
    expect(populationDragged({ xPx: 100, yPx: 280 })).toEqual({
      place: { side: "left", index: 2 },
      line: { xPx: 12, yPx: 250, widthPx: 322 },
    });
  });
});

describe("bringing a Panel to the front", () => {
  const ALL_PANELS: readonly PanelId[] = ["tools", "species", "population", "environment"];

  function isInFrontOfAllOthers(layout: Layout, panel: PanelId): boolean {
    return ALL_PANELS.every(
      (other) => other === panel || stackingIndex(layout, panel) > stackingIndex(layout, other),
    );
  }

  it("puts the Panel in front of every other, Docked or Floating", () => {
    const floated = floatAt(DEFAULT_LAYOUT, "population", { xPx: 0, yPx: 0 });
    for (const panel of ALL_PANELS) {
      const fronted = layoutReducer(floated, { type: "bringToFront", panel });
      expect(isInFrontOfAllOthers(fronted, panel)).toBe(true);
    }
  });

  it("keeps the order of the Panels behind it", () => {
    const toolsFront = layoutReducer(DEFAULT_LAYOUT, { type: "bringToFront", panel: "tools" });
    const speciesFront = layoutReducer(toolsFront, { type: "bringToFront", panel: "species" });
    expect(stackingIndex(speciesFront, "tools")).toBeGreaterThan(
      stackingIndex(speciesFront, "environment"),
    );
  });

  it("happens to a Panel as it floats", () => {
    const floated = floatAt(DEFAULT_LAYOUT, "population", { xPx: 0, yPx: 0 });
    expect(isInFrontOfAllOthers(floated, "population")).toBe(true);
  });

  it("leaves a stacking index in front of every Panel, for the Drop line", () => {
    const floated = floatAt(DEFAULT_LAYOUT, "population", { xPx: 0, yPx: 0 });
    for (const panel of ALL_PANELS) {
      expect(stackingIndex(floated, panel)).toBeLessThan(FRONT_STACKING_INDEX);
    }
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
      layoutReducer(floated, { type: "toggleCollapsed", panel: "species" }),
      { type: "bringToFront", panel: "population" },
    );
    expect(parseLayout(serialiseLayout(arranged))).toEqual(arranged);
  });

  it("starts from the default Layout when none was saved", () => {
    expect(parseLayout(null)).toEqual(DEFAULT_LAYOUT);
  });

  it("falls back to the default Layout, without throwing, when the saved one is corrupt", () => {
    for (const corrupt of ["", "{", "not a Layout", "null", "42", '"species"', "[]", "{}"]) {
      expect(parseLayout(corrupt)).toEqual(DEFAULT_LAYOUT);
    }
  });

  it("falls back to the default Layout when it was saved by a version that arranged Panels differently", () => {
    const saved = JSON.parse(
      serialiseLayout(floatAt(DEFAULT_LAYOUT, "species", { xPx: 300, yPx: 120 })),
    );
    expect(parseLayout(JSON.stringify({ ...saved, version: 0 }))).toEqual(DEFAULT_LAYOUT);
    expect(parseLayout(JSON.stringify({ ...saved, version: undefined }))).toEqual(DEFAULT_LAYOUT);
  });

  it("puts a Panel the saved Layout lacks, as from before that Panel existed, in its default place", () => {
    // Saved before the Tools had a Panel, when the Species led the Left Dock.
    const saved = savedLayout({
      docks: { left: ["population"], right: ["environment"] },
      floating: [
        {
          panel: "species",
          position: { xPx: 300, yPx: 120 },
          lastDockPlace: { side: "left", index: 0 },
        },
      ],
      stackingOrder: ["environment", "population", "species"],
      collapsed: ["population"],
    });
    const parsed = parseLayout(saved);
    expect(parsed.docks).toEqual({
      left: ["tools", "population"],
      right: ["environment"],
    });
    expect(floatingPosition(parsed, "species")).toEqual({ xPx: 300, yPx: 120 });
    expect(parsed.stackingOrder).toEqual(["tools", "environment", "population", "species"]);
    expect(parsed.collapsed).toEqual(["population"]);
    expect(layoutReducer(parsed, { type: "returnToDock", panel: "species" }).docks.left).toEqual([
      "species",
      "tools",
      "population",
    ]);
  });

  it("loads a Layout saved when the Species list and the Species Card were Panels of their own", () => {
    const parsed = parseLayout(
      savedLayout({
        docks: { left: ["tools", "environment"], right: ["speciesList", "population"] },
        floating: [
          {
            panel: "speciesCard",
            position: { xPx: 40, yPx: 60 },
            lastDockPlace: { side: "right", index: 2 },
          },
        ],
        stackingOrder: ["tools", "environment", "speciesList", "population", "speciesCard"],
        collapsed: ["speciesCard", "population"],
      }),
    );
    expect(parsed).toEqual({
      docks: { left: ["tools", "environment"], right: ["population", "species"] },
      floating: [],
      // The Species Panel is new to that Layout, so it goes behind the rest.
      stackingOrder: ["species", "tools", "environment", "population"],
      collapsed: ["population"],
    });
  });

  it("drops Panels it doesn't know, and keeps a Panel saved in two places in the first", () => {
    const parsed = parseLayout(
      savedLayout({
        docks: {
          left: ["tools", "minimap", "environment"],
          right: ["population", "tools", 7, "species", "speciesCard"],
        },
        floating: [
          {
            panel: "environment",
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
          "species",
          "population",
          "environment",
          "tools",
        ],
        collapsed: ["ghost", "environment", "environment"],
      }),
    );
    expect(parsed.docks).toEqual(DEFAULT_LAYOUT.docks);
    expect(parsed.floating).toEqual([]);
    expect(parsed.stackingOrder).toEqual(["species", "population", "environment", "tools"]);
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
          docks: { left: ["tools", "environment"], right: ["population"] },
          floating: [{ panel: "species", position, lastDockPlace: { side: "left", index: 2 } }],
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
      // Right, where a bad index would still put it somewhere other than its default place.
      { side: "right", index: -1 },
      { side: "right", index: 0.5 },
    ]) {
      const parsed = parseLayout(
        savedLayout({
          ...DEFAULT_LAYOUT,
          docks: { left: ["tools"], right: ["population", "species"] },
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
            panel: "population",
            position: { xPx: 40, yPx: 60 },
            lastDockPlace: { side: "right", index: 1 },
          },
        ],
        stackingOrder: { front: "species" },
        collapsed: null,
      }),
    );
    expect(parsed.docks).toEqual({
      left: ["tools", "environment"],
      right: ["species"],
    });
    expect(floatingPosition(parsed, "population")).toEqual({ xPx: 40, yPx: 60 });
    expect(parsed.stackingOrder).toEqual(DEFAULT_LAYOUT.stackingOrder);
    expect(parsed.collapsed).toEqual([]);
  });

  it("is pulled fully onto a smaller page than the one it was saved on", () => {
    const savedOnLargePage = layoutReducer(DEFAULT_LAYOUT, {
      type: "float",
      panel: "population",
      panelPx: { xPx: 1700, yPx: 900, ...SIZE },
      pagePx: { widthPx: 1920, heightPx: 1080 },
    });
    const fitted = layoutReducer(parseLayout(serialiseLayout(savedOnLargePage)), {
      type: "fitToPage",
      pagePx: { widthPx: 768, heightPx: 400 },
      sizesPx: { population: SIZE },
    });
    expect(floatingPosition(fitted, "population")).toEqual({ xPx: 568, yPx: 250 });
  });
});

describe("resetting the Layout", () => {
  it("Docks every Panel in its default place, expanded, with nothing Floating, and so it reloads", () => {
    const arranged = layoutReducer(
      layoutReducer(floatAt(DEFAULT_LAYOUT, "species", { xPx: 300, yPx: 120 }), {
        type: "dock",
        panel: "population",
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
