import { foodPatchOf } from "./food";
import { sizeForFoodBudget } from "./foodBudget";
import { blobOf, discsOf, type Disc } from "./geometry";
import type { Landscape } from "./landscapes";
import { lineUpFrom } from "./lineUps";
import { foodRichnessOfMouthfuls } from "./mass";
import { between, wholeBetween, type Random, type Range } from "./random";
import { LANDSCAPE_WORLD_SIZE, RIVERLANDS_LAYOUT } from "./tunables";
import type { Thicket } from "./thicket";

/**
 * The Landscape of a River: a long, winding chain of Food Patches across the World from the left
 * Wall to the right, lined with Thicket Banks. Herds follow it from stretch to stretch, and hunters
 * work its Banks, where small Boids can slip into Thicket that slows a big hunter. Its course, its
 * width and richness along its length, and its Banks are drawn from the Random Seed, and it is
 * held to the Food Budget by its width, so it is balanced by construction (ADR 0007).
 */
export const RIVERLANDS: Landscape = {
  name: "riverlands",
  label: "Riverlands",
  layOut: (random) => {
    const course = courseOf(random);
    const count = wholeBetween(random, RIVERLANDS_LAYOUT.stretches);
    const poorStretch = Math.floor(random() * count);
    const kinds = Array.from({ length: count }, (_, s) =>
      s === poorStretch ? POOR_STRETCH : RICH_STRETCH,
    );
    const sizes = kinds.map(({ shareOfEvenShare }) => between(random, shareOfEvenShare));
    const stretches = stretchesOf(course, sizes);
    const halfWidth = halfWidthForFoodBudget(stretches);
    const foodPatches = stretches.map((stretch, s) =>
      foodPatchOf(
        stretchDiscsOf(stretch, halfWidth),
        foodRichnessOfMouthfuls((kinds[s] ?? RICH_STRETCH).foodMouthfuls),
      ),
    );
    const thickets = banksOf(random, foodPatches.map(discsOf));
    return { foodPatches, thickets };
  },
  lineUp: (random) => lineUpFrom(RIVERLANDS_LAYOUT.lineUp, random),
};

/** How long a stretch of the river is drawn beside an even share of it, and how rich its Food is. */
interface StretchKind {
  readonly shareOfEvenShare: Range;
  readonly foodMouthfuls: number;
}

// The stretch that grows crumbs is drawn shorter than the rest, so most of the Food is bushes.
const POOR_STRETCH: StretchKind = {
  shareOfEvenShare: RIVERLANDS_LAYOUT.poorStretchShareOfEvenShare,
  foodMouthfuls: RIVERLANDS_LAYOUT.poorFoodMouthfuls,
};
const RICH_STRETCH: StretchKind = {
  shareOfEvenShare: RIVERLANDS_LAYOUT.stretchShareOfEvenShare,
  foodMouthfuls: RIVERLANDS_LAYOUT.richFoodMouthfuls,
};

/** A point on the river's middle line, and how wide the river is there beside its usual width. */
interface CoursePoint {
  readonly x: number;
  readonly y: number;
  readonly widthShare: number;
}

/**
 * The river's middle line, from near the left Wall to near the right one: two windings laid over
 * each other about a height drawn near the World's middle, sampled at points spaced evenly along
 * it, not just across the World, so that Food discs sit as close on its bends as on its straights.
 */
function courseOf(random: Random): CoursePoint[] {
  const { width, height } = LANDSCAPE_WORLD_SIZE;
  const middleY = between(random, RIVERLANDS_LAYOUT.middleHeightShare) * height;
  const windings = RIVERLANDS_LAYOUT.windings.map(({ amplitude, length }) => ({
    amplitude: between(random, amplitude),
    wavenumber: (2 * Math.PI) / between(random, length),
    phase: random() * 2 * Math.PI,
  }));
  const yAt = (x: number) =>
    windings.reduce(
      (y, { amplitude, wavenumber, phase }) => y + amplitude * Math.sin(wavenumber * x + phase),
      middleY,
    );
  const slopeAt = (x: number) =>
    windings.reduce(
      (slope, { amplitude, wavenumber, phase }) =>
        slope + amplitude * wavenumber * Math.cos(wavenumber * x + phase),
      0,
    );
  const widthWavenumber = (2 * Math.PI) / between(random, RIVERLANDS_LAYOUT.widthWindingLength);
  const widthPhase = random() * 2 * Math.PI;
  const widthSwing = between(random, RIVERLANDS_LAYOUT.widthSwingShare);
  const { endInset, foodDiscSpacing } = RIVERLANDS_LAYOUT;
  const points: CoursePoint[] = [];
  for (let x = endInset, along = 0; x <= width - endInset;) {
    points.push({
      x,
      y: yAt(x),
      widthShare: 1 + widthSwing * Math.sin(widthWavenumber * along + widthPhase),
    });
    x += foodDiscSpacing / Math.hypot(1, slopeAt(x));
    along += foodDiscSpacing;
  }
  return points;
}

/** A stretch of the river, one Food Patch: its points, and the most each disc's radius may be. */
interface Stretch {
  readonly points: readonly CoursePoint[];
  readonly room: readonly number[];
}

/**
 * The river cut into stretches along its course, their lengths in proportion to `sizes`, with
 * points left out between each and the next so that they are separate Food Patches. Enough are left
 * out that a stretch's end discs, at the width the whole river would have uncut, leave the gap
 * between them, so the river keeps its width up to each gap; the points left over are shared out by
 * the drawn lengths. Each point's room then keeps its disc clear of every Wall and of the other stretches'
 * discs, whatever width the river takes.
 */
function stretchesOf(course: readonly CoursePoint[], sizes: readonly number[]): Stretch[] {
  const count = sizes.length;
  const uncut = halfWidthForFoodBudget([
    { points: course, room: course.map((point) => roomAt(point, [])) },
  ]);
  const { foodDiscSpacing, gapBetweenStretches } = RIVERLANDS_LAYOUT;
  const pointsPerGap = Math.ceil((2 * uncut + gapBetweenStretches) / foodDiscSpacing) - 1;
  const pointsOf: CoursePoint[][] = [];
  let sizeLeft = sizes.reduce((total, size) => total + size, 0);
  for (let s = 0, start = 0; s < count && start < course.length; s++) {
    const size = sizes[s] ?? 0;
    const pointsLeft = course.length - start - (count - 1 - s) * pointsPerGap;
    const end = Math.min(
      course.length,
      start + Math.max(1, Math.round((pointsLeft * size) / sizeLeft)),
    );
    sizeLeft -= size;
    pointsOf.push(course.slice(start, end));
    // The gap is widened, a point at a time, where the river is wider than usual.
    start = end + pointsPerGap;
    while (start < course.length && !gapIsOpen(course, end - 1, start, uncut)) start++;
  }
  return pointsOf.map((points, s) => {
    const others = pointsOf.filter((_, o) => o !== s).flat();
    return { points, room: points.map((point) => roomAt(point, others)) };
  });
}

/** Whether discs at course points `a` and `b`, at half-width `halfWidth`, leave a gap between them. */
function gapIsOpen(
  course: readonly CoursePoint[],
  a: number,
  b: number,
  halfWidth: number,
): boolean {
  const first = course[a];
  const second = course[b];
  if (!first || !second) return true;
  const distance = Math.hypot(first.x - second.x, first.y - second.y);
  return (
    distance >=
    halfWidth * (first.widthShare + second.widthShare) + RIVERLANDS_LAYOUT.gapBetweenStretches
  );
}

/**
 * How big a Food disc at `point` can be while keeping its clearance from every Wall, and leaving a
 * gap to a disc at any of `others` that is no bigger than it is.
 */
function roomAt(point: CoursePoint, others: readonly CoursePoint[]): number {
  const { width, height } = LANDSCAPE_WORLD_SIZE;
  const { x, y } = point;
  let room = Math.min(x, y, width - x, height - y) - RIVERLANDS_LAYOUT.edgeClearance;
  for (const other of others) {
    const distance = Math.hypot(x - other.x, y - other.y);
    room = Math.min(room, (distance - RIVERLANDS_LAYOUT.gapBetweenStretches) / 2);
  }
  return room;
}

/** A stretch's discs, each `halfWidth` times its width share, held to its room. */
function stretchDiscsOf({ points, room }: Stretch, halfWidth: number): Disc[] {
  return points.map(({ x, y, widthShare }, i) => ({
    x,
    y,
    radius: Math.min(halfWidth * widthShare, room[i] ?? 0),
  }));
}

/**
 * The river's usual half-width, at which its Food regrows the Food Budget: found by halving, since
 * its area grows with its discs' radii. Holding each disc to its room as it grows, rather than
 * shrinking every disc in proportion, keeps the river its full width away from the gaps.
 */
function halfWidthForFoodBudget(stretches: readonly Stretch[]): number {
  return sizeForFoodBudget((halfWidth) =>
    stretches.map((stretch) => foodPatchOf(stretchDiscsOf(stretch, halfWidth))),
  );
}

/**
 * The river's Thicket banks, on both sides of the river, whose stretches' Food discs are given in
 * order along it. Each side is split into equal lengths of river, and each length has one bank
 * somewhere along it, lining a drawn share of it, so that open ground between banks lets Boids
 * reach the water. A bank is a Thicket of discs strung along the river's edge, reaching over it so
 * that Food grows in its Thicket, and split in two where it meets a gap between stretches, which
 * it leaves open. A disc that would reach over the middle of the river, as on the inside of a tight
 * bend, or that would cross a Wall, is left out.
 */
function banksOf(random: Random, stretches: readonly (readonly Disc[])[]): Thicket[] {
  const { banksPerSide, bankLengthShare, bankDiscRadius, bankReachShare } = RIVERLANDS_LAYOUT;
  const river = stretches.flat();
  const edge = stretches.flatMap((discs, stretch) => edgeOf(discs, stretch));
  const banks: Thicket[] = [];
  const addBank = (discs: readonly Disc[]) => {
    if (discs.length > 0) banks.push(blobOf(discs));
  };
  for (const side of [-1, 1]) {
    const count = wholeBetween(random, banksPerSide);
    const length = edge.length / count;
    for (let b = 0; b < count; b++) {
      const covered = between(random, bankLengthShare) * length;
      const from = Math.round(b * length + random() * (length - covered));
      const radius = between(random, bankDiscRadius);
      let discs: Disc[] = [];
      for (let i = from; i < Math.min(edge.length, from + covered); i++) {
        const point = edge[i];
        if (!point) continue;
        if (point.stretch !== edge[i - 1]?.stretch) {
          addBank(discs);
          discs = [];
        }
        // The bank's inner edge reaches over the river's edge by a share of the bank's width.
        const offset = point.radius + radius - bankReachShare * 2 * radius;
        const disc = {
          x: point.x + side * offset * point.normalX,
          y: point.y + side * offset * point.normalY,
          radius,
        };
        if (insideTheWorld(disc) && !coversAny(disc, river)) discs.push(disc);
      }
      addBank(discs);
    }
  }
  return banks;
}

/** A point along the river's middle line, its width there, and the way across it. */
interface EdgePoint extends Disc {
  readonly normalX: number;
  readonly normalY: number;
  /** Which stretch of the river it is in. */
  readonly stretch: number;
}

/**
 * Points along a stretch's middle line, at each Food disc and halfway between each and the next,
 * so that a bank's discs sit closer together than the river's; each with the river's half-width
 * there and the unit vector across the river.
 */
function edgeOf(discs: readonly Disc[], stretch: number): EdgePoint[] {
  const points: Disc[] = [];
  discs.forEach((disc, i) => {
    points.push(disc);
    const next = discs[i + 1];
    if (next) {
      points.push({
        x: (disc.x + next.x) / 2,
        y: (disc.y + next.y) / 2,
        radius: (disc.radius + next.radius) / 2,
      });
    }
  });
  return points.map((point, i) => {
    const before = points[i - 1] ?? point;
    const after = points[i + 1] ?? point;
    const dx = after.x - before.x;
    const dy = after.y - before.y;
    const length = Math.hypot(dx, dy) || 1;
    return { ...point, normalX: -dy / length, normalY: dx / length, stretch };
  });
}

/** Whether all of `disc` lies inside the World. */
function insideTheWorld({ x, y, radius }: Disc): boolean {
  const { width, height } = LANDSCAPE_WORLD_SIZE;
  return x - radius > 0 && y - radius > 0 && x + radius < width && y + radius < height;
}

/** Whether `disc` covers the centre of any of `discs`. */
function coversAny(disc: Disc, discs: readonly Disc[]): boolean {
  return discs.some((other) => Math.hypot(disc.x - other.x, disc.y - other.y) <= disc.radius);
}
