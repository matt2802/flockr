import { describe, expect, it } from "vitest";
import type { Obstacle } from "../core";
import type { BakedTexture } from "./texels";
import { obstacleShading } from "./obstacleShading";
import { paletteOf } from "./palette";

const CANYONS = paletteOf("canyons");
const WIDTH = 400;
const HEIGHT = 300;
const OBSTACLE: Obstacle = { x: 200, y: 150, radius: 30 };

/** The texel of `baked` at the World point (x, y), as [red, green, blue, alpha]. */
function texelAt(baked: BakedTexture, x: number, y: number): number[] {
  const column = Math.floor(x / baked.worldUnitsPerTexel);
  const row = Math.floor(y / baked.worldUnitsPerTexel);
  const texel = (row * baked.width + column) * 4;
  return [...baked.pixels.subarray(texel, texel + 4)];
}

describe("an Obstacle's shading", () => {
  it("is the same for the same Obstacles and Random Seed", () => {
    expect(obstacleShading(CANYONS, 42, [OBSTACLE], WIDTH, HEIGHT)).toEqual(
      obstacleShading(CANYONS, 42, [OBSTACLE], WIDTH, HEIGHT),
    );
  });

  it("is solid over the Obstacle and leaves the Ground well away from it alone", () => {
    const { shading } = obstacleShading(CANYONS, 42, [OBSTACLE], WIDTH, HEIGHT);
    expect(texelAt(shading, 200, 150)[3]).toBe(255);
    expect(texelAt(shading, 50, 50)[3]).toBe(0);
    expect(texelAt(shading, 350, 250)[3]).toBe(0);
  });

  it("is clear just beside the Obstacle where its shadow falls, so it never darkens Food there", () => {
    const { shading } = obstacleShading(CANYONS, 42, [OBSTACLE], WIDTH, HEIGHT);
    const reach = (OBSTACLE.radius + 4) * Math.SQRT1_2;
    expect(texelAt(shading, OBSTACLE.x + reach, OBSTACLE.y + reach)[3]).toBe(0);
  });

  it("is lit on the side facing the light, up and to the left, and shaded on the far side", () => {
    const { shading } = obstacleShading(CANYONS, 42, [OBSTACLE], WIDTH, HEIGHT);
    const reach = OBSTACLE.radius * 0.6 * Math.SQRT1_2;
    const lit = texelAt(shading, OBSTACLE.x - reach, OBSTACLE.y - reach);
    const shaded = texelAt(shading, OBSTACLE.x + reach, OBSTACLE.y + reach);
    expect(brightness(lit)).toBeGreaterThan(brightness(shaded) + 30);
  });

  it("casts a translucent shadow on the Ground on the far side from the light, and none on the near side", () => {
    const { shadows } = obstacleShading(CANYONS, 42, [OBSTACLE], WIDTH, HEIGHT);
    const reach = (OBSTACLE.radius + 4) * Math.SQRT1_2;
    const [red, green, blue, alpha] = texelAt(shadows, OBSTACLE.x + reach, OBSTACLE.y + reach);
    expect([red, green, blue]).toEqual([0, 0, 0]);
    expect(alpha).toBeGreaterThan(0);
    expect(alpha).toBeLessThan(255);
    expect(texelAt(shadows, OBSTACLE.x - reach, OBSTACLE.y - reach)[3]).toBe(0);
  });

  it("is drawn only in the Palette's Obstacle tones", () => {
    const { shading } = obstacleShading(
      CANYONS,
      42,
      [OBSTACLE, { x: 230, y: 160, radius: 25 }],
      WIDTH,
      HEIGHT,
    );
    const { shadow, base, highlight } = CANYONS.obstacle;
    const problems: string[] = [];
    for (let texel = 0; texel < shading.pixels.length; texel += 4) {
      if (shading.pixels[texel + 3] !== 255) continue;
      for (const [channel, shift] of [16, 8, 0].entries()) {
        const tones = [shadow, base, highlight].map((colour) => (colour >> shift) & 0xff);
        const value = shading.pixels[texel + channel] ?? -1;
        if (value < Math.min(...tones) || value > Math.max(...tones)) {
          problems.push(`texel ${texel / 4} channel ${channel}: ${value}`);
        }
      }
    }
    expect(problems.slice(0, 5)).toEqual([]);
  });

  it("differs for another Random Seed", () => {
    expect(obstacleShading(CANYONS, 42, [OBSTACLE], WIDTH, HEIGHT).shading.pixels).not.toEqual(
      obstacleShading(CANYONS, 43, [OBSTACLE], WIDTH, HEIGHT).shading.pixels,
    );
  });

  it("varies from one Obstacle to the next, so no two Obstacles of one size are shaded alike", () => {
    const obstacles = [60, 140, 220, 300].map((x) => ({ x, y: 150, radius: 30 }));
    const { shading } = obstacleShading(CANYONS, 42, obstacles, WIDTH, HEIGHT);
    const averages = obstacles.map(({ x, y, radius }) => {
      let sum = 0;
      let count = 0;
      for (let dy = -radius * 0.7; dy <= radius * 0.7; dy += 2) {
        for (let dx = -radius * 0.7; dx <= radius * 0.7; dx += 2) {
          if (dx * dx + dy * dy > (radius * 0.7) ** 2) continue;
          sum += brightness(texelAt(shading, x + dx, y + dy));
          count++;
        }
      }
      return sum / count;
    });
    expect(Math.max(...averages) - Math.min(...averages)).toBeGreaterThan(8);
  });

  it("shades a Ridge as one continuous mass, with no rhythm at the spacing of its Obstacles", () => {
    // A long, straight Ridge of overlapping Obstacles, each overlapping the next as Canyons' do.
    const spacing = 48;
    const ridge = Array.from({ length: 15 }, (_, index) => ({
      x: 64 + index * spacing,
      y: 100,
      radius: 38,
    }));
    // The brightness along the Ridge's spine, averaged across a band well inside it, and over a
    // few Random Seeds, so the stone's own random roughness averages out and any rhythm left is
    // the Ridge's.
    const seeds = [1, 2, 3, 4, 5, 6];
    const along = Array.from({ length: 14 * spacing }, () => 0);
    for (const seed of seeds) {
      const { shading } = obstacleShading(CANYONS, seed, ridge, 800, 200);
      for (const index of along.keys()) {
        let sum = 0;
        for (let y = 80; y <= 120; y++) sum += brightness(texelAt(shading, 64 + index, y));
        along[index] = (along[index] ?? 0) + sum / 41 / seeds.length;
      }
    }
    const mean = along.reduce((total, value) => total + value, 0) / along.length;
    // How strongly the brightness rises and falls once per Obstacle along the Ridge.
    let cosines = 0;
    let sines = 0;
    for (const [index, value] of along.entries()) {
      const angle = (2 * Math.PI * index) / spacing;
      cosines += (value - mean) * Math.cos(angle);
      sines += (value - mean) * Math.sin(angle);
    }
    const rhythm = (2 * Math.hypot(cosines, sines)) / along.length;
    expect(rhythm / mean).toBeLessThan(0.02);
  });

  it("follows the Obstacles' edges to within 2 World units", () => {
    const obstacles = [OBSTACLE, { x: 240, y: 160, radius: 25 }];
    const { shading } = obstacleShading(CANYONS, 42, obstacles, WIDTH, HEIGHT);
    const problems: string[] = [];
    for (let y = 0.5; y < HEIGHT; y++) {
      for (let x = 0.5; x < WIDTH; x++) {
        const edge = Math.min(...obstacles.map((o) => Math.hypot(x - o.x, y - o.y) - o.radius));
        const alpha = texelAt(shading, x, y)[3];
        if (edge < -2 && alpha !== 255) problems.push(`clear inside at (${x}, ${y})`);
        if (edge > 2 && alpha !== 0) problems.push(`solid outside at (${x}, ${y})`);
      }
    }
    expect(problems.slice(0, 5)).toEqual([]);
  });

  it("keeps an Obstacle's looks when another, well apart, is removed", () => {
    const other: Obstacle = { x: 60, y: 60, radius: 20 };
    const withOther = obstacleShading(CANYONS, 42, [other, OBSTACLE], WIDTH, HEIGHT).shading;
    const alone = obstacleShading(CANYONS, 42, [OBSTACLE], WIDTH, HEIGHT).shading;
    const changed: string[] = [];
    for (let y = OBSTACLE.y - 60; y < OBSTACLE.y + 60; y += 2) {
      for (let x = OBSTACLE.x - 60; x < OBSTACLE.x + 60; x += 2) {
        if (texelAt(withOther, x, y).join() !== texelAt(alone, x, y).join()) {
          changed.push(`(${x}, ${y})`);
        }
      }
    }
    expect(changed.slice(0, 5)).toEqual([]);
  });
});

/** A texel's brightness, its red, green and blue summed. */
function brightness([red = 0, green = 0, blue = 0]: readonly number[]): number {
  return red + green + blue;
}
