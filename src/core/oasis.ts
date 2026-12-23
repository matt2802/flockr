import { foodPatchOf, foodRegrowthPerTickOf } from "./food";
import { FOOD_BUDGET_PER_TICK } from "./foodBudget";
import type { Disc } from "./geometry";
import type { Landscape } from "./landscapes";
import { discsOfThicket, type Thicket } from "./thicket";
import { lineUpFrom } from "./lineUps";
import { foodRichnessOfMouthfuls } from "./mass";
import { between, wholeBetween, type Random } from "./random";
import { LANDSCAPE_WORLD_SIZE, OASIS_LAYOUT } from "./tunables";

const {
  lineUp,
  bushRichnessMouthfuls,
  bushDiscs,
  bushDiscSpacingRadii,
  bushDiscRadiusShare,
  bushMostTiltRadians,
  bushMostShiftShare,
  ringGapFromBush,
  ringThickness,
  ringDiscRadiusShare,
  ringDiscSpacing,
  ringGaps,
  ringGapWidth,
  crumbRichnessMouthfuls,
  crumbsShareOfBudget,
  crumbs: crumbCount,
  crumbShareOfEvenShare,
  crumbEdgeClearance,
  crumbGap,
  crumbGapFromBush,
  crumbPlacementTries,
} = OASIS_LAYOUT;

/**
 * The Landscape of one big, rich bush in the middle of the World, ringed by Thicket broken by a few
 * gaps, with sparse crumbs out by the Walls. The bush's shape and place, the ring's thickness and
 * gaps, and the crumbs are drawn from the Random Seed, and the bush and crumbs share the Food
 * Budget between them, so it is balanced by construction (ADR 0007).
 */
export const OASIS: Landscape = {
  name: "oasis",
  label: "Oasis",
  layOut: (random) => {
    const crumbsRegrowthPerTick = FOOD_BUDGET_PER_TICK * between(random, crumbsShareOfBudget);
    const bush = bushOf(random, FOOD_BUDGET_PER_TICK - crumbsRegrowthPerTick);
    const ring = ringAround(random, bush);
    const crumbRichness = foodRichnessOfMouthfuls(crumbRichnessMouthfuls);
    return {
      foodPatches: [
        foodPatchOf(bush, foodRichnessOfMouthfuls(bushRichnessMouthfuls)),
        ...crumbsOf(random, crumbsRegrowthPerTick, bush, ring.flatMap(discsOfThicket)).map(
          (crumb) => foodPatchOf([crumb], crumbRichness),
        ),
      ],
      thickets: ring,
    };
  },
  lineUp: (random) => lineUpFrom(lineUp, random),
};

/**
 * The bush's discs: strung along a slightly tilted line through a point near the World's middle,
 * each overlapping the next, and scaled so that together they regrow `regrowthPerTick`.
 */
function bushOf(random: Random, regrowthPerTick: number): Disc[] {
  const count = wholeBetween(random, bushDiscs);
  const spacing = between(random, bushDiscSpacingRadii);
  const radii = Array.from({ length: count }, () => between(random, bushDiscRadiusShare));
  const biggest = Math.max(...radii);
  const flat = radii.map((radius, i) => ({
    x: (i - (count - 1) / 2) * spacing,
    y: 0,
    radius: radius / biggest,
  }));
  // Regrowth is in proportion to area, so scaling every length by s scales it by s².
  const scale = Math.sqrt(regrowthPerTick / foodRegrowthPerTickOf([foodPatchOf(flat)]));
  const tilt = (random() * 2 - 1) * bushMostTiltRadians;
  const { width, height } = LANDSCAPE_WORLD_SIZE;
  const middleX = width / 2 + (random() * 2 - 1) * bushMostShiftShare * width;
  const middleY = height / 2 + (random() * 2 - 1) * bushMostShiftShare * height;
  return flat.map(({ x, radius }) => ({
    x: middleX + x * scale * Math.cos(tilt),
    y: middleY + x * scale * Math.sin(tilt),
    radius: radius * scale,
  }));
}

/** How many directions out from the bush's middle the ring's line is traced along. */
const RING_DIRECTIONS = 360;

/**
 * The ring of Thicket around `bush`: discs strung along a line that follows the bush's outline a
 * drawn gap outside it, so a long bush has a long ring, with the discs where the gaps fall left
 * out. Each stretch between two gaps is one Thicket.
 */
function ringAround(random: Random, bush: readonly Disc[]): Thicket[] {
  const gapFromBush = between(random, ringGapFromBush);
  const halfThickness = between(random, ringThickness) / 2;
  const middle = middleOf(bush);
  const line = Array.from({ length: RING_DIRECTIONS + 1 }, (_, d) => {
    const angle = (2 * Math.PI * d) / RING_DIRECTIONS;
    const distance = reachOf(bush, middle, angle) + gapFromBush + halfThickness;
    return { x: middle.x + distance * Math.cos(angle), y: middle.y + distance * Math.sin(angle) };
  });

  // Discs every spacing along the line, each with how far along it it sits.
  const spacing = ringDiscSpacing * halfThickness;
  const discs: { disc: Disc; along: number }[] = [];
  let length = 0;
  let nextAlong = 0;
  for (let d = 1; d < line.length; d++) {
    const from = line[d - 1] ?? middle;
    const to = line[d] ?? middle;
    const segment = Math.hypot(to.x - from.x, to.y - from.y);
    while (nextAlong <= length + segment) {
      const share = segment > 0 ? (nextAlong - length) / segment : 0;
      discs.push({
        disc: {
          x: from.x + (to.x - from.x) * share,
          y: from.y + (to.y - from.y) * share,
          radius: halfThickness * between(random, ringDiscRadiusShare),
        },
        along: nextAlong,
      });
      nextAlong += spacing;
    }
    length += segment;
  }
  // The last disc would sit on the first, where the line closes on itself.
  if (discs.length > 1 && length - (discs.at(-1)?.along ?? 0) < spacing / 2) discs.pop();

  const gaps = Array.from({ length: wholeBetween(random, ringGaps) }, () => ({
    along: random() * length,
    halfWidth: between(random, ringGapWidth) / 2,
  }));
  const inGap = ({ disc, along }: { disc: Disc; along: number }) =>
    gaps.some((gap) => {
      const apart = Math.abs(along - gap.along);
      return Math.min(apart, length - apart) < gap.halfWidth + disc.radius;
    });

  // Stretches of discs between the gaps; one that runs round past where the line starts joins the
  // stretch it runs on into.
  const stretches: Disc[][] = [[]];
  for (const entry of discs) {
    if (inGap(entry)) {
      if ((stretches.at(-1) ?? []).length > 0) stretches.push([]);
    } else {
      stretches.at(-1)?.push(entry.disc);
    }
  }
  const first = discs[0];
  const last = stretches.at(-1) ?? [];
  if (stretches.length > 1 && first && !inGap(first)) {
    stretches[0] = [...last, ...(stretches[0] ?? [])];
    stretches.pop();
  }
  return stretches.flatMap(([firstDisc, ...moreDiscs]) =>
    firstDisc ? [{ ...firstDisc, moreDiscs }] : [],
  );
}

/** The middle of some discs: the average of their centres. */
function middleOf(discs: readonly Disc[]): { x: number; y: number } {
  const mean = (of: (disc: Disc) => number) =>
    discs.reduce((total, disc) => total + of(disc), 0) / discs.length;
  return { x: mean(({ x }) => x), y: mean(({ y }) => y) };
}

/**
 * How far out from `from`, heading at `angle`, the last of `discs` ends: where a Boid heading out
 * that way leaves them for good.
 */
function reachOf(discs: readonly Disc[], from: { x: number; y: number }, angle: number): number {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  let reach = 0;
  for (const { x, y, radius } of discs) {
    const along = (x - from.x) * cos + (y - from.y) * sin;
    const acrossSquared = (x - from.x) ** 2 + (y - from.y) ** 2 - along * along;
    if (acrossSquared <= radius * radius) {
      reach = Math.max(reach, along + Math.sqrt(radius * radius - acrossSquared));
    }
  }
  return reach;
}

/**
 * The crumbs, single discs regrowing `regrowthPerTick` between them, each placed out against a Wall
 * in a random direction from the bush, clear of the bush, the ring and each other. A crumb that
 * finds no place passes its share on to the next, and if the last finds none, the crumbs placed
 * grow to share it, so together they stay on their share of the budget.
 */
function crumbsOf(
  random: Random,
  regrowthPerTick: number,
  bush: readonly Disc[],
  ring: readonly Disc[],
): Disc[] {
  const sizes = Array.from({ length: wholeBetween(random, crumbCount) }, () =>
    between(random, crumbShareOfEvenShare),
  );
  const totalSize = sizes.reduce((total, size) => total + size, 0);
  const placed: Disc[] = [];
  let unplacedRegrowthPerTick = 0;
  for (const size of sizes) {
    const crumbRegrowthPerTick = (regrowthPerTick * size) / totalSize + unplacedRegrowthPerTick;
    const crumb = placeCrumb(random, radiusRegrowing(crumbRegrowthPerTick), bush, ring, placed);
    unplacedRegrowthPerTick = crumb ? 0 : crumbRegrowthPerTick;
    if (crumb) placed.push(crumb);
  }
  if (unplacedRegrowthPerTick === 0) return placed;
  // Regrowth is in proportion to area, so growing every radius by s grows it by s².
  const scale = Math.sqrt(regrowthPerTick / (regrowthPerTick - unplacedRegrowthPerTick));
  return placed.map((crumb) => ({ ...crumb, radius: crumb.radius * scale }));
}

/** The radius of a disc of Food Patch that regrows `regrowthPerTick`. */
function radiusRegrowing(regrowthPerTick: number): number {
  return Math.sqrt(regrowthPerTick / foodRegrowthPerTickOf([{ x: 0, y: 0, radius: 1 }]));
}

/**
 * A crumb of `radius`, out against a Wall's clearance in a random direction from the bush's
 * middle, clear of the bush, the ring and every crumb placed; undefined if none of its tries finds
 * one.
 */
function placeCrumb(
  random: Random,
  radius: number,
  bush: readonly Disc[],
  ring: readonly Disc[],
  placed: readonly Disc[],
): Disc | undefined {
  const middle = middleOf(bush);
  const clearOf = (crumb: Disc, discs: readonly Disc[], gap: number) =>
    discs.every(
      (disc) => Math.hypot(crumb.x - disc.x, crumb.y - disc.y) >= crumb.radius + disc.radius + gap,
    );
  for (let attempt = 0; attempt < crumbPlacementTries; attempt++) {
    const angle = random() * 2 * Math.PI;
    const distance = edgeDistance(middle, angle, crumbEdgeClearance + radius);
    const crumb = {
      x: middle.x + distance * Math.cos(angle),
      y: middle.y + distance * Math.sin(angle),
      radius,
    };
    if (
      clearOf(crumb, bush, crumbGapFromBush) &&
      clearOf(crumb, ring, crumbGap) &&
      clearOf(crumb, placed, crumbGap)
    ) {
      return crumb;
    }
  }
  return undefined;
}

/**
 * How far from `from`, heading at `angle`, a point comes within `inset` of the World's edges.
 */
function edgeDistance(from: { x: number; y: number }, angle: number, inset: number): number {
  const { width, height } = LANDSCAPE_WORLD_SIZE;
  const toSide = (at: number, heading: number, side: number) => {
    if (heading > 0) return (side - inset - at) / heading;
    if (heading < 0) return (inset - at) / heading;
    return Infinity;
  };
  return Math.max(
    0,
    Math.min(toSide(from.x, Math.cos(angle), width), toSide(from.y, Math.sin(angle), height)),
  );
}
