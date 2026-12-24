import {
  AlphaFilter,
  Application,
  BlurFilter,
  Container,
  Graphics,
  RenderTexture,
  Sprite,
  Texture,
  type FederatedPointerEvent,
} from "pixi.js";
import {
  DEFAULT_FOOD_RICHNESS,
  discsOf,
  massLawsOf,
  TRAIT_BOUNDS,
  type BoidSnapshot,
  type Disc,
  type FoodPatchSnapshot,
  type KeptBlob,
  type Landscape,
  type ThicketSnapshot,
  type WorldSnapshot,
} from "../core";
import { blobOutline, type BlobPiece } from "./blobOutline";
import { decorationOf, type Decoration, type View } from "./decoration";
import { createFrameRateMeter } from "./frameRate";
import { createGroundLayer } from "./ground";
import { FOOD_COLOUR } from "./palette";
import { createSpeckLayer } from "./speckLayer";

// Decoration is drawn in Classic's Palette until the UI says which Landscape the World has.
const DEFAULT_DECORATION = decorationOf("classic", 0);
const WALL_COLOUR = 0x1c2433;
// Thicket is a plain wash of dusky violet from the Palette, unlike the Food Patches' green and
// Fertile Ground's brown, laid over the Food Patches translucent so that a Patch inside Thicket
// still shows. The whole layer is drawn opaque and faded at once, so where Thickets overlap no seam
// builds up.
const THICKET_ALPHA = 0.28;
// Fertile Ground is earthy brown rather than a Patch's green, and ringed, so it reads apart from
// the painted Patches. Its wash and ring dim as its Energy is grown and eaten, so it shows itself
// temporary, wearing away until it vanishes, as a Carcass does; even nearly spent it stays faint.
const FERTILE_GROUND_COLOUR = 0xb07a45;
const FERTILE_GROUND_FILL_ALPHA = 0.18;
const FERTILE_GROUND_EDGE_ALPHA = 0.55;
const FERTILE_GROUND_EDGE_WIDTH_PIXELS = 1;
const FERTILE_GROUND_MIN_FRESHNESS = 0.2;
// The radius of a whole Food of the default richness. A Food's area is in proportion to the Energy
// it holds, so rich Food is drawn bigger and a partly eaten one shrinks, down to a speck that stays
// visible until it is gone.
const FOOD_RADIUS_PIXELS = 1.6;
const FOOD_MIN_RADIUS_PIXELS = 0.5;
// An eating Boid, held still by its Eating Time, wears a ring in the Food colour just outside its
// outline, so standing still to eat reads apart from drifting slowly.
const EATING_RING_REACH = 1.6;
const EATING_RING_WIDTH_PIXELS = 1;
const EATING_RING_ALPHA = 0.7;
// A Carcass is a hollow, unlit ring in its dead Boid's Species colour, as wide as that Boid was,
// so it reads as remains rather than a live Boid. It grows fainter as it fades or is eaten.
const CARCASS_FILL_ALPHA = 0.15;
const CARCASS_EDGE_ALPHA = 0.6;
const CARCASS_EDGE_WIDTH_PIXELS = 1;
const CARCASS_MIN_RADIUS_PIXELS = 1.5;
// Even a nearly gone Carcass stays faintly visible until it vanishes.
const CARCASS_MIN_FRESHNESS = 0.15;
// Wrapping edges are drawn faintly: they mark where the World repeats, not a solid Wall.
const WRAPPING_EDGE_ALPHA = 0.35;

// A Boid's Appearance (GLOSSARY), drawn so every Cue another Boid reacts to shows: its size Trait
// is its radius on screen, Diet turns its outline from a round oval into a spiky star with a long
// nose, and the nose points along its heading, so approaching and retreating read at a glance.
// Group size shows as Boids of one tint drawn close together.
// The outline has this many vertices; vertex 0 is the nose, and the even ones become Diet spikes.
const OUTLINE_VERTEX_COUNT = 12;
const OUTLINE_COS = Float64Array.from({ length: OUTLINE_VERTEX_COUNT }, (_, vertex) =>
  Math.cos((2 * Math.PI * vertex) / OUTLINE_VERTEX_COUNT),
);
const OUTLINE_SIN = Float64Array.from({ length: OUTLINE_VERTEX_COUNT }, (_, vertex) =>
  Math.sin((2 * Math.PI * vertex) / OUTLINE_VERTEX_COUNT),
);
// A herbivore's outline: an oval a little longer than wide, as multiples of its size Trait. Its
// area is about π × size², the disc the core treats as the Boid.
const OUTLINE_HALF_LENGTH = 1.15;
const OUTLINE_HALF_WIDTH = 0.85;
// How far a full carnivore's spikes reach out, its notches pull in and its nose stretches, as
// multiples of its round outline's reach. Diet scales all three, so the shape shifts smoothly
// between.
const DIET_SPIKE_REACH = 0.35;
const DIET_NOTCH_DEPTH = 0.3;
const DIET_NOSE_REACH = 0.5;
// Eyes sit this far out from the centre towards the outline's edge, at an angle off the heading
// that follows Sight cone width: forward-facing for the narrowest cone, wide-set for the widest.
const EYE_REACH = 0.65;
const EYE_ANGLE_NARROWEST_CONE_RADIANS = 0.35;
const EYE_ANGLE_WIDEST_CONE_RADIANS = 1.4;
const EYE_RADIUS_RATIO = 0.22;
const EYE_COLOUR = 0xf5f7fa;
const EYE_ALPHA = 0.9;
// Below this radius on screen a Boid's eyes would hide its outline, so they are left out.
const EYE_MIN_BOID_RADIUS_PIXELS = 3;
// Eyes smaller than this on screen are drawn as squares, which pass for circles at that size and
// take PixiJS half the time of circles to build; there are two per Boid every frame.
const EYE_ROUND_MIN_RADIUS_PIXELS = 1.5;
// The glow is the Boids' outlines again, blurred and added on top of what lies beneath. It blurs at
// half resolution, which looks the same for something this soft and costs a quarter as much.
const GLOW_ALPHA = 0.55;
const GLOW_BLUR_STRENGTH = 6;
const GLOW_BLUR_QUALITY = 2;
const GLOW_RESOLUTION = 0.5;
// Trails: each frame the trail layer fades by this much, then the Boids are stamped onto it.
const TRAIL_FADE_ALPHA = 0.08;
const TRAIL_STAMP_ALPHA = 0.35;
// How close, in screen pixels, the pointer must be to a Boid to show its Sight cone and Turning
// Circle.
const HOVER_REACH_PIXELS = 12;
const SIGHT_CONE_FILL_ALPHA = 0.12;
const SIGHT_CONE_EDGE_ALPHA = 0.4;
// The Turning Circle is drawn as the two tightest circles the Boid could fly, turning hard left or
// right, outlined only so the Sight cone stays readable beneath them.
const TURNING_CIRCLE_EDGE_ALPHA = 0.6;
// The hovered Boid's Health shows as a bar centred above it: the filled part is what Bites
// have left of its Health when whole. Health is not a Cue, so only the user sees it.
const HEALTH_BAR_WIDTH_PIXELS = 24;
const HEALTH_BAR_HEIGHT_PIXELS = 3;
const HEALTH_BAR_GAP_PIXELS = 4;
const HEALTH_BAR_COLOUR = 0xe5484d;
const HEALTH_BAR_BACKGROUND_COLOUR = 0x1c2433;
const HEALTH_BAR_BACKGROUND_ALPHA = 0.8;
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
  /** Shows or hides fading trails behind every Boid. */
  setTrails(on: boolean): void;
  /** Display frames drawn per second over about the last second, or undefined before the first. */
  framesPerSecond(): number | undefined;
  /**
   * Draws the World from now on in `landscape`'s Palette, decorated from `randomSeed`: the World's
   * own Random Seed, so the same World always looks the same. Call it whenever a World opens.
   */
  showLandscape(landscape: Landscape, randomSeed: number): void;
  draw(snapshot: WorldSnapshot): void;
  destroy(): void;
}

/** Mounts a PixiJS canvas in `host` that fills it and draws Worlds from snapshots. */
export async function createRenderer(host: HTMLElement): Promise<Renderer> {
  const app = new Application();
  await app.init({
    resizeTo: host,
    background: DEFAULT_DECORATION.palette.letterbox,
    antialias: true,
  });
  host.appendChild(app.canvas);

  // The application renders each time its ticker calls back, so each call is a display frame. It is
  // timed by the raw elapsedMS, not deltaMS, which PixiJS caps at a tenth of a second and so would
  // hide a slow page.
  const frameRate = createFrameRateMeter();
  app.ticker.add((ticker) => {
    frameRate.countFrame(ticker.elapsedMS);
  });

  // Decoration (spec #64), each layer its own module drawing from the Palette and Random Seed.
  let decoration: Decoration = DEFAULT_DECORATION;
  // The Ground, beneath everything.
  const ground = createGroundLayer();
  // Specks lie on the Ground, beneath Food Patches, Thicket and everything else.
  const specks = createSpeckLayer();
  const walls = new Graphics();
  const obstacles = new Graphics();
  // Obstacles may reach past the World's edges; only the part inside the World is drawn.
  const obstacleMask = new Graphics();
  obstacles.mask = obstacleMask;
  const foodPatches = new Graphics();
  const thickets = new Graphics();
  thickets.filters = [new AlphaFilter({ alpha: THICKET_ALPHA })];
  const fertileGround = new Graphics();
  // Food Patches, Thicket and Fertile Ground, like Obstacles, may reach past the World's edges, so
  // one mask over the layer that holds them all keeps them inside it.
  const foodPatchMask = new Graphics();
  const foodPatchLayer = new Container({ children: [foodPatches, thickets, fertileGround] });
  foodPatchLayer.mask = foodPatchMask;
  const food = new Graphics();
  const carcasses = new Graphics();
  const eatingRings = new Graphics();
  // The hovered Boid's Sight cone and Turning Circle.
  const hoverOverlay = new Graphics();
  const boids = new Graphics();
  const eyes = new Graphics();
  // The glow and the trail stamp share the outlines' geometry, so it is built once per frame.
  const glow = new Graphics(boids.context);
  glow.alpha = GLOW_ALPHA;
  glow.filters = [
    new BlurFilter({
      strength: GLOW_BLUR_STRENGTH,
      quality: GLOW_BLUR_QUALITY,
      resolution: GLOW_RESOLUTION,
      blendMode: "add",
    }),
  ];
  const trails = new Sprite();
  trails.visible = false;
  const trailStamp = new Graphics(boids.context);
  trailStamp.alpha = TRAIL_STAMP_ALPHA;
  // Erasing with a translucent rect scales the whole trail layer down a little.
  const trailFade = new Graphics();
  trailFade.blendMode = "erase";
  // Each is rendered into the trail layer on its own; a parent makes sure its alpha and blend
  // mode apply, as they would on the stage.
  const trailFadeRoot = new Container({ children: [trailFade] });
  const trailStampRoot = new Container({ children: [trailStamp] });
  let trailTexture: RenderTexture | undefined;
  const player = new Graphics();
  const brush = new Graphics();
  // The Walls go over the Food Patches, whose opaque wash would hide the inner half of the edge.
  app.stage.addChild(
    ground.image,
    specks.image,
    foodPatchMask,
    foodPatchLayer,
    walls,
    food,
    carcasses,
    trails,
    obstacleMask,
    obstacles,
    hoverOverlay,
    eatingRings,
    glow,
    boids,
    eyes,
    player,
    brush,
  );

  // Where the pointer is on screen, or undefined when it is off the canvas. Hovering is a view
  // concern: it reads snapshots and never touches the World.
  let pointer: { x: number; y: number } | undefined;
  let view: View = { scale: 1, offsetX: 0, offsetY: 0 };
  let brushRadius: number | undefined;
  // The Food Patches last drawn, which the core keeps as one array until one is painted or erased.
  let drawnFoodPatches: readonly FoodPatchSnapshot[] | undefined;
  // The Thickets last drawn, which the core keeps as one array until one is painted or erased.
  let drawnThickets: readonly ThicketSnapshot[] | undefined;
  // Each Food Patch's and Thicket's outline, kept for as long as the core keeps its discs.
  const outlines = new WeakMap<readonly Disc[], BlobPiece[]>();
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

  // Whether the press still held began on the World. One that began elsewhere, such as on a Panel's
  // title bar to drag it, is not the World's, wherever the pointer goes before it is released.
  let pressedOnWorld = false;

  /**
   * Whether a move is the pointer's over the World. PixiJS hears every move on the page, including
   * over Panels laid on top of the canvas and its own still-pointer repeats, so only a move whose
   * target is the canvas itself counts.
   */
  function movesOverWorld(event: FederatedPointerEvent): boolean {
    return event.nativeEvent.target === app.canvas && (event.buttons === 0 || pressedOnWorld);
  }

  app.stage.eventMode = "static";
  app.stage.hitArea = app.screen;
  app.stage.on("pointermove", (event) => {
    if (!movesOverWorld(event)) return;
    pointer = { x: event.global.x, y: event.global.y };
    emitEvent("move", event);
  });
  app.stage.on("pointerdown", (event) => {
    pressedOnWorld = true;
    emitEvent("down", event);
  });
  app.stage.on("pointerup", (event) => {
    pressedOnWorld = false;
    emitEvent("up", event);
  });
  app.stage.on("pointerupoutside", (event) => {
    pressedOnWorld = false;
    emitEvent("up", event);
  });
  app.canvas.addEventListener("pointerleave", (event) => {
    pointer = undefined;
    const bounds = app.canvas.getBoundingClientRect();
    emit("leave", event.clientX - bounds.left, event.clientY - bounds.top);
  });

  /** Fades the trail layer a little and stamps this frame's Boids onto it. */
  function stampTrails(): void {
    const { width, height } = app.screen;
    // A resize also rescales the World on screen, so the old trails would no longer line up.
    let target = trailTexture;
    const fresh = !target || target.width !== width || target.height !== height;
    if (!target || fresh) {
      target?.destroy(true);
      target = RenderTexture.create({
        width,
        height,
        resolution: app.renderer.resolution,
        antialias: true,
      });
      trailTexture = target;
      trails.texture = target;
      trailFade
        .clear()
        .rect(0, 0, width, height)
        .fill({ color: 0x000000, alpha: TRAIL_FADE_ALPHA });
    }
    app.renderer.render({
      container: trailFadeRoot,
      target,
      clear: fresh,
      clearColor: [0, 0, 0, 0],
    });
    app.renderer.render({ container: trailStampRoot, target, clear: false });
  }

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

    setTrails(on) {
      trails.visible = on;
      if (!on) {
        // Freed, so trails start afresh the next time they are switched on.
        trails.texture = Texture.EMPTY;
        trailTexture?.destroy(true);
        trailTexture = undefined;
      }
    },

    framesPerSecond: () => frameRate.framesPerSecond(),

    showLandscape(landscape, randomSeed) {
      decoration = decorationOf(landscape.name, randomSeed);
      app.renderer.background.color = decoration.palette.letterbox;
      // Redrawn in the new Palette at the next display frame.
      drawnFoodPatches = undefined;
      drawnThickets = undefined;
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
      const { palette } = decoration;
      ground.update(decoration, snapshot.width, snapshot.height, view);
      specks.update(decoration, snapshot.width, snapshot.height, snapshot.obstacles, view);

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
      // Drawn in World units, so the Patches and Thickets are traced only when they change, not
      // each time.
      foodPatches.position.set(offsetX, offsetY);
      foodPatches.scale.set(scale);
      if (snapshot.foodPatches !== drawnFoodPatches) {
        drawnFoodPatches = snapshot.foodPatches;
        // Opaque, so that where Patches overlap the wash doesn't build up into a darker seam.
        drawBlobs(foodPatches, snapshot.foodPatches, outlines, palette.foodGround.poor);
      }
      thickets.position.set(offsetX, offsetY);
      thickets.scale.set(scale);
      if (snapshot.thickets !== drawnThickets) {
        drawnThickets = snapshot.thickets;
        drawBlobs(thickets, snapshot.thickets, outlines, palette.thicket.base);
      }
      fertileGround.clear();
      for (const ground of snapshot.fertileGround) {
        // How much of it is left to grow and eat, so it wears away as it is used up.
        const freshness = freshnessOf(
          ground.energy,
          ground.energyFaded,
          FERTILE_GROUND_MIN_FRESHNESS,
        );
        fertileGround
          .circle(offsetX + ground.x * scale, offsetY + ground.y * scale, ground.radius * scale)
          .fill({ color: FERTILE_GROUND_COLOUR, alpha: FERTILE_GROUND_FILL_ALPHA * freshness })
          .stroke({
            color: FERTILE_GROUND_COLOUR,
            width: FERTILE_GROUND_EDGE_WIDTH_PIXELS,
            alpha: FERTILE_GROUND_EDGE_ALPHA * freshness,
          });
      }
      food.clear();
      for (const { x, y, energy } of snapshot.food) {
        const radius = Math.max(
          FOOD_MIN_RADIUS_PIXELS,
          FOOD_RADIUS_PIXELS * Math.sqrt(energy / DEFAULT_FOOD_RICHNESS),
        );
        food.circle(offsetX + x * scale, offsetY + y * scale, radius);
      }
      if (snapshot.food.length > 0) food.fill(FOOD_COLOUR);

      carcasses.clear();
      for (const carcass of snapshot.carcasses) {
        const colour = snapshot.species[carcass.speciesId]?.colour ?? BRUSH_COLOUR;
        // How much of it is left, so it dims as it fades or is eaten.
        const freshness = freshnessOf(carcass.energy, carcass.energyAtDeath, CARCASS_MIN_FRESHNESS);
        carcasses
          .circle(
            offsetX + carcass.x * scale,
            offsetY + carcass.y * scale,
            Math.max(CARCASS_MIN_RADIUS_PIXELS, carcass.size * scale),
          )
          .fill({ color: colour, alpha: CARCASS_FILL_ALPHA * freshness })
          .stroke({
            color: colour,
            width: CARCASS_EDGE_WIDTH_PIXELS,
            alpha: CARCASS_EDGE_ALPHA * freshness,
          });
      }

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
      if (snapshot.obstacles.length > 0) obstacles.fill(palette.obstacle.base);

      // One fill per Species, so each is tinted by its colour without a fill call per Boid.
      const boidsBySpecies = snapshot.species.map((): BoidSnapshot[] => []);
      for (const boid of snapshot.boids) boidsBySpecies[boid.speciesId]?.push(boid);
      boids.clear();
      eyes.clear();
      for (const species of snapshot.species) {
        const members = boidsBySpecies[species.id] ?? [];
        if (members.length === 0) continue;
        for (const boid of members) drawBoid(boids, eyes, boid, view);
        boids.fill(species.colour);
      }
      if (snapshot.boids.length > 0) eyes.fill({ color: EYE_COLOUR, alpha: EYE_ALPHA });
      eatingRings.clear();
      let eating = 0;
      for (const boid of snapshot.boids) {
        if (!boid.eating) continue;
        eatingRings.circle(
          offsetX + boid.x * scale,
          offsetY + boid.y * scale,
          boid.genome.size * scale * EATING_RING_REACH,
        );
        eating++;
      }
      // One stroke for every eating Boid.
      if (eating > 0) {
        eatingRings.stroke({
          color: FOOD_COLOUR,
          width: EATING_RING_WIDTH_PIXELS,
          alpha: EATING_RING_ALPHA,
        });
      }
      if (trails.visible) stampTrails();

      hoverOverlay.clear();
      const hovered =
        pointer &&
        nearestBoid(
          snapshot,
          (pointer.x - offsetX) / scale,
          (pointer.y - offsetY) / scale,
          HOVER_REACH_PIXELS / scale,
        );
      if (hovered) drawHoverOverlay(hoverOverlay, hovered, snapshot, view);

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
      ground.destroy();
      specks.destroy();
      trailTexture?.destroy(true);
      trailStampRoot.destroy({ children: true });
      trailFadeRoot.destroy({ children: true });
      app.destroy({ removeView: true }, { children: true });
    },
  };
}

/**
 * Draws every Blob, a Food Patch or a Thicket, into `graphics` in `colour`, in World units. A Blob
 * of one disc is a circle; one of several is one smooth outline, so its overlaps show no seams and
 * its joins are rounded. Outlines are traced once per Blob and kept in `outlines`.
 */
function drawBlobs(
  graphics: Graphics,
  blobs: readonly KeptBlob[],
  outlines: WeakMap<readonly Disc[], BlobPiece[]>,
  colour: number,
): void {
  graphics.clear();
  for (const blob of blobs) {
    if (blob.moreDiscs.length === 0) {
      graphics.circle(blob.x, blob.y, blob.radius).fill(colour);
      continue;
    }
    let shapes = outlines.get(blob.moreDiscs);
    if (!shapes) {
      shapes = blobOutline(discsOf(blob));
      outlines.set(blob.moreDiscs, shapes);
    }
    for (const { outline, holes } of shapes) {
      graphics.poly([...outline]).fill(colour);
      for (const hole of holes) graphics.poly([...hole]).cut();
    }
  }
}

/**
 * How much is left of something that wears away, `left` of `whole`, for dimming it as it does, but
 * never below `min`, so that even nearly gone it stays visible.
 */
function freshnessOf(left: number, whole: number, min: number): number {
  return Math.max(min, whole > 0 ? left / whole : 0);
}

/**
 * Draws a Boid's outline, pointing along its heading, into `outlines` for the next fill, and its
 * eyes into `eyes`. Runs for every Boid every frame, so it reads the Genome once and rotates the
 * outline with its own sine and cosine rather than a PixiJS transform.
 */
function drawBoid(outlines: Graphics, eyes: Graphics, boid: BoidSnapshot, view: View): void {
  const { size, diet, sightConeWidthRadians } = boid.genome;
  const radius = size * view.scale;
  const cos = Math.cos(boid.headingRadians);
  const sin = Math.sin(boid.headingRadians);
  const x = view.offsetX + boid.x * view.scale;
  const y = view.offsetY + boid.y * view.scale;
  // A fresh array per Boid: PixiJS keeps the one it is given until the frame is built.
  const outline = new Array<number>(OUTLINE_VERTEX_COUNT * 2);
  for (let vertex = 0; vertex < OUTLINE_VERTEX_COUNT; vertex++) {
    const reach = radius * outlineReach(vertex, diet);
    const along = (OUTLINE_COS[vertex] ?? 0) * OUTLINE_HALF_LENGTH * reach;
    const across = (OUTLINE_SIN[vertex] ?? 0) * OUTLINE_HALF_WIDTH * reach;
    outline[vertex * 2] = x + along * cos - across * sin;
    outline[vertex * 2 + 1] = y + along * sin + across * cos;
  }
  outlines.poly(outline);

  if (radius < EYE_MIN_BOID_RADIUS_PIXELS) return;
  const eyeAngle = eyeAngleRadians(sightConeWidthRadians);
  const along = Math.cos(eyeAngle) * OUTLINE_HALF_LENGTH * EYE_REACH * radius;
  const across = Math.sin(eyeAngle) * OUTLINE_HALF_WIDTH * EYE_REACH * radius;
  const eyeRadius = radius * EYE_RADIUS_RATIO;
  drawEye(eyes, x + along * cos - across * sin, y + along * sin + across * cos, eyeRadius);
  drawEye(eyes, x + along * cos + across * sin, y + along * sin - across * cos, eyeRadius);
}

function drawEye(eyes: Graphics, x: number, y: number, radius: number): void {
  if (radius < EYE_ROUND_MIN_RADIUS_PIXELS) {
    eyes.rect(x - radius, y - radius, radius * 2, radius * 2);
  } else {
    eyes.circle(x, y, radius);
  }
}

/**
 * How far an outline vertex reaches, as a multiple of the round outline's: Diet pushes the even
 * vertices out into spikes, pulls the odd ones in, and stretches the nose (vertex 0).
 */
function outlineReach(vertex: number, diet: number): number {
  const spike = vertex % 2 === 0 ? DIET_SPIKE_REACH : -DIET_NOTCH_DEPTH;
  const nose = vertex === 0 ? DIET_NOSE_REACH : 0;
  return 1 + diet * (spike + nose);
}

/**
 * Draws the hovered Boid's Sight cone, out as far as it sees from where it is (less in Thicket),
 * its Turning Circle beside it (the two tightest circles it can fly, one each side, touching it
 * where it is and running along its heading) and its Health bar above it.
 */
function drawHoverOverlay(
  overlay: Graphics,
  boid: BoidSnapshot,
  snapshot: WorldSnapshot,
  view: View,
): void {
  const { scale } = view;
  const x = view.offsetX + boid.x * scale;
  const y = view.offsetY + boid.y * scale;
  const colour = snapshot.species[boid.speciesId]?.colour ?? BRUSH_COLOUR;
  const heading = boid.headingRadians;
  const halfWidth = boid.genome.sightConeWidthRadians / 2;
  overlay
    .moveTo(x, y)
    .arc(x, y, boid.sightRange * scale, heading - halfWidth, heading + halfWidth)
    .closePath()
    .fill({ color: colour, alpha: SIGHT_CONE_FILL_ALPHA })
    .stroke({ color: colour, width: 1, alpha: SIGHT_CONE_EDGE_ALPHA });

  const radius = massLawsOf(boid.genome).turningCircleRadius * scale;
  // Each circle's centre lies a radius out from the Boid, square to its heading.
  const acrossX = -Math.sin(heading) * radius;
  const acrossY = Math.cos(heading) * radius;
  overlay
    .circle(x + acrossX, y + acrossY, radius)
    .circle(x - acrossX, y - acrossY, radius)
    .stroke({ color: colour, width: 1, alpha: TURNING_CIRCLE_EDGE_ALPHA });

  const whole = Math.min(1, Math.max(0, boid.healthFraction));
  // Above the outline's furthest reach, a carnivore's nose included, whichever way it faces.
  const barLeft = x - HEALTH_BAR_WIDTH_PIXELS / 2;
  const barTop =
    y -
    boid.genome.size * scale * OUTLINE_HALF_LENGTH * (1 + DIET_SPIKE_REACH + DIET_NOSE_REACH) -
    HEALTH_BAR_GAP_PIXELS -
    HEALTH_BAR_HEIGHT_PIXELS;
  overlay
    .rect(barLeft, barTop, HEALTH_BAR_WIDTH_PIXELS, HEALTH_BAR_HEIGHT_PIXELS)
    .fill({ color: HEALTH_BAR_BACKGROUND_COLOUR, alpha: HEALTH_BAR_BACKGROUND_ALPHA })
    .rect(barLeft, barTop, HEALTH_BAR_WIDTH_PIXELS * whole, HEALTH_BAR_HEIGHT_PIXELS)
    .fill(HEALTH_BAR_COLOUR);
}

/** Each eye's angle off the heading: wider apart the wider the Sight cone. */
function eyeAngleRadians(sightConeWidthRadians: number): number {
  const { min, max } = TRAIT_BOUNDS.sightConeWidthRadians;
  const breadth = (sightConeWidthRadians - min) / (max - min);
  return (
    EYE_ANGLE_NARROWEST_CONE_RADIANS +
    breadth * (EYE_ANGLE_WIDEST_CONE_RADIANS - EYE_ANGLE_NARROWEST_CONE_RADIANS)
  );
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
