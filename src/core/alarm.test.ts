import { describe, expect, it } from "vitest";
import {
  ALARM_HALF_LIFE_TICKS,
  ALARM_PASSED_ON_SHARE,
  createWorld,
  PLAIN_CARNIVORE_SEED,
  PLAIN_HERBIVORE_SEED,
  TRAIT_BOUNDS,
  type BoidPlacement,
  type Genome,
} from ".";

const EAST = 0;
const NORTH = Math.PI / 2;
const HERD = 0;
const HUNTERS = 1;

// A roomy walled World where Food never regrows, with a herd and its hunters as two Species.
const roomy = {
  randomSeed: 1,
  width: 1000,
  height: 1000,
  environment: { foodRegrowthRate: 0, mutationRate: 0 },
  species: [
    { name: "Herd", colour: "#7fd4ff" },
    { name: "Hunters", colour: "#ff7f7f", seed: { diet: "carnivore" } },
  ],
} as const;

// Ignores Confidence, so only the Alarm response a test sets is at work.
const NEUTRAL: Partial<Genome> = { confidenceResponse: 0 };

/** A herbivore with the Alarm response given, that keeps to its own line rather than flocking. */
function herbivore(alarmResponse: number, extra: Partial<Genome> = {}): Genome {
  return { ...PLAIN_HERBIVORE_SEED, ...NEUTRAL, herding: 0, alarmResponse, ...extra };
}

/** A herbivore that all but stands still and ignores Alarm: the Boid the hunter Bites. */
const VICTIM: Genome = herbivore(0, { sprintRating: 0 });

/** A carnivore that all but stands still and Bites whatever about its size it touches. */
const HUNTER: Genome = {
  ...PLAIN_CARNIVORE_SEED,
  ...NEUTRAL,
  alarmResponse: 0,
  sprintRating: 0,
};

/** The victim at (x, y) and the hunter touching it on its east side, which Bites it on tick 1. */
function bite(x: number, y: number): BoidPlacement[] {
  return [
    { x, y, headingRadians: EAST, speciesId: HERD, genome: VICTIM },
    { x: x + 6, y, headingRadians: EAST, speciesId: HUNTERS, genome: HUNTER },
  ];
}

describe("Alarm", () => {
  it("rises to full in a Boid that sees one of its own Species Bitten", () => {
    const watcher = herbivore(0);
    const world = createWorld({
      ...roomy,
      boids: [
        ...bite(500, 500),
        { x: 460, y: 500, headingRadians: EAST, speciesId: HERD, genome: watcher },
        { x: 500, y: 800, headingRadians: EAST, speciesId: HERD, genome: watcher },
      ],
    });
    world.advance(1);
    expect(world.snapshot().tallies.bites).toBeGreaterThan(0);
    world.advance(1);
    const [, , inSight, outOfSight] = world.snapshot().boids;

    expect(inSight?.alarm).toBeGreaterThanOrEqual(0.99);
    expect(outOfSight?.alarm).toBe(0);
  });

  it("rises in a Boid that sees one of its own Species Bitten to Death", () => {
    const watcher = herbivore(0);
    const world = createWorld({
      ...roomy,
      boids: [
        // Wounded so nearly to death that the first Bite kills it.
        { x: 500, y: 500, headingRadians: EAST, speciesId: HERD, genome: VICTIM, health: 0.01 },
        { x: 506, y: 500, headingRadians: EAST, speciesId: HUNTERS, genome: HUNTER },
        { x: 460, y: 500, headingRadians: EAST, speciesId: HERD, genome: watcher },
        { x: 500, y: 800, headingRadians: EAST, speciesId: HERD, genome: watcher },
      ],
    });
    world.advance(1);
    expect(world.snapshot().tallies.kills).toBe(1);
    world.advance(1);
    const [, inSight, outOfSight] = world.snapshot().boids;

    expect(inSight?.alarm).toBeGreaterThanOrEqual(0.99);
    expect(outOfSight?.alarm).toBe(0);
  });

  it("spreads to a Boid that sees a fleeing flockmate, passing on less at each flockmate", () => {
    // In a line heading east: A sees the victim, B sees only A ahead of it, and C only B.
    const flockmate = herbivore(2);
    const world = createWorld({
      ...roomy,
      boids: [
        ...bite(500, 500),
        { x: 460, y: 500, headingRadians: EAST, speciesId: HERD, genome: flockmate },
        { x: 420, y: 500, headingRadians: EAST, speciesId: HERD, genome: flockmate },
        { x: 380, y: 500, headingRadians: EAST, speciesId: HERD, genome: flockmate },
      ],
    });
    const peak = [0, 0, 0];
    for (let t = 0; t < 10; t++) {
      world.advance(1);
      const boids = world.snapshot().boids;
      for (let k = 0; k < 3; k++) peak[k] = Math.max(peak[k] ?? 0, boids[2 + k]?.alarm ?? NaN);
    }
    const [a = NaN, b = NaN, c = NaN] = peak;

    expect(b).toBeLessThan(a);
    expect(c).toBeLessThan(b);
    expect(c).toBeGreaterThan(0);
    expect(b).toBeCloseTo(ALARM_PASSED_ON_SHARE * a, 9);
    expect(c).toBeCloseTo(ALARM_PASSED_ON_SHARE * b, 9);
  });

  it("passes on as fast whatever order Boids are visited in", () => {
    // The line above, its Boids listed front to back or back to front: each tick, A's, B's and C's
    // Alarm, which a Boid that read a flockmate's Alarm from partway through the tick would change.
    function alarmsByTick(backToFront: boolean): number[][] {
      const flockmate = herbivore(2);
      const line: BoidPlacement[] = [460, 420, 380].map((x) => ({
        x,
        y: 500,
        headingRadians: EAST,
        speciesId: HERD,
        genome: flockmate,
      }));
      if (backToFront) line.reverse();
      const world = createWorld({ ...roomy, boids: [...bite(500, 500), ...line] });
      const byTick: number[][] = [];
      for (let t = 0; t < 5; t++) {
        world.advance(1);
        const alarms = world
          .snapshot()
          .boids.slice(2)
          .map((boid) => boid.alarm);
        byTick.push(backToFront ? alarms.reverse() : alarms);
      }
      return byTick;
    }

    expect(alarmsByTick(true)).toEqual(alarmsByTick(false));
  });

  it("strengthens flight from other Boids by the Alarm response", () => {
    // A herbivore heading north beside the Bite, which sees the victim, flees the hunter, and is
    // drawn twice as hard to a Food beyond it: without Alarm the Food outweighs the flight, and with
    // a strong response the flight outweighs the Food.
    function flight(alarmResponse: number, dietAttitude: number) {
      // The victim is as tough as the bounds allow, so the Bites that keep Alarm up last the run.
      const [victim, biter] = bite(500, 500) as [BoidPlacement, BoidPlacement];
      const toughVictim = { ...VICTIM, toughnessRating: TRAIT_BOUNDS.toughnessRating.max };
      const world = createWorld({
        ...roomy,
        foodPatches: [{ x: 520, y: 500, radius: 0.01 }],
        boids: [
          { ...victim, genome: toughVictim },
          biter,
          {
            x: 480,
            y: 500,
            headingRadians: NORTH,
            speciesId: HERD,
            genome: herbivore(alarmResponse, {
              dietAttitude,
              smallFoodAttitude: 2,
              richFoodAttitude: 2,
            }),
          },
        ],
      });
      let sprinted = false;
      let alarm = 0;
      for (let t = 0; t < 20; t++) {
        world.advance(1);
        const self = world.snapshot().boids[2];
        sprinted ||= self?.sprinting === true;
        alarm = Math.max(alarm, self?.alarm ?? NaN);
      }
      expect(world.snapshot().boids).toHaveLength(3);
      const [, hunter, self] = world.snapshot().boids;
      const distance = Math.hypot(
        (self?.x ?? NaN) - (hunter?.x ?? NaN),
        (self?.y ?? NaN) - (hunter?.y ?? NaN),
      );
      return { distance, sprinted, alarm };
    }
    const responsive = flight(2, -1);
    const unmoved = flight(0, -1);

    expect(responsive.alarm).toBeGreaterThan(0.99);
    expect(unmoved.alarm).toBeGreaterThan(0.99);
    expect(responsive.distance).toBeGreaterThan(unmoved.distance);

    // With nothing to flee, only Alarm can make it sprint: a response of 2 does, and of 0 never.
    expect(flight(2, 0).sprinted).toBe(true);
    const calm = flight(0, 0);
    expect(calm.alarm).toBeGreaterThan(0.99);
    expect(calm.sprinted).toBe(false);
  });

  it("never sustains itself: a herd alarmed once falls quiet", () => {
    // Thirty flocking herbivores with the strongest Alarm response in a 6 × 5 block, beside the
    // Bite, with Food enough to live on.
    const flockmate: Genome = { ...herbivore(2), herding: 1 };
    const herd: BoidPlacement[] = [];
    for (let k = 0; k < 30; k++) {
      herd.push({
        x: 440 + 10 * (k % 6),
        y: 470 + 10 * Math.floor(k / 6),
        headingRadians: EAST,
        speciesId: HERD,
        genome: flockmate,
      });
    }
    const world = createWorld({
      ...roomy,
      environment: { foodRegrowthRate: 1, mutationRate: 0 },
      foodPatches: [{ x: 500, y: 500, radius: 300 }],
      boids: [...bite(520, 490), ...herd],
    });
    // The hunter Bites on the first tick, then is taken away before the second.
    world.submit({ type: "removeBoids", tick: 1, x: 526, y: 490, radius: 1 });
    world.advance(2);
    // The herd, after the victim, which is left first now the hunter is gone.
    const seenBite = world.snapshot().boids.slice(1);
    expect(seenBite.filter((boid) => boid.alarm > 0.99).length).toBeGreaterThan(0);
    expect(seenBite.filter((boid) => boid.alarm === 0).length).toBeGreaterThan(0);

    // A tick later Alarm has spread to Boids that didn't see the Bite: a Boid that saw it still
    // holds nearly all of it, so one holding no more than ALARM_PASSED_ON_SHARE took it from a
    // fleeing flockmate.
    world.advance(1);
    const passedOn = world
      .snapshot()
      .boids.slice(1)
      .filter((boid) => boid.alarm > 0 && boid.alarm <= ALARM_PASSED_ON_SHARE + 1e-9);
    expect(passedOn.length).toBeGreaterThan(0);

    // Twenty Alarm half-lives (2,400 ticks at the default half-life): long enough for any Alarm
    // that only fades to fall to nothing, however many times it was passed on first.
    world.advance(20 * ALARM_HALF_LIFE_TICKS);
    const boids = world.snapshot().boids;

    expect(boids.length).toBeGreaterThan(0);
    for (const boid of boids) {
      expect(boid.alarm).toBeLessThan(0.01);
      expect(boid.sprinting).toBe(false);
    }
  });
});
