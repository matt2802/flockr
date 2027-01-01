import { attitudeTowardsBoid, similarOrLargerShareOf } from "./attitudes";
import type { BiteLedger } from "./bites";
import type { BoidBuffers } from "./boids";
import type { WorldBounds } from "./bounds";
import type { CarcassSupply } from "./carcasses";
import { chaseShareOf, confidenceOf, fadedAlarmOf, hungerOf } from "./drives";
import { holdForTick, isHeld } from "./eating";
import type { FoodSupply } from "./food";
import { TRAIT_COUNT, TRAIT_INDEX } from "./genome";
import { clamp, wrapAngle } from "./geometry";
import { mouthfulOf, thicketSpeedFractionOf } from "./mass";
import { maxTurnOf, maySprint, speedMovedOf } from "./movement";
import type { NeighbourGrid } from "./neighbourGrid";
import { isFree, OBSTACLE_EDGE_GAP, obstacleContaining, type Obstacle } from "./obstacles";
import type { Random } from "./random";
import {
  createSighting,
  createViewer,
  findFoodInSight,
  findNearestInSight,
  seesPoint,
  type Sighting,
  type Viewer,
} from "./sight";
import type { RunningTallies } from "./tallies";
import { findThicketEdgeInSight, isInThicket, sightRangeWhere, type Thickets } from "./thicket";
import {
  ALARM_PASSED_ON_SHARE,
  ALARM_SPRINT_LEVEL,
  AVOIDANCE_LOOKAHEAD,
  BOID_WANDER_RADIANS_PER_TICK,
  ALIGNMENT_PER_HERDING,
  COHESION_PER_HERDING,
  OBSTACLE_CLEARANCE,
  SEPARATION_RANGE,
  SEPARATION_WEIGHT,
  SPRINT_PULL_LEVEL,
  WALL_AVOIDANCE_WEIGHT,
} from "./tunables";

// A pull from other Boids at least SPRINT_PULL_LEVEL long makes a Boid sprint; squared, to compare
// with a squared length.
const SPRINT_PULL_LEVEL_SQUARED = SPRINT_PULL_LEVEL * SPRINT_PULL_LEVEL;

/** Where the Player is, kept as plain fields the hot path can read without allocating. */
export interface PlayerState {
  present: boolean;
  x: number;
  y: number;
}

/** What steering and moving read of the World, and the Tallies they keep, as a Tick holds them. */
export interface SteeringWorld {
  readonly boids: BoidBuffers;
  /** The World's grid for Sight. */
  readonly sightGrid: NeighbourGrid;
  readonly obstacles: readonly Obstacle[];
  readonly thickets: Thickets;
  readonly food: FoodSupply;
  readonly carcasses: CarcassSupply;
  /** Last tick's Bites, for the Boids Bitten to Death and removed, which still alarm whoever saw them. */
  readonly bites: Pick<
    BiteLedger,
    "bittenToDeathCount" | "bittenToDeathX" | "bittenToDeathY" | "bittenToDeathSpecies"
  >;
  readonly player: Readonly<PlayerState>;
  readonly bounds: WorldBounds;
  readonly random: Random;
  readonly tallies: Pick<RunningTallies, "turnsCutShort" | "boidTicksInThicket">;
}

/**
 * The heading a Boid wants, built up from everything it steers by, and whether anything did.
 * Steering reuses one for every Boid, so it allocates nothing.
 */
interface Desire {
  x: number;
  y: number;
  steered: boolean;
}

/** Pulls `desire` towards what `sighting` points at, by `attitude`; a negative one pushes away. */
function pull(desire: Desire, attitude: number, sighting: Sighting): void {
  desire.x += (attitude * sighting.dx) / sighting.distance;
  desire.y += (attitude * sighting.dy) / sighting.distance;
  desire.steered = true;
}

/**
 * Whether the viewer sees, where it was removed, a Boid of its own Species Bitten to Death last tick
 * (`recordBittenToDeath`).
 */
function seesBittenToDeath(
  bites: SteeringWorld["bites"],
  viewer: Viewer,
  bounds: WorldBounds,
  sighting: Sighting,
): boolean {
  for (let d = 0; d < bites.bittenToDeathCount; d++) {
    if (bites.bittenToDeathSpecies[d] !== viewer.species) continue;
    const x = bites.bittenToDeathX[d] ?? 0;
    const y = bites.bittenToDeathY[d] ?? 0;
    if (seesPoint(viewer, x, y, bounds, sighting)) return true;
  }
  return false;
}

/** The share of its chase pulls Boid i feels at its Hunger (`chaseShareOf`). */
function chaseShareOfBoid(boids: BoidBuffers, i: number): number {
  const hunger = hungerOf(boids.energy[i] ?? 0, boids.gut[i] ?? 0, boids.mass[i] ?? 0);
  return chaseShareOf(hunger, boids.traits[i * TRAIT_COUNT + TRAIT_INDEX.hungerThreshold] ?? 0);
}

/**
 * Works out how far each Boid turns this tick: separation, alignment and cohesion from the
 * flockmates (Boids of its own Species) in its Sight, its Attitudes towards the other Boids, the
 * nearest Food, the nearest Carcass, the Player and the Thicket it sees, pushed away from nearby
 * Walls, and overruled by an Obstacle in its path. Every Boid steers from the Boids as they were at
 * the start of the tick, so the order Boids are visited in never changes the outcome. Chooses
 * whether each Boid sprints this tick: when it may (`maySprint`), isn't held by its Eating Time,
 * and its Attitudes towards other Boids pull it, chasing or fleeing, at least SPRINT_PULL_LEVEL, or
 * its Alarm makes it.
 * Food, Carcasses, Thicket and the Player never make it sprint. Hunger fades a Boid's chase
 * (`chaseShareOf`): the pull of the Boids it chases, of Food and of Carcasses it is drawn to, but
 * not a flight, the Thicket or the Player. Alarm (`fadedAlarmOf`) rises to full in a Boid that
 * sees a flockmate Bitten last tick, or Bitten to Death, and to ALARM_PASSED_ON_SHARE of a fleeing
 * flockmate's; it strengthens the Boid's flight by its Alarm response, and above ALARM_SPRINT_LEVEL
 * makes it sprint. Confidence (`confidenceOf`), from the flockmates in its Sight, moves its pull
 * towards and away from Boids about its size or larger by its Confidence response, before Hunger and
 * Alarm scale it. Each Boid's new Alarm and fleeing are committed once every Boid has steered, so
 * each reads the others' as they stood at the start of the tick. It turns no more than the speed it
 * chose allows. Notes which Boids start the tick in Thicket, for moveBoids, and counts them in the
 * Tallies, with the Boids that wanted to turn further than their Turning Circle let them.
 */
export function steerBoids(world: SteeringWorld): void {
  const { boids, sightGrid: grid, obstacles, thickets, food, carcasses, player, bounds } = world;
  const viewer = createViewer();
  const sighting = createSighting();
  const desire: Desire = { x: 0, y: 0, steered: false };
  const {
    species: speciesIds,
    x: xs,
    y: ys,
    heading: headings,
    turn: turns,
    inThicket: inThickets,
    forwardX: forwardXs,
    forwardY: forwardYs,
    traits,
    sightRange: sightRanges,
    sightConeWidthRadians: sightConeWidths,
    sprinting,
    alarm: alarms,
    fleeing,
    bitten,
    nextAlarm,
    nextFleeing,
    mass: masses,
  } = boids;
  const { width, height, wraparound } = bounds;
  let cutShort = 0;
  let inThicketCount = 0;
  for (let i = 0; i < boids.count; i++) {
    const heading = headings[i] ?? 0;
    forwardXs[i] = Math.cos(heading);
    forwardYs[i] = Math.sin(heading);
  }
  grid.rebuild(xs, ys, boids.count);
  // Read after rebuilding, which may have replaced the buffer to fit more Boids.
  const found = grid.found;

  for (let i = 0; i < boids.count; i++) {
    const x = xs[i] ?? 0;
    const y = ys[i] ?? 0;
    const heading = headings[i] ?? 0;
    const forwardX = forwardXs[i] ?? 0;
    const forwardY = forwardYs[i] ?? 0;
    const speciesId = speciesIds[i] ?? 0;
    const traitBase = i * TRAIT_COUNT;
    // Thicket cuts how far a Boid inside it sees, and so everything it sees, but not how it
    // responds to what it still sees: cohesion below is scaled by its whole Sight range.
    const wholeSightRange = sightRanges[i] ?? 0;
    const inThicket = isInThicket(thickets, x, y);
    inThickets[i] = inThicket ? 1 : 0;
    if (inThicket) inThicketCount++;
    const sightRange = sightRangeWhere(inThicket, wholeSightRange);
    const sightRangeSquared = sightRange * sightRange;
    // Another Boid is inside the Sight cone when the angle to it is at most half the cone width.
    const sightConeMinCosine = Math.cos((sightConeWidths[i] ?? 0) / 2);
    viewer.x = x;
    viewer.y = y;
    viewer.forwardX = forwardX;
    viewer.forwardY = forwardY;
    viewer.sightRange = sightRange;
    viewer.sightConeMinCosine = sightConeMinCosine;
    viewer.species = speciesId;

    let seen = 0;
    let separationX = 0;
    let separationY = 0;
    let headingSumX = 0;
    let headingSumY = 0;
    let offsetSumX = 0;
    let offsetSumY = 0;

    // The pull of the other Species' Boids in Sight, each by the Boid's Attitude towards it: the
    // Boids it chases pull it towards them, and the Boids it flees push it away.
    let chaseX = 0;
    let chaseY = 0;
    let fleeX = 0;
    let fleeY = 0;
    // The same pulls, each scaled by how far the other Boid falls in the similar and larger Size
    // bands: the part of them Confidence acts on. Kept only for a Boid that responds to Confidence.
    const confidenceResponse = traits[traitBase + TRAIT_INDEX.confidenceResponse] ?? 0;
    let chaseBySizeX = 0;
    let chaseBySizeY = 0;
    let fleeBySizeX = 0;
    let fleeBySizeY = 0;
    // The most Alarm the Boid takes on from the flockmates it sees: all of it from one Bitten, a
    // share of a fleeing one's own.
    let alarmTakenIn = 0;

    const candidates = grid.collectNear(x, y, sightRange, wraparound);
    for (let c = 0; c < candidates; c++) {
      const j = found[c] ?? 0;
      if (j === i) continue;
      const dx = bounds.offsetX((xs[j] ?? 0) - x);
      const dy = bounds.offsetY((ys[j] ?? 0) - y);
      const distanceSquared = dx * dx + dy * dy;
      const ownSpecies = speciesIds[j] === speciesId;
      if (distanceSquared > sightRangeSquared || distanceSquared === 0) continue;
      const distance = Math.sqrt(distanceSquared);
      if ((dx * forwardX + dy * forwardY) / distance < sightConeMinCosine) continue;

      if (!ownSpecies) {
        // Another Species: a Boid recognises only its own, so it responds to this one's Cues.
        const attitude = attitudeTowardsBoid(boids, i, j);
        if (attitude === 0) continue;
        const bySize =
          confidenceResponse !== 0 ? attitude * similarOrLargerShareOf(traits, i, j) : 0;
        if (attitude > 0) {
          chaseX += (attitude * dx) / distance;
          chaseY += (attitude * dy) / distance;
          chaseBySizeX += (bySize * dx) / distance;
          chaseBySizeY += (bySize * dy) / distance;
        } else {
          fleeX += (attitude * dx) / distance;
          fleeY += (attitude * dy) / distance;
          fleeBySizeX += (bySize * dx) / distance;
          fleeBySizeY += (bySize * dy) / distance;
        }
        continue;
      }

      if (bitten[j] === 1) {
        alarmTakenIn = 1;
      } else if (fleeing[j] === 1) {
        const passedOn = ALARM_PASSED_ON_SHARE * (alarms[j] ?? 0);
        if (passedOn > alarmTakenIn) alarmTakenIn = passedOn;
      }

      // Flocking Rules apply only towards a Boid's own Species.
      seen++;
      if (distance < SEPARATION_RANGE) {
        // Push away harder the closer the flockmate is, fading to nothing at the separation range.
        const push = (1 - distance / SEPARATION_RANGE) / distance;
        separationX -= dx * push;
        separationY -= dy * push;
      }
      headingSumX += forwardXs[j] ?? 0;
      headingSumY += forwardYs[j] ?? 0;
      offsetSumX += dx;
      offsetSumY += dy;
    }

    // Confidence moves the whole Attitude, Size bands and Diet Attitude together, towards Boids
    // about the Boid's size or larger: alone it chases them less and flees them more, in a crowd
    // the reverse. Its bound keeps the Confidence response at most 1, so each pull is scaled by 0
    // to 2 and never changes sign. At a response of 0, or a half Confidence, the pulls are left
    // exactly as they are.
    if (confidenceResponse !== 0) {
      const emboldening = confidenceResponse * (2 * confidenceOf(seen) - 1);
      chaseX += emboldening * chaseBySizeX;
      chaseY += emboldening * chaseBySizeY;
      fleeX -= emboldening * fleeBySizeX;
      fleeY -= emboldening * fleeBySizeY;
    }

    // Hunger fades a chase: the share of its chase pulls a Boid feels, worked out at most once, and
    // only for a Boid that has some chase pull this tick. Hunger never scales a flight.
    let chaseShare = -1;
    if (chaseX !== 0 || chaseY !== 0) {
      chaseShare = chaseShareOfBoid(boids, i);
      chaseX *= chaseShare;
      chaseY *= chaseShare;
    }

    // A Boid Bitten to Death last tick is gone from the grid, so it is looked for where it died.
    if (alarmTakenIn < 1 && world.bites.bittenToDeathCount > 0) {
      if (seesBittenToDeath(world.bites, viewer, bounds, sighting)) alarmTakenIn = 1;
    }
    const fadedAlarm = fadedAlarmOf(alarms[i] ?? 0);
    const alarm = alarmTakenIn > fadedAlarm ? alarmTakenIn : fadedAlarm;
    // Alarm strengthens a flight by the Alarm response; at a response of 0 the flight is unchanged.
    const alarmDrive = (traits[traitBase + TRAIT_INDEX.alarmResponse] ?? 0) * alarm;
    if (alarmDrive > 0) {
      fleeX *= 1 + alarmDrive;
      fleeY *= 1 + alarmDrive;
    }

    // Only the pull of other Boids, chasing or fleeing, or Alarm makes a Boid sprint, and only while
    // it has the Stamina for it and isn't eating.
    const fleePulls = fleeX * fleeX + fleeY * fleeY >= SPRINT_PULL_LEVEL_SQUARED;
    const alarmSprints = alarmDrive >= ALARM_SPRINT_LEVEL;
    const sprints =
      maySprint(boids, i) &&
      !isHeld(boids, i) &&
      (chaseX * chaseX + chaseY * chaseY >= SPRINT_PULL_LEVEL_SQUARED || fleePulls || alarmSprints);
    sprinting[i] = sprints ? 1 : 0;
    // Committed after the loop, so every Boid reads the others' Alarm and fleeing from the start of
    // the tick.
    nextAlarm[i] = alarm;
    nextFleeing[i] = sprints && (fleePulls || alarmSprints) ? 1 : 0;
    const attitudeX = chaseX + fleeX;
    const attitudeY = chaseY + fleeY;

    const avoidHeading = obstacleAvoidanceHeading(obstacles, x, y, forwardX, forwardY);
    let desiredHeading: number;
    if (!Number.isNaN(avoidHeading)) {
      // An Obstacle dead ahead outranks the flock: hitting it would be worse than straying.
      desiredHeading = avoidHeading;
    } else {
      desire.x = forwardX;
      desire.y = forwardY;
      desire.steered = false;
      if (seen > 0) {
        const herding = traits[traitBase + TRAIT_INDEX.herding] ?? 0;
        // Herding below 0 avoids the flock: cohesion reversed, and no alignment.
        const alignment = herding > 0 ? herding * ALIGNMENT_PER_HERDING : 0;
        const cohesion = (herding * COHESION_PER_HERDING) / seen / wholeSightRange;
        desire.x +=
          SEPARATION_WEIGHT * separationX +
          alignment * (headingSumX / seen - forwardX) +
          cohesion * offsetSumX;
        desire.y +=
          SEPARATION_WEIGHT * separationY +
          alignment * (headingSumY / seen - forwardY) +
          cohesion * offsetSumY;
        desire.steered = true;
      }
      if (attitudeX !== 0 || attitudeY !== 0) {
        desire.x += attitudeX;
        desire.y += attitudeY;
        desire.steered = true;
      }
      // Of Food and Carcasses, only one in Sight pulls, so a Boid heads for one at a time rather
      // than for the middle of a Patch, and a full Patch pulls no harder than a single Food. Of the
      // Food, it is the one its Food bands draw it to most (`findFoodInSight`); of the Carcasses,
      // the nearest. A Boid skips the Carcasses of its own Species, since it never eats them.
      const smallFoodAttitude = traits[traitBase + TRAIT_INDEX.smallFoodAttitude] ?? 0;
      const richFoodAttitude = traits[traitBase + TRAIT_INDEX.richFoodAttitude] ?? 0;
      if (smallFoodAttitude !== 0 || richFoodAttitude !== 0) {
        const attitudeTowardsFood = findFoodInSight(
          food,
          viewer,
          bounds,
          smallFoodAttitude,
          richFoodAttitude,
          mouthfulOf(masses[i] ?? 0),
          sighting,
        );
        // A Food it ignores doesn't steer it at all, as no Food in Sight doesn't. A fed Boid's
        // pull towards Food fades like any chase; a push away from it doesn't.
        if (attitudeTowardsFood > 0) {
          if (chaseShare < 0) chaseShare = chaseShareOfBoid(boids, i);
          if (chaseShare > 0) pull(desire, attitudeTowardsFood * chaseShare, sighting);
        } else if (attitudeTowardsFood < 0) {
          pull(desire, attitudeTowardsFood, sighting);
        }
      }
      const carcassAttitude = traits[traitBase + TRAIT_INDEX.carcassAttitude] ?? 0;
      if (carcassAttitude !== 0 && findNearestInSight(carcasses, viewer, bounds, sighting)) {
        if (carcassAttitude > 0) {
          if (chaseShare < 0) chaseShare = chaseShareOfBoid(boids, i);
          if (chaseShare > 0) pull(desire, carcassAttitude * chaseShare, sighting);
        } else {
          pull(desire, carcassAttitude, sighting);
        }
      }
      const playerAttitude = traits[traitBase + TRAIT_INDEX.playerAttitude] ?? 0;
      if (
        player.present &&
        playerAttitude !== 0 &&
        seesPoint(viewer, player.x, player.y, bounds, sighting)
      ) {
        pull(desire, playerAttitude, sighting);
      }
      const thicketAttitude = traits[traitBase + TRAIT_INDEX.thicketAttitude] ?? 0;
      if (thicketAttitude !== 0 && thickets.shapes.length > 0) {
        // Outside, the Attitude pulls towards the Thicket it sees; inside, it pushes away from the
        // open ground it sees, so a Boid that chases Thicket stays in and one that flees heads out.
        if (findThicketEdgeInSight(thickets, viewer, bounds, inThicket, sighting)) {
          pull(desire, inThicket ? -thicketAttitude : thicketAttitude, sighting);
        }
      }
      if (!wraparound) {
        // Each Wall within the lookahead pushes inwards, harder the closer it is.
        const pushX = wallPush(x) - wallPush(width - x);
        const pushY = wallPush(y) - wallPush(height - y);
        if (pushX !== 0 || pushY !== 0) {
          desire.x += WALL_AVOIDANCE_WEIGHT * pushX;
          desire.y += WALL_AVOIDANCE_WEIGHT * pushY;
          desire.steered = true;
        }
      }
      // A Boid with nothing to steer by keeps its heading exactly, rather than whatever rounding
      // in the steering maths would give it.
      if (!desire.steered) {
        turns[i] = 0;
        continue;
      }
      desiredHeading = Math.atan2(desire.y, desire.x);
    }

    // However it wants to turn, a Boid turns no more than its Turning Circle allows, even to avoid
    // a Wall or an Obstacle: moveBoids keeps it out of those when it can't turn in time.
    const turn = wrapAngle(desiredHeading - heading);
    const maxTurn = maxTurnOf(boids, i);
    turns[i] = clamp(turn, -maxTurn, maxTurn);
    // A Boid held by its Eating Time doesn't turn at all, so its Turning Circle cuts nothing short.
    if ((turn > maxTurn || turn < -maxTurn) && !isHeld(boids, i)) cutShort++;
  }

  for (let i = 0; i < boids.count; i++) {
    alarms[i] = nextAlarm[i] ?? 0;
    fleeing[i] = nextFleeing[i] ?? 0;
  }
  world.tallies.turnsCutShort += cutShort;
  world.tallies.boidTicksInThicket += inThicketCount;
}

/** How hard a Wall `distance` away pushes a Boid: 0 beyond the lookahead, rising to 1 at the Wall. */
function wallPush(distance: number): number {
  return distance < AVOIDANCE_LOOKAHEAD ? 1 - distance / AVOIDANCE_LOOKAHEAD : 0;
}

/**
 * The heading that takes a Boid just clear of the nearest Obstacle its path runs into within the
 * lookahead, or NaN when its path is clear. Steering for the edge rather than straight away from
 * the Obstacle sends the Boid round it instead of back the way it came.
 */
function obstacleAvoidanceHeading(
  obstacles: readonly Obstacle[],
  x: number,
  y: number,
  forwardX: number,
  forwardY: number,
): number {
  let nearestEntry = Infinity;
  let heading = NaN;
  for (let k = 0; k < obstacles.length; k++) {
    const obstacle = obstacles[k];
    if (!obstacle) continue;
    const dx = obstacle.x - x;
    const dy = obstacle.y - y;
    const ahead = dx * forwardX + dy * forwardY;
    if (ahead <= 0) continue;
    const clearance = obstacle.radius + OBSTACLE_CLEARANCE;
    // Positive when the Obstacle's centre lies on the side the Boid turns to with a positive turn.
    const side = dy * forwardX - dx * forwardY;
    if (side >= clearance || side <= -clearance) continue;
    const entry = ahead - Math.sqrt(clearance * clearance - side * side);
    if (entry > AVOIDANCE_LOOKAHEAD || entry >= nearestEntry) continue;
    nearestEntry = entry;
    const distance = Math.sqrt(dx * dx + dy * dy);
    // The angle between the centre and a line just grazing the clearance circle; already inside
    // that circle, the best a Boid can do is run along it.
    const offset = distance > clearance ? Math.asin(clearance / distance) : Math.PI / 2;
    heading = Math.atan2(dy, dx) + (side > 0 ? -offset : offset);
  }
  return heading;
}

/**
 * Moves every Boid along its heading after this tick's turn and a random wander: at the speed
 * steerBoids chose for it, sprint or cruise (`speedMovedOf`), or, if steerBoids found it starting
 * the tick in Thicket, at the part of it its Mass keeps there. Then it keeps it inside the World (reflected off Walls, or wrapped round the edges) and out
 * of every Obstacle. A Boid its Eating Time holds stands still instead, neither moving nor
 * turning, and has a tick less of it to wait (ADR 0005).
 */
export function moveBoids(world: SteeringWorld): void {
  const { boids, obstacles, bounds, random } = world;
  const { x: xs, y: ys, heading: headings, turn: turns, inThicket, mass } = boids;
  const { width, height, wraparound } = bounds;
  for (let i = 0; i < boids.count; i++) {
    if (holdForTick(boids, i)) continue;
    let heading =
      (headings[i] ?? 0) + (turns[i] ?? 0) + (random() - 0.5) * 2 * BOID_WANDER_RADIANS_PER_TICK;
    const startX = xs[i] ?? 0;
    const startY = ys[i] ?? 0;
    let speed = speedMovedOf(boids, i);
    if (inThicket[i] === 1) speed *= thicketSpeedFractionOf(mass[i] ?? 0);
    let x = startX + Math.cos(heading) * speed;
    let y = startY + Math.sin(heading) * speed;

    if (wraparound) {
      x = wrapCoordinate(x, width);
      y = wrapCoordinate(y, height);
    } else {
      // Walls reflect a Boid back in, mirroring its heading like a ball off a cushion.
      if (x < 0 || x > width) {
        x = clamp(x < 0 ? -x : 2 * width - x, 0, width);
        heading = Math.PI - heading;
      }
      if (y < 0 || y > height) {
        y = clamp(y < 0 ? -y : 2 * height - y, 0, height);
        heading = -heading;
      }
    }

    // Steering normally keeps Boids clear of Obstacles; this is the guarantee for when it can't.
    const obstacle = obstacleContaining(obstacles, x, y);
    if (obstacle) {
      // Slide along the Obstacle's edge: put the Boid just outside it, heading along the edge.
      const dx = x - obstacle.x;
      const dy = y - obstacle.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      const normalX = distance > 0 ? dx / distance : 1;
      const normalY = distance > 0 ? dy / distance : 0;
      const reach = obstacle.radius + OBSTACLE_EDGE_GAP;
      const edgeX = obstacle.x + normalX * reach;
      const edgeY = obstacle.y + normalY * reach;
      if (isFree(obstacles, bounds, edgeX, edgeY)) {
        x = edgeX;
        y = edgeY;
        // Of the two directions along the edge, keep the one nearer the Boid's heading.
        const along = Math.sin(heading) * normalX - Math.cos(heading) * normalY;
        heading = along >= 0 ? Math.atan2(normalX, -normalY) : Math.atan2(-normalX, normalY);
      } else {
        // Wedged between Obstacles or against a Wall: stay put, where it is known to be free, and
        // turn back the way it came.
        x = startX;
        y = startY;
        heading += Math.PI;
      }
    }

    xs[i] = x;
    ys[i] = y;
    headings[i] = wrapAngle(heading);
  }
}

/** Brings a coordinate that has left the World back in from the opposite edge. */
function wrapCoordinate(value: number, size: number): number {
  if (value < 0) return value + size;
  if (value >= size) return value - size;
  return value;
}
