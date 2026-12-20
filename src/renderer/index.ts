import { Application, Graphics } from "pixi.js";
import type { WorldSnapshot } from "../core";

const BACKGROUND_COLOUR = 0x05070d;
const WALL_COLOUR = 0x1c2433;
// Wrapping edges are drawn faintly: they mark where the World repeats, not a solid Wall.
const WRAPPING_EDGE_ALPHA = 0.35;
const BOID_COLOUR = 0x7fd4ff;
const BOID_LENGTH_PIXELS = 9;
const BOID_HALF_WIDTH_PIXELS = 3.5;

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
  const boids = new Graphics();
  app.stage.addChild(walls, boids);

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
    },

    destroy() {
      app.destroy({ removeView: true }, { children: true });
    },
  };
}
