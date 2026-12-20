import { Application, Graphics } from "pixi.js";
import type { BoidSnapshot, WorldSnapshot } from "../core";

const BACKGROUND_COLOUR = 0x05070d;
const WALL_COLOUR = 0x1c2433;
// Wrapping edges are drawn faintly: they mark where the World repeats, not a solid Wall.
const WRAPPING_EDGE_ALPHA = 0.35;
const BOID_COLOUR = 0x7fd4ff;
const BOID_LENGTH_PIXELS = 9;
const BOID_HALF_WIDTH_PIXELS = 3.5;
// How close, in screen pixels, the pointer must be to a Boid to show its Sight cone.
const HOVER_REACH_PIXELS = 12;
const SIGHT_CONE_COLOUR = 0x7fd4ff;
const SIGHT_CONE_FILL_ALPHA = 0.12;
const SIGHT_CONE_EDGE_ALPHA = 0.4;

export interface Renderer {
  /** Calls back once per display frame with the milliseconds since the last one. */
  onFrame(callback: (elapsedMs: number) => void): void;
  draw(snapshot: WorldSnapshot): void;
  destroy(): void;
}

/** Mounts a PixiJS canvas in `host` that fills it and draws Worlds from snapshots. */
export async function createRenderer(host: HTMLElement): Promise<Renderer> {
  const app = new Application();
  await app.init({ resizeTo: host, background: BACKGROUND_COLOUR, antialias: true });
  host.appendChild(app.canvas);

  const walls = new Graphics();
  const sightCone = new Graphics();
  const boids = new Graphics();
  app.stage.addChild(walls, sightCone, boids);

  // Where the pointer is on screen, or undefined when it is off the canvas. Hovering is a view
  // concern: it reads snapshots and never touches the World.
  let pointer: { x: number; y: number } | undefined;
  app.stage.eventMode = "static";
  app.stage.hitArea = app.screen;
  app.stage.on("pointermove", (event) => {
    pointer = { x: event.global.x, y: event.global.y };
  });
  app.canvas.addEventListener("pointerleave", () => {
    pointer = undefined;
  });

  return {
    onFrame(callback) {
      app.ticker.add((ticker) => {
        callback(ticker.deltaMS);
      });
    },

    draw(snapshot) {
      // Fit the whole World on screen, centred, keeping its aspect ratio.
      const scale = Math.min(
        app.screen.width / snapshot.width,
        app.screen.height / snapshot.height,
      );
      const offsetX = (app.screen.width - snapshot.width * scale) / 2;
      const offsetY = (app.screen.height - snapshot.height * scale) / 2;

      walls
        .clear()
        .rect(offsetX, offsetY, snapshot.width * scale, snapshot.height * scale)
        .stroke({
          color: WALL_COLOUR,
          width: 2,
          alpha: snapshot.wraparound ? WRAPPING_EDGE_ALPHA : 1,
        });

      boids.clear();
      for (const boid of snapshot.boids) {
        const cos = Math.cos(boid.headingRadians);
        const sin = Math.sin(boid.headingRadians);
        const x = offsetX + boid.x * scale;
        const y = offsetY + boid.y * scale;
        const noseX = x + cos * BOID_LENGTH_PIXELS * 0.6;
        const noseY = y + sin * BOID_LENGTH_PIXELS * 0.6;
        const tailX = x - cos * BOID_LENGTH_PIXELS * 0.4;
        const tailY = y - sin * BOID_LENGTH_PIXELS * 0.4;
        boids.poly([
          noseX,
          noseY,
          tailX - sin * BOID_HALF_WIDTH_PIXELS,
          tailY + cos * BOID_HALF_WIDTH_PIXELS,
          tailX + sin * BOID_HALF_WIDTH_PIXELS,
          tailY - cos * BOID_HALF_WIDTH_PIXELS,
        ]);
      }
      boids.fill(BOID_COLOUR);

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
        const halfWidth = hovered.sightConeWidthRadians / 2;
        sightCone
          .moveTo(x, y)
          .arc(
            x,
            y,
            hovered.sightRange * scale,
            hovered.headingRadians - halfWidth,
            hovered.headingRadians + halfWidth,
          )
          .closePath()
          .fill({ color: SIGHT_CONE_COLOUR, alpha: SIGHT_CONE_FILL_ALPHA })
          .stroke({ color: SIGHT_CONE_COLOUR, width: 1, alpha: SIGHT_CONE_EDGE_ALPHA });
      }
    },

    destroy() {
      app.destroy({ removeView: true }, { children: true });
    },
  };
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
