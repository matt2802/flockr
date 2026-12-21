import { useEffect, useRef, useState } from "react";
import {
  createWorld,
  type Environment,
  type FoodPatch,
  type SpeciesDefinition,
  type SpeciesSnapshot,
  type World,
} from "../core";
import { createRenderer, type Renderer, type WorldPointer } from "../renderer";
import { ControlPanel, type TimeSpeed } from "./ControlPanel";
import { EnvironmentPanel } from "./EnvironmentPanel";
import { PopulationGraph } from "./PopulationGraph";
import { SpeciesCard } from "./SpeciesCard";
import { SpeciesPanel, type Tool } from "./SpeciesPanel";
import { TICKS_PER_SECOND } from "./units";

const MS_PER_TICK = 1000 / TICKS_PER_SECOND;
// Caps catch-up after the tab was hidden, so the sim doesn't stall the page churning ticks.
const MAX_CATCH_UP_TICKS_AT_NORMAL_SPEED = 5;
// Panels re-render from snapshots at about 10 Hz, not every tick (docs/coding-standards.md).
const PANEL_REFRESH_MS = 100;

const WORLD_SIZE = { width: 1600, height: 900 };
const DEFAULT_WORLD_SPECIES: readonly SpeciesDefinition[] = [
  { name: "Blue", colour: "#7fd4ff" },
  { name: "Coral", colour: "#ff8a7a" },
];
const DEFAULT_BOID_COUNT = 400;
// A few Food Patches so the default World opens with something to graze. Balancing it is #17.
const DEFAULT_FOOD_PATCHES: readonly FoodPatch[] = [
  { x: 400, y: 300, radius: 120 },
  { x: 1150, y: 600, radius: 120 },
  { x: 800, y: 450, radius: 60 },
];
// Enough headroom to check the performance target (about 2,000 Boids) without freezing the page.
const MAX_BOID_COUNT_FROM_URL = 10_000;

// Brushes, in World units. A drag applies the brush again each time the pointer has moved this far.
const BRUSH_RADIUS = 40;
const BRUSH_SPACING = 20;
const BOIDS_PER_BRUSH_DAB = 4;
// Each dab of the Obstacle brush places one disc. With discs this size at the brush spacing, they
// overlap into a solid stroke.
const OBSTACLE_BRUSH_RADIUS = 20;
// Likewise each dab of the Food brush paints one Food Patch, overlapping into a stroke.
const FOOD_BRUSH_RADIUS = 30;

/** The brush outline each tool shows around the pointer, in World units; undefined for none. */
function brushRadiusFor(tool: Tool): number | undefined {
  switch (tool) {
    case "player":
    case "clickSpawn":
      return undefined;
    case "drawObstacle":
      return OBSTACLE_BRUSH_RADIUS;
    case "paintFood":
      return FOOD_BRUSH_RADIUS;
    case "brushSpawn":
    case "brushRemove":
    case "removeObstacle":
    case "eraseFood":
      return BRUSH_RADIUS;
  }
}

export function App() {
  const hostRef = useRef<HTMLDivElement>(null);
  const speedRef = useRef<TimeSpeed>(1);
  const [world, setWorld] = useState<World>();
  const [renderer, setRenderer] = useState<Renderer>();
  const [speed, setSpeed] = useState<TimeSpeed>(1);
  const [wraparound, setWraparound] = useState(false);
  // Trails are a view setting, so they live here and in the renderer, never in the World.
  const [trails, setTrails] = useState(false);
  const [species, setSpecies] = useState<readonly SpeciesSnapshot[]>([]);
  const [environment, setEnvironment] = useState<Environment>();
  const [populationSampleIntervalTicks, setPopulationSampleIntervalTicks] = useState(1);
  const [selectedSpeciesId, setSelectedSpeciesId] = useState<number | undefined>(0);
  const [tool, setTool] = useState<Tool>("clickSpawn");
  // Every createSpecies action comes from here, and the core numbers Species in creation order, so
  // this predicts the id the next one gets even before its tick has run.
  const nextSpeciesIdRef = useRef(DEFAULT_WORLD_SPECIES.length);
  // Where the pointer wants the Player, handed to the World once per frame rather than per pointer
  // event; null takes the Player out of the World.
  const playerTargetRef = useRef<PlayerTarget>({ position: null, sent: true });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let cancelled = false;
    let created: Renderer | undefined;

    void createRenderer(host).then((newRenderer) => {
      // React may unmount (or StrictMode remount) before PixiJS finishes initialising.
      if (cancelled) {
        newRenderer.destroy();
        return;
      }
      created = newRenderer;
      const newWorld = createWorld({
        randomSeed: randomSeedFromUrl(),
        ...WORLD_SIZE,
        species: DEFAULT_WORLD_SPECIES,
        boidCount: boidCountFromUrl(),
        foodPatches: DEFAULT_FOOD_PATCHES,
      });
      runWorld(newWorld, newRenderer, () => speedRef.current, playerTargetRef.current);
      setWorld(newWorld);
      setRenderer(newRenderer);
    });

    return () => {
      cancelled = true;
      created?.destroy();
    };
  }, []);

  useEffect(() => {
    if (!world) return;
    const refresh = () => {
      const snapshot = world.snapshot();
      setWraparound(snapshot.wraparound);
      setSpecies(snapshot.species);
      setEnvironment(snapshot.environment);
      setPopulationSampleIntervalTicks(snapshot.populationSampleIntervalTicks);
    };
    refresh();
    const interval = setInterval(refresh, PANEL_REFRESH_MS);
    return () => {
      clearInterval(interval);
    };
  }, [world]);

  // The latest tool and Species, read by the pointer handler that the renderer keeps for good.
  const toolRef = useRef(tool);
  const selectedSpeciesIdRef = useRef(selectedSpeciesId);
  useEffect(() => {
    toolRef.current = tool;
    selectedSpeciesIdRef.current = selectedSpeciesId;
    renderer?.setBrushRadius(brushRadiusFor(tool));
    // The Player is in the World only while its tool is in hand.
    if (tool !== "player") aimPlayer(playerTargetRef.current, null);
  }, [renderer, tool, selectedSpeciesId]);

  useEffect(() => {
    renderer?.setTrails(trails);
  }, [renderer, trails]);

  useEffect(() => {
    if (!world || !renderer) return;
    let lastDab: { x: number; y: number } | undefined;

    // Stamped with the next tick to run, so the action takes effect immediately and replays exactly.
    function dab(x: number, y: number): void {
      if (!world) return;
      const tick = world.snapshot().tick;
      const speciesId = selectedSpeciesIdRef.current;
      switch (toolRef.current) {
        case "player":
          break;
        case "clickSpawn":
          if (speciesId !== undefined) world.submit({ type: "spawn", tick, speciesId, x, y });
          break;
        case "brushSpawn":
          if (speciesId !== undefined) {
            world.submit({
              type: "spawn",
              tick,
              speciesId,
              x,
              y,
              count: BOIDS_PER_BRUSH_DAB,
              radius: BRUSH_RADIUS,
            });
          }
          break;
        case "brushRemove":
          world.submit({ type: "removeBoids", tick, x, y, radius: BRUSH_RADIUS });
          break;
        case "drawObstacle":
          world.submit({ type: "placeObstacle", tick, x, y, radius: OBSTACLE_BRUSH_RADIUS });
          break;
        case "removeObstacle":
          world.submit({ type: "removeObstacles", tick, x, y, radius: BRUSH_RADIUS });
          break;
        case "paintFood":
          world.submit({ type: "paintFoodPatch", tick, x, y, radius: FOOD_BRUSH_RADIUS });
          break;
        case "eraseFood":
          world.submit({ type: "eraseFoodPatches", tick, x, y, radius: BRUSH_RADIUS });
          break;
      }
      lastDab = { x, y };
    }

    return renderer.onPointer((pointer: WorldPointer) => {
      if (toolRef.current === "player") {
        aimPlayer(
          playerTargetRef.current,
          pointer.kind === "leave" ? null : { x: pointer.x, y: pointer.y },
        );
        return;
      }
      if (pointer.kind === "leave") return;
      if (pointer.kind === "down") {
        dab(pointer.x, pointer.y);
      } else if (pointer.kind === "up") {
        lastDab = undefined;
      } else if (
        lastDab &&
        toolRef.current !== "clickSpawn" &&
        Math.hypot(pointer.x - lastDab.x, pointer.y - lastDab.y) >= BRUSH_SPACING
      ) {
        dab(pointer.x, pointer.y);
      }
    });
  }, [world, renderer]);

  function changeSpeed(next: TimeSpeed): void {
    speedRef.current = next;
    setSpeed(next);
  }

  function toggleWraparound(): void {
    if (!world) return;
    const snapshot = world.snapshot();
    const next = !snapshot.wraparound;
    // Stamped with the next tick to run, so the toggle takes effect immediately and replays exactly.
    world.submit({ type: "setWraparound", tick: snapshot.tick, wraparound: next });
    setWraparound(next);
  }

  function changeEnvironment(changes: Partial<Environment>): void {
    if (!world || !environment) return;
    // Stamped with the next tick to run, so the change applies from there and replays exactly.
    world.submit({ type: "setEnvironment", tick: world.snapshot().tick, environment: changes });
    setEnvironment({ ...environment, ...changes });
  }

  function createSpecies(definition: SpeciesDefinition): void {
    if (!world) return;
    world.submit({ type: "createSpecies", tick: world.snapshot().tick, ...definition });
    setSelectedSpeciesId(nextSpeciesIdRef.current);
    nextSpeciesIdRef.current++;
  }

  const selectedSpecies = species.find((entry) => entry.id === selectedSpeciesId);

  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      <div ref={hostRef} style={{ width: "100%", height: "100%" }} />
      <ControlPanel
        speed={speed}
        onSpeedChange={changeSpeed}
        wraparound={wraparound}
        onWraparoundToggle={toggleWraparound}
        trails={trails}
        onTrailsToggle={() => {
          setTrails(!trails);
        }}
      />
      <SpeciesPanel
        species={species}
        selectedSpeciesId={selectedSpeciesId}
        onSelectSpecies={setSelectedSpeciesId}
        onCreateSpecies={createSpecies}
        tool={tool}
        onToolChange={setTool}
      />
      {environment && (
        <EnvironmentPanel environment={environment} onEnvironmentChange={changeEnvironment} />
      )}
      <PopulationGraph species={species} sampleIntervalTicks={populationSampleIntervalTicks} />
      {selectedSpecies && <SpeciesCard species={selectedSpecies} />}
    </div>
  );
}

/** Where the pointer wants the Player (null for out of the World), and whether the World has it. */
interface PlayerTarget {
  position: { x: number; y: number } | null;
  sent: boolean;
}

function aimPlayer(target: PlayerTarget, position: PlayerTarget["position"]): void {
  if (position === null && target.position === null) return;
  target.position = position;
  target.sent = false;
}

/**
 * Advances the World at a fixed tick rate scaled by the time speed, however fast the display
 * refreshes. Speed only changes how many ticks run per frame, never what a tick does (ADR 0002).
 */
function runWorld(
  world: World,
  renderer: Renderer,
  currentSpeed: () => TimeSpeed,
  playerTarget: PlayerTarget,
): void {
  let pendingMs = 0;
  let snapshot = world.snapshot();
  renderer.onFrame((elapsedMs) => {
    const speed = currentSpeed();
    const maxPendingMs = MAX_CATCH_UP_TICKS_AT_NORMAL_SPEED * MS_PER_TICK * speed;
    pendingMs = Math.min(pendingMs + elapsedMs * speed, maxPendingMs);
    const ticks = Math.floor(pendingMs / MS_PER_TICK);
    pendingMs -= ticks * MS_PER_TICK;
    // At most one Player action per frame, and none while paused, so pointer motion can't pile
    // actions up in the World's queue. Stamped with the next tick to run, so replays match.
    if (ticks > 0 && !playerTarget.sent) {
      const { position } = playerTarget;
      world.submit(
        position === null
          ? { type: "removePlayer", tick: snapshot.tick }
          : { type: "movePlayer", tick: snapshot.tick, ...position },
      );
      playerTarget.sent = true;
    }
    world.advance(ticks);
    snapshot = world.snapshot();
    renderer.draw(snapshot);
  });
  renderer.draw(snapshot);
}

/** `?seed=123` replays a particular World; otherwise each visit gets a fresh one. */
function randomSeedFromUrl(): number {
  return integerFromUrl("seed") ?? Math.floor(Math.random() * 2 ** 32);
}

/** `?boids=2000` starts the World with that many Boids, e.g. to check the performance target. */
function boidCountFromUrl(): number {
  const fromUrl = integerFromUrl("boids");
  if (fromUrl === undefined || fromUrl < 0) return DEFAULT_BOID_COUNT;
  return Math.min(fromUrl, MAX_BOID_COUNT_FROM_URL);
}

/** The named query parameter as an integer, or undefined when it is missing or not one. */
function integerFromUrl(name: string): number | undefined {
  const param = new URLSearchParams(window.location.search).get(name);
  const fromUrl = param === null || param === "" ? NaN : Number(param);
  return Number.isInteger(fromUrl) ? fromUrl : undefined;
}
