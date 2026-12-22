import { useEffect, useRef, useState } from "react";
import {
  createWorld,
  DEFAULT_FOOD_RICHNESS,
  DEFAULT_WORLD,
  type Environment,
  type SpeciesDefinition,
  type World,
  type WorldSnapshot,
} from "../core";
import { createRenderer, type Renderer, type WorldPointer } from "../renderer";
import { ControlPanel, type TimeSpeed } from "./ControlPanel";
import { EnvironmentPanel } from "./EnvironmentPanel";
import { PopulationGraph } from "./PopulationGraph";
import { SpeciesCard } from "./SpeciesCard";
import { SpeciesPanel } from "./SpeciesPanel";
import { BRUSH_SPACING, TOOLS, type Tool } from "./tools";
import { TICKS_PER_SECOND } from "./units";

const MS_PER_TICK = 1000 / TICKS_PER_SECOND;
// Caps catch-up after the tab was hidden, so the sim doesn't stall the page churning ticks.
const MAX_CATCH_UP_TICKS_AT_NORMAL_SPEED = 5;
// Panels re-render from snapshots at about 10 Hz, not every tick (docs/coding-standards.md).
const PANEL_REFRESH_MS = 100;

const DEFAULT_WORLD_SPECIES: readonly SpeciesDefinition[] = DEFAULT_WORLD.species ?? [];
// Enough headroom to check the performance target (about 2,000 Boids) without freezing the page.
const MAX_BOID_COUNT_FROM_URL = 10_000;

/**
 * A change the UI has submitted to the World, stamped for `tick`, which the World applies when that
 * tick runs. Until a snapshot shows that tick has run, the panels show the change rather than the
 * World's old value, so a control moved while time is paused stays where the user put it.
 */
interface Pending<Value> {
  readonly tick: number;
  readonly value: Value;
}

/** The World's value, or the pending change to it if the World hasn't applied that yet. */
function shown<Value>(
  worldValue: Value,
  pending: Pending<Value> | undefined,
  worldTick: number,
): Value {
  return pending !== undefined && worldTick <= pending.tick ? pending.value : worldValue;
}

export function App() {
  const hostRef = useRef<HTMLDivElement>(null);
  const speedRef = useRef<TimeSpeed>(1);
  const [world, setWorld] = useState<World>();
  const [renderer, setRenderer] = useState<Renderer>();
  const [speed, setSpeed] = useState<TimeSpeed>(1);
  // Trails are a way of viewing the World, so they live here and in the renderer, never in it.
  const [trails, setTrails] = useState(false);
  // The snapshot the panels show, refreshed at about 10 Hz from the latest frame's.
  const [snapshot, setSnapshot] = useState<WorldSnapshot>();
  const [pendingWraparound, setPendingWraparound] = useState<Pending<boolean>>();
  const [pendingEnvironment, setPendingEnvironment] = useState<Pending<Environment>>();
  const [selectedSpeciesId, setSelectedSpeciesId] = useState<number | undefined>(0);
  const [tool, setTool] = useState<Tool>("clickSpawn");
  const [foodRichness, setFoodRichness] = useState(DEFAULT_FOOD_RICHNESS);
  // How many createSpecies actions are stamped with the tick that runs next, so the id each will
  // get can be predicted before that tick has run.
  const pendingCreationsRef = useRef({ tick: -1, count: 0 });
  // Where the pointer wants the Player, handed to the World once per frame rather than per pointer
  // event; null takes the Player out of the World.
  const playerTargetRef = useRef<PlayerTarget>({ position: null, sent: true });
  // The snapshot the renderer drew last, shared with everything that reads the World between
  // frames, so that nothing takes a snapshot of its own.
  const latestSnapshotRef = useRef<WorldSnapshot>(undefined);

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
        ...DEFAULT_WORLD,
        species: speciesScaledToBoidCountFromUrl(),
      });
      runWorld(
        newWorld,
        newRenderer,
        () => speedRef.current,
        playerTargetRef.current,
        latestSnapshotRef,
      );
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
    // While time is paused the World hands out the same snapshot, so React skips re-rendering.
    const refresh = () => {
      setSnapshot(latestSnapshotRef.current);
    };
    refresh();
    const interval = setInterval(refresh, PANEL_REFRESH_MS);
    return () => {
      clearInterval(interval);
    };
  }, [world]);

  // The latest tool, Species and Food Richness, read by the pointer handler that the renderer keeps
  // for good.
  const toolRef = useRef(tool);
  const selectedSpeciesIdRef = useRef(selectedSpeciesId);
  const foodRichnessRef = useRef(foodRichness);
  useEffect(() => {
    foodRichnessRef.current = foodRichness;
  }, [foodRichness]);
  useEffect(() => {
    toolRef.current = tool;
    selectedSpeciesIdRef.current = selectedSpeciesId;
    renderer?.setBrushRadius(TOOLS[tool].brushRadius);
    // The Player is in the World only while its tool is selected.
    if (tool !== "player") aimPlayer(playerTargetRef.current, null);
  }, [renderer, tool, selectedSpeciesId]);

  useEffect(() => {
    renderer?.setTrails(trails);
  }, [renderer, trails]);

  useEffect(() => {
    if (!world || !renderer) return;
    let lastDab: { x: number; y: number } | undefined;

    function dab(x: number, y: number): void {
      const tick = nextTick();
      if (!world || tick === undefined) return;
      const action = TOOLS[toolRef.current].act({
        x,
        y,
        tick,
        speciesId: selectedSpeciesIdRef.current,
        foodRichness: foodRichnessRef.current,
      });
      if (action) world.submit(action);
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
        TOOLS[toolRef.current].drags &&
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

  /**
   * The next tick the World will run, read from the latest frame's snapshot. Actions are stamped
   * with it, so they take effect immediately and replay exactly.
   */
  function nextTick(): number | undefined {
    return latestSnapshotRef.current?.tick;
  }

  const worldTick = snapshot?.tick ?? 0;
  const wraparound = shown(snapshot?.wraparound ?? false, pendingWraparound, worldTick);
  const environment = snapshot && shown(snapshot.environment, pendingEnvironment, worldTick);
  const species = snapshot?.species ?? [];

  function toggleWraparound(): void {
    const tick = nextTick();
    if (!world || tick === undefined) return;
    world.submit({ type: "setWraparound", tick, wraparound: !wraparound });
    setPendingWraparound({ tick, value: !wraparound });
  }

  function changeEnvironment(changes: Partial<Environment>): void {
    const tick = nextTick();
    if (!world || tick === undefined || !environment) return;
    world.submit({ type: "setEnvironment", tick, environment: changes });
    setPendingEnvironment({ tick, value: { ...environment, ...changes } });
  }

  function createSpecies(definition: SpeciesDefinition): void {
    const latest = latestSnapshotRef.current;
    if (!world || !latest) return;
    const { tick } = latest;
    world.submit({ type: "createSpecies", tick, ...definition });
    // The core numbers Species in the order they are added. Speciation adds them too, but only
    // after a tick's actions, so this one's id is the count now plus those created before it on
    // the same tick.
    const pending = pendingCreationsRef.current;
    const earlier = pending.tick === tick ? pending.count : 0;
    pendingCreationsRef.current = { tick, count: earlier + 1 };
    setSelectedSpeciesId(latest.species.length + earlier);
  }

  const selectedSpecies = species.find((entry) => entry.id === selectedSpeciesId);
  const parentSpecies = species.find((entry) => entry.id === selectedSpecies?.parentSpeciesId);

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
        foodRichness={foodRichness}
        onFoodRichnessChange={setFoodRichness}
      />
      {environment && (
        <EnvironmentPanel environment={environment} onEnvironmentChange={changeEnvironment} />
      )}
      <PopulationGraph
        species={species}
        sampleIntervalTicks={snapshot?.populationSampleIntervalTicks ?? 1}
        tick={worldTick}
        selectedSpeciesId={selectedSpeciesId}
      />
      {selectedSpecies && snapshot && (
        <SpeciesCard
          species={selectedSpecies}
          parentSpecies={parentSpecies}
          boids={snapshot.boids}
        />
      )}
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
  latestSnapshot: { current: WorldSnapshot | undefined },
): void {
  let pendingMs = 0;
  let snapshot = world.snapshot();
  latestSnapshot.current = snapshot;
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
    // Paused, the World hasn't changed: the renderer redraws the last snapshot (for hover and
    // trails) without taking a new one.
    if (ticks > 0) {
      world.advance(ticks);
      snapshot = world.snapshot();
      latestSnapshot.current = snapshot;
    }
    renderer.draw(snapshot);
  });
  renderer.draw(snapshot);
}

/** `?seed=123` replays a particular World; otherwise each visit gets a fresh one. */
function randomSeedFromUrl(): number {
  return integerFromUrl("seed") ?? Math.floor(Math.random() * 2 ** 32);
}

/**
 * The default World's Species, each starting with its share of `?boids=2000` (about that many
 * Boids in all, in the default World's proportions), e.g. to check the performance target.
 */
function speciesScaledToBoidCountFromUrl(): readonly SpeciesDefinition[] {
  const fromUrl = integerFromUrl("boids");
  if (fromUrl === undefined || fromUrl < 0) return DEFAULT_WORLD_SPECIES;
  const wanted = Math.min(fromUrl, MAX_BOID_COUNT_FROM_URL);
  const defaultTotal = DEFAULT_WORLD_SPECIES.reduce((total, s) => total + (s.boidCount ?? 0), 0);
  if (defaultTotal === 0) return DEFAULT_WORLD_SPECIES;
  return DEFAULT_WORLD_SPECIES.map((species) => ({
    ...species,
    boidCount: Math.round(((species.boidCount ?? 0) * wanted) / defaultTotal),
  }));
}

/** The named URL query value as an integer, or undefined when it is missing or not one. */
function integerFromUrl(name: string): number | undefined {
  const param = new URLSearchParams(window.location.search).get(name);
  const fromUrl = param === null || param === "" ? NaN : Number(param);
  return Number.isInteger(fromUrl) ? fromUrl : undefined;
}
