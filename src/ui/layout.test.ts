import { describe, expect, it } from "vitest";
import { DEFAULT_LAYOUT, isCollapsed, layoutReducer } from "./layout";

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
