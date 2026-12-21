import { Application, Graphics, type FederatedPointerEvent } from "pixi.js";
import type { BoidSnapshot, WorldSnapshot } from "../core";

const BACKGROUND_COLOUR = 0x05070d;
const WALL_COLOUR = 0x1c2433;
const OBSTACLE_COLOUR = 0x3a4458;
// Food Patches are a faint wash of green, so the Food in them stands out against it.
const FOOD_PATCH_COLOUR = 0x4caf50;
const FOOD_PATCH_ALPHA = 0.08;
const FOOD_COLOUR = 0x9be564;
const FOOD_RADIUS_PIXELS = 1.6;
// Wrapping edges are drawn faintly: they mark where the World repeats, not a solid Wall.
const WRAPPING_EDGE_ALPHA = 0.35;
const BOID_LENGTH_PIXELS = 9;
const BOID_HALF_WIDTH_PIXELS = 3.5;
// How close, in screen pixels, the pointer must be to a Boid to show its Sight cone.
const HOVER_REACH_PIXELS = 12;
const SIGHT_CONE_FILL_ALPHA = 0.12;
const SIGHT_CONE_EDGE_ALPHA = 0.4;
// The Player is drawn as a bright ring with a soft halo, unlike any Boid, so it reads as the user.
const PLAYER_COLOUR = 0xf5f7fa;
const PLAYER_RADIUS_PIXELS = 7;
const PLAYER_HALO_RADIUS_PIXELS = 14;
const PLAYER_HALO_ALPHA = 0.15;
const BRUSH_COLOUR = 0xc8d6e5;
const BRUSH_ALPHA = 0.5;

/** A pointer press, drag, release or exit over the World, in World units. */
export interface WorldPointer {
  readonly kind: "down" | "move" | "up" | "leave";
  readonly x: number;
  readonly y: number;
}

export interface Renderer {
  /** Calls back once per display frame with the milliseconds since the last one. */
  onFrame(callback: (elapsedMs: number) => void): void;
  /** Calls back when the pointer is pressed, moved or released over the World. Returns an unsubscribe. */
  onPointer(callback: (pointer: WorldPointer) => void): () => void;
  /** Outlines a brush of this radius, in World units, around the pointer; undefined hides it. */
  setBrushRadius(radius: number | undefined): void;
  draw(snapshot: WorldSnapshot): void;
  destroy(): void;
}

/** How World units map to screen pixels for the latest frame. */
interface View {
  readonly scale: number;
  readonly offsetX: number;
  readonly offsetY: number;
}

/** Mounts a PixiJS canvas in `host` that fills it and draws Worlds from snapshots. */
export async function createRenderer(host: HTMLElement): Promise<Renderer> {
  const app = new Application();
  await app.init({ resizeTo: host, background: BACKGROUND_COLOUR, antialias: true });
  host.appendChild(app.canvas);

  const walls = new Graphics();
  const obstacles = new Graphics();
  // Obstacles may reach past the World's edges; only the part inside the World is drawn.
  const obstacleMask = new Graphics();
  obstacles.mask = obstacleMask;
  const foodPatches = new Graphics();
  // Food Patches, like Obstacles, may reach past the World's edges.
  const foodPatchMask = new Graphics();
  foodPatches.mask = foodPatchMask;
  const food = new Graphics();
  const sightCone = new Graphics();
  const boids = new Graphics();
  const player = new Graphics();
  const brush = new Graphics();
  app.stage.addChild(
    walls,
    foodPatchMask,
    foodPatches,
    food,
    obstacleMask,
    obstacles,
    sightCone,
    boids,
    player,
    brush,
  );

  // Where the pointer is on screen, or undefined when it is off the canvas. Hovering is a view
  // concern: it reads snapshots and never touches the World.
  let pointer: { x: number; y: number } | undefined;
  let view: View = { scale: 1, offsetX: 0, offsetY: 0 };
  let brushRadius: number | undefined;
  const pointerListeners: ((pointer: WorldPointer) => void)[] = [];

  /** Tells listeners about the pointer at (screenX, screenY), in pixels from the canvas corner. */
  function emit(kind: WorldPointer["kind"], screenX: number, screenY: number): void {
    const worldPointer = {
      kind,
      x: (screenX - view.offsetX) / view.scale,
      y: (screenY - view.offsetY) / view.scale,
    };
    for (const listener of pointerListeners) listener(worldPointer);
  }

  function emitEvent(kind: WorldPointer["kind"], event: FederatedPointerEvent): void {
    emit(kind, event.global.x, event.global.y);
  }

  app.stage.eventMode = "static";
  app.stage.hitArea = app.screen;
  app.stage.on("pointermove", (event) => {
    pointer = { x: event.global.x, y: event.global.y };
    emitEvent("move", event);
  });
  app.stage.on("pointerdown", (event) => {
    emitEvent("down", event);
  });
  app.stage.on("pointerup", (event) => {
    emitEvent("up", event);
  });
  app.stage.on("pointerupoutside", (event) => {
    emitEvent("up", event);
  });
  app.canvas.addEventListener("pointerleave", (event) => {
    pointer = undefined;
    const bounds = app.canvas.getBoundingClientRect();
    emit("leave", event.clientX - bounds.left, event.clientY - bounds.top);
  });

  return {
    onFrame(callback) {
      app.ticker.add((ticker) => {
        callback(ticker.deltaMS);
      });
    },

    onPointer(callback) {
      pointerListeners.push(callback);
      return () => {
        const index = pointerListeners.indexOf(callback);
        if (index !== -1) pointerListeners.splice(index, 1);
      };
    },

    setBrushRadius(radius) {
      brushRadius = radius;
    },

    draw(snapshot) {
      // Fit the whole World on screen, centred, keeping its aspect ratio.
      const scale = Math.min(
        app.screen.width / snapshot.width,
        app.screen.height / snapshot.height,
      );
      const offsetX = (app.screen.width - snapshot.width * scale) / 2;
      const offsetY = (app.screen.height - snapshot.height * scale) / 2;
      view = { scale, offsetX, offsetY };

      walls
        .clear()
        .rect(offsetX, offsetY, snapshot.width * scale, snapshot.height * scale)
        .stroke({
          color: WALL_COLOUR,
          width: 2,
          alpha: snapshot.wraparound ? WRAPPING_EDGE_ALPHA : 1,
        });

      foodPatchMask
        .clear()
        .rect(offsetX, offsetY, snapshot.width * scale, snapshot.height * scale)
        .fill(0xffffff);
      foodPatches.clear();
      for (const patch of snapshot.foodPatches) {
        foodPatches.circle(
          offsetX + patch.x * scale,
          offsetY + patch.y * scale,
          patch.radius * scale,
        );
      }
      // One fill for every Patch, so overlapping ones read as a single shape.
      if (snapshot.foodPatches.length > 0) {
        foodPatches.fill({ color: FOOD_PATCH_COLOUR, alpha: FOOD_PATCH_ALPHA });
      }
      food.clear();
      for (const { x, y } of snapshot.food) {
        food.circle(offsetX + x * scale, offsetY + y * scale, FOOD_RADIUS_PIXELS);
      }
      if (snapshot.food.length > 0) food.fill(FOOD_COLOUR);

      obstacleMask
        .clear()
        .rect(offsetX, offsetY, snapshot.width * scale, snapshot.height * scale)
        .fill(0xffffff);
      obstacles.clear();
      for (const obstacle of snapshot.obstacles) {
        obstacles.circle(
          offsetX + obstacle.x * scale,
          offsetY + obstacle.y * scale,
          obstacle.radius * scale,
        );
      }
      // One fill for every Obstacle, so overlapping ones read as a single shape.
      if (snapshot.obstacles.length > 0) obstacles.fill(OBSTACLE_COLOUR);

      // One fill per Species, so each is tinted by its colour without a fill call per Boid.
      const boidsBySpecies = snapshot.species.map((): BoidSnapshot[] => []);
      for (const boid of snapshot.boids) boidsBySpecies[boid.speciesId]?.push(boid);
      boids.clear();
      for (const species of snapshot.species) {
        const members = boidsBySpecies[species.id] ?? [];
        if (members.length === 0) continue;
        for (const boid of members) drawBoid(boids, boid, view);
        boids.fill(species.colour);
      }

      sightCone.clear();
      const hovered =
        pointer &&
        nearestBoid(
          snapshot,
          (pointer.x - offsetX) / scale,
          (pointer.y - offsetY) / scale,
          HOVER_REACH_PIXELS / scale,
        );
      if (hovered) {
        const x = offsetX + hovered.x * scale;
        const y = offsetY + hovered.y * scale;
        const halfWidth = hovered.genome.sightConeWidthRadians / 2;
        const colour = snapshot.species[hovered.speciesId]?.colour ?? BRUSH_COLOUR;
        sightCone
          .moveTo(x, y)
          .arc(
            x,
            y,
            hovered.genome.sightRange * scale,
            hovered.headingRadians - halfWidth,
            hovered.headingRadians + halfWidth,
          )
          .closePath()
          .fill({ color: colour, alpha: SIGHT_CONE_FILL_ALPHA })
          .stroke({ color: colour, width: 1, alpha: SIGHT_CONE_EDGE_ALPHA });
      }

      player.clear();
      if (snapshot.player) {
        const x = offsetX + snapshot.player.x * scale;
        const y = offsetY + snapshot.player.y * scale;
        player
          .circle(x, y, PLAYER_HALO_RADIUS_PIXELS)
          .fill({ color: PLAYER_COLOUR, alpha: PLAYER_HALO_ALPHA })
          .circle(x, y, PLAYER_RADIUS_PIXELS)
          .stroke({ color: PLAYER_COLOUR, width: 2 });
      }

      brush.clear();
      if (pointer && brushRadius !== undefined) {
        brush
          .circle(pointer.x, pointer.y, brushRadius * scale)
          .stroke({ color: BRUSH_COLOUR, width: 1, alpha: BRUSH_ALPHA });
      }
    },

    destroy() {
      app.destroy({ removeView: true }, { children: true });
    },
  };
}

/** Adds a Boid's triangle, pointing along its heading, to `graphics` for the next fill. */
function drawBoid(graphics: Graphics, boid: BoidSnapshot, view: View): void {
  const cos = Math.cos(boid.headingRadians);
  const sin = Math.sin(boid.headingRadians);
  const x = view.offsetX + boid.x * view.scale;
  const y = view.offsetY + boid.y * view.scale;
  const noseX = x + cos * BOID_LENGTH_PIXELS * 0.6;
  const noseY = y + sin * BOID_LENGTH_PIXELS * 0.6;
  const tailX = x - cos * BOID_LENGTH_PIXELS * 0.4;
  const tailY = y - sin * BOID_LENGTH_PIXELS * 0.4;
  graphics.poly([
    noseX,
    noseY,
    tailX - sin * BOID_HALF_WIDTH_PIXELS,
    tailY + cos * BOID_HALF_WIDTH_PIXELS,
    tailX + sin * BOID_HALF_WIDTH_PIXELS,
    tailY - cos * BOID_HALF_WIDTH_PIXELS,
  ]);
}

/** The Boid closest to (x, y) in World units, if any lies within `reach`. */
function nearestBoid(
  snapshot: WorldSnapshot,
  x: number,
  y: number,
  reach: number,
): BoidSnapshot | undefined {
  let nearest: BoidSnapshot | undefined;
  let nearestDistanceSquared = reach * reach;
  for (const boid of snapshot.boids) {
    const distanceSquared = (boid.x - x) ** 2 + (boid.y - y) ** 2;
    if (distanceSquared <= nearestDistanceSquared) {
      nearest = boid;
      nearestDistanceSquared = distanceSquared;
    }
  }
  return nearest;
}
