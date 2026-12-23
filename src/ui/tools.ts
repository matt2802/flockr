import { FOOD_PATCH_BRUSH_RADIUS, type Action } from "../core";

// Brushes, in World units.
const BRUSH_RADIUS = 40;
const BOIDS_PER_BRUSH_DAB = 4;
// Each dab of the Obstacle brush places one disc. With discs this size at the brush spacing, they
// overlap into a solid stroke.
const OBSTACLE_BRUSH_RADIUS = 20;
// Each dab of the Thicket brush paints one disc, like the Food brush, overlapping into a stroke.
const THICKET_BRUSH_RADIUS = 30;

/** Where a press or drag on the World lands, and what it acts for. */
export interface Dab {
  readonly x: number;
  readonly y: number;
  /** The next tick to run, so the action takes effect immediately and replays exactly. */
  readonly tick: number;
  /** The selected Species, if any. */
  readonly speciesId: number | undefined;
  /** The Food Richness the Food brush paints with. */
  readonly foodRichness: number;
}

interface ToolSpec {
  readonly label: string;
  readonly title: string;
  /** The brush outline shown around the pointer, in World units; undefined for none. */
  readonly brushRadius: number | undefined;
  /** Whether dragging applies the tool again along the way, rather than only on press. */
  readonly drags: boolean;
  /** The action one dab submits, if any. The Player tool has none: it follows the pointer. */
  readonly act: (dab: Dab) => Action | undefined;
}

/**
 * Everything each Tool does, in the order the Tools Panel lists them. Keyed by tool, so a new one
 * won't compile until it says how it looks and what it does.
 */
export const TOOLS = {
  player: {
    label: "Player (Scare)",
    title: "The Player follows the pointer; Boids that see it flee, and none die",
    brushRadius: undefined,
    drags: false,
    act: () => undefined,
  },
  clickSpawn: {
    label: "Spawn one",
    title: "Click to Spawn one Boid of the selected Species",
    brushRadius: undefined,
    drags: false,
    act: ({ x, y, tick, speciesId }) =>
      speciesId === undefined ? undefined : { type: "spawn", tick, speciesId, x, y },
  },
  brushSpawn: {
    label: "Spawn brush",
    title: "Drag to Spawn Boids of the selected Species",
    brushRadius: BRUSH_RADIUS,
    drags: true,
    act: ({ x, y, tick, speciesId }) =>
      speciesId === undefined
        ? undefined
        : {
            type: "spawn",
            tick,
            speciesId,
            x,
            y,
            count: BOIDS_PER_BRUSH_DAB,
            radius: BRUSH_RADIUS,
          },
  },
  brushRemove: {
    label: "Remove brush",
    title: "Drag to remove Boids of any Species",
    brushRadius: BRUSH_RADIUS,
    drags: true,
    act: ({ x, y, tick }) => ({ type: "removeBoids", tick, x, y, radius: BRUSH_RADIUS }),
  },
  drawObstacle: {
    label: "Draw Obstacle",
    title: "Drag to draw Obstacles",
    brushRadius: OBSTACLE_BRUSH_RADIUS,
    drags: true,
    act: ({ x, y, tick }) => ({ type: "placeObstacle", tick, x, y, radius: OBSTACLE_BRUSH_RADIUS }),
  },
  removeObstacle: {
    label: "Remove Obstacle",
    title: "Drag to remove the Obstacles the brush touches",
    brushRadius: BRUSH_RADIUS,
    drags: true,
    act: ({ x, y, tick }) => ({ type: "removeObstacles", tick, x, y, radius: BRUSH_RADIUS }),
  },
  paintFood: {
    label: "Paint Food",
    title: "Drag to paint Food Patches, where Food regrows, as rich or poor as the slider sets",
    // Each dab paints one Food Patch, overlapping into a stroke.
    brushRadius: FOOD_PATCH_BRUSH_RADIUS,
    drags: true,
    act: ({ x, y, tick, foodRichness }) => ({
      type: "paintFoodPatch",
      tick,
      x,
      y,
      radius: FOOD_PATCH_BRUSH_RADIUS,
      richness: foodRichness,
    }),
  },
  eraseFood: {
    label: "Erase Food",
    title: "Drag to erase the Food Patches the brush touches, with their Food",
    brushRadius: BRUSH_RADIUS,
    drags: true,
    act: ({ x, y, tick }) => ({ type: "eraseFoodPatches", tick, x, y, radius: BRUSH_RADIUS }),
  },
  paintThicket: {
    label: "Paint Thicket",
    title: "Drag to paint Thicket, which slows the Boids in it, the heavier the more",
    brushRadius: THICKET_BRUSH_RADIUS,
    drags: true,
    act: ({ x, y, tick }) => ({ type: "paintThicket", tick, x, y, radius: THICKET_BRUSH_RADIUS }),
  },
  eraseThicket: {
    label: "Erase Thicket",
    title: "Drag to erase the Thickets the brush touches",
    brushRadius: BRUSH_RADIUS,
    drags: true,
    act: ({ x, y, tick }) => ({ type: "eraseThickets", tick, x, y, radius: BRUSH_RADIUS }),
  },
} as const satisfies Readonly<Record<string, ToolSpec>>;

/** What a press or drag on the World does. */
export type Tool = keyof typeof TOOLS;

export const TOOL_NAMES = Object.keys(TOOLS) as Tool[];

/** How far, in World units, the pointer must move during a drag before the tool applies again. */
export const BRUSH_SPACING = 20;
