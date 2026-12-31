import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  createWorld,
  DEFAULT_FOOD_RICHNESS,
  type Environment,
  type World,
  type WorldSnapshot,
} from "../core";
import { createRenderer, type Renderer, type WorldPointer } from "../renderer";
import { createStoryTracker, type SpeciesStory, type StoryTracker } from "../story";
import { Dock, DropLine } from "./Dock";
import { EnvironmentPanel } from "./EnvironmentPanel";
import { DOCK_SIDES, type PanelId } from "./layout";
import { PopulationGraph } from "./PopulationGraph";
import {
  INITIAL_SPECIES_PANEL_INPUT,
  SpeciesPanel,
  type NewSpecies,
  type SpeciesPanelInput,
} from "./SpeciesPanel";
import { PANEL_MARGIN } from "./styles";
import { Toolbar, type TimeSpeed } from "./Toolbar";
import { BRUSH_SPACING, TOOLS, type Tool } from "./tools";
import { ToolsPanel } from "./ToolsPanel";
import { TICKS_PER_SECOND } from "./units";
import { useLayout } from "./useLayout";
import {
  landscapeChoiceOf,
  newWorld,
  replaySearchOf,
  worldFromUrl,
  type LandscapeChoice,
  type WorldFromUrl,
} from "./worldFromUrl";

const MS_PER_TICK = 1000 / TICKS_PER_SECOND;
// Caps catch-up after the tab was hidden, so the sim doesn't stall the page churning ticks.
const MAX_CATCH_UP_TICKS_AT_NORMAL_SPEED = 5;
// Panels re-render from snapshots at about 10 Hz, not every tick (docs/coding-standards.md).
const PANEL_REFRESH_MS = 100;

const NO_STORIES: ReadonlyMap<number, SpeciesStory> = new Map();

// Holds the Toolbar and, below it however many lines it wraps onto, the Docks, with the Floating
// Panels over them all, placed from the page's corner. It lets the pointer through to the World
// everywhere outside the Toolbar and Panels.
const overlayStyle: CSSProperties = {
  position: "absolute",
  inset: 0,
  boxSizing: "border-box",
  padding: PANEL_MARGIN,
  display: "flex",
  flexDirection: "column",
  gap: PANEL_MARGIN,
  pointerEvents: "none",
};

// The space below the Toolbar, which each Dock fills from the top, scrolling past its foot.
const dockAreaStyle: CSSProperties = { position: "relative", flex: 1, minHeight: 0 };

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
  // The whole page, over which Floating Panels are placed.
  const pageRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const speedRef = useRef<TimeSpeed>(1);
  const [world, setWorld] = useState<World>();
  // The World the frame loop runs, swapped by New World without restarting the loop.
  const worldRef = useRef<World>(undefined);
  // What New World lays out next, which the Landscape picker shows: the URL's Landscape, or Random,
  // until the user picks another. New World never changes it, so Random stays Random.
  const [landscapeChoice, setLandscapeChoice] = useState<LandscapeChoice>(() =>
    landscapeChoiceOf(window.location.search),
  );
  const [renderer, setRenderer] = useState<Renderer>();
  const [speed, setSpeed] = useState<TimeSpeed>(1);
  // Trails are a way of viewing the World, so they live here and in the renderer, never in it.
  const [trails, setTrails] = useState(false);
  // The snapshot the panels show, refreshed at about 10 Hz from the latest frame's.
  const [snapshot, setSnapshot] = useState<WorldSnapshot>();
  // Each Species' story, read by the tracker on the same refresh as the snapshot.
  const [stories, setStories] = useState<ReadonlyMap<number, SpeciesStory>>(NO_STORIES);
  // The renderer's display frames per second, whole, read on the same refresh as the snapshot.
  const [framesPerSecond, setFramesPerSecond] = useState<number>();
  const [pendingWraparound, setPendingWraparound] = useState<Pending<boolean>>();
  const [pendingEnvironment, setPendingEnvironment] = useState<Pending<Environment>>();
  const [selectedSpeciesId, setSelectedSpeciesId] = useState<number | undefined>(0);
  // Undefined while the user has put every Tool down, when pressing on the World does nothing.
  const [tool, setTool] = useState<Tool | undefined>("clickSpawn");
  const [foodRichness, setFoodRichness] = useState(DEFAULT_FOOD_RICHNESS);
  // Kept here, not in the Panel, so that it survives the Panel moving between Docks and Floating.
  const [speciesPanelInput, setSpeciesPanelInput] = useState<SpeciesPanelInput>(
    INITIAL_SPECIES_PANEL_INPUT,
  );
  // How the Panels are arranged. It belongs to the UI alone, never to the World or its snapshots.
  const { layout, panelLayout, dockElementRef, dropLine, resetLayout } = useLayout(pageRef);
  // How many createSpecies actions are stamped with the tick that runs next, so the id each will
  // get can be predicted before that tick has run.
  const pendingCreationsRef = useRef({ tick: -1, count: 0 });
  // Where the pointer wants the Player, handed to the World once per frame rather than per pointer
  // event; null takes the Player out of the World.
  const playerTargetRef = useRef<PlayerTarget>({ position: null, sent: true });
  // The snapshot the renderer drew last, shared with everything that reads the World between
  // frames, so that nothing takes a snapshot of its own.
  const latestSnapshotRef = useRef<WorldSnapshot>(undefined);
  // Follows the World running now, and only it: openWorld swaps it with the World.
  const storyTrackerRef = useRef<StoryTracker>(undefined);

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
      openWorld(worldFromUrl(window.location.search, Math.random), newRenderer);
      runWorld(
        worldRef,
        newRenderer,
        () => speedRef.current,
        playerTargetRef.current,
        latestSnapshotRef,
      );
      setRenderer(newRenderer);
    });

    return () => {
      cancelled = true;
      created?.destroy();
    };
  }, []);

  useEffect(() => {
    if (!world) return;
    // While time is paused the World hands out the same snapshot, and the tracker the same stories,
    // so React skips re-rendering, as it does while the frame rate, which changes about once a
    // second, reads the same.
    const refresh = () => {
      const latest = latestSnapshotRef.current;
      const tracker = storyTrackerRef.current;
      setSnapshot(latest);
      if (latest && tracker) {
        tracker.update(latest);
        setStories(tracker.stories());
      }
      const measured = renderer?.framesPerSecond();
      setFramesPerSecond(measured === undefined ? undefined : Math.round(measured));
    };
    refresh();
    const interval = setInterval(refresh, PANEL_REFRESH_MS);
    return () => {
      clearInterval(interval);
    };
  }, [world, renderer]);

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
    renderer?.setBrushRadius(tool === undefined ? undefined : TOOLS[tool].brushRadius);
    // The Player is in the World only while its tool is selected.
    if (tool !== "player") aimPlayer(playerTargetRef.current, null);
  }, [renderer, tool, selectedSpeciesId]);

  useEffect(() => {
    renderer?.setTrails(trails);
  }, [renderer, trails]);

  useEffect(() => {
    if (!world || !renderer) return;
    let lastDab: { x: number; y: number } | undefined;

    function dab(tool: Tool, x: number, y: number): void {
      const tick = nextTick();
      if (!world || tick === undefined) return;
      const action = TOOLS[tool].act({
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
      const tool = toolRef.current;
      if (tool === "player") {
        aimPlayer(
          playerTargetRef.current,
          pointer.kind === "leave" ? null : { x: pointer.x, y: pointer.y },
        );
        return;
      }
      if (pointer.kind === "up") {
        lastDab = undefined;
        return;
      }
      // With no Tool selected, pressing and dragging on the World does nothing.
      if (tool === undefined || pointer.kind === "leave") return;
      if (pointer.kind === "down") {
        dab(tool, pointer.x, pointer.y);
      } else if (
        lastDab &&
        TOOLS[tool].drags &&
        Math.hypot(pointer.x - lastDab.x, pointer.y - lastDab.y) >= BRUSH_SPACING
      ) {
        dab(tool, pointer.x, pointer.y);
      }
    });
  }, [world, renderer]);

  /**
   * Runs `opened` in place of the World running now, if any, and points the page's URL at it, so
   * that reloading or sharing the URL replays it. Everything the UI held about the old World goes
   * with it; the time speed, tool and trails setting are the user's and stay. `shownBy` draws it in
   * its Landscape's Palette, decorated from its Random Seed.
   */
  function openWorld(opened: WorldFromUrl, shownBy: Renderer | undefined): void {
    const created = createWorld(opened.conditions);
    shownBy?.showLandscape(opened.landscape, opened.randomSeed);
    worldRef.current = created;
    const first = created.snapshot();
    latestSnapshotRef.current = first;
    const tracker = createStoryTracker();
    tracker.update(first);
    storyTrackerRef.current = tracker;
    pendingCreationsRef.current = { tick: -1, count: 0 };
    // The Player, if the pointer is steering one, joins the new World at its next frame.
    if (playerTargetRef.current.position !== null) playerTargetRef.current.sent = false;
    setWorld(created);
    setSnapshot(first);
    setStories(tracker.stories());
    // The Environment and wraparound start at the Landscape's defaults, as the URL replays them.
    setPendingWraparound(undefined);
    setPendingEnvironment(undefined);
    setSelectedSpeciesId(0);
    const { pathname, search, hash } = window.location;
    window.history.replaceState(null, "", `${pathname}${replaySearchOf(opened, search)}${hash}`);
  }

  function startNewWorld(): void {
    openWorld(newWorld(landscapeChoice, window.location.search, Math.random), renderer);
    // The old World's trails would linger over the new one.
    if (renderer && trails) {
      renderer.setTrails(false);
      renderer.setTrails(true);
    }
  }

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

  function createSpecies(newSpecies: NewSpecies): void {
    const latest = latestSnapshotRef.current;
    if (!world || !latest) return;
    const { tick } = latest;
    world.submit({ type: "createSpecies", tick, ...newSpecies });
    // The core numbers Species in the order they are added. Speciation adds them too, but only
    // after a tick's actions, so this one's id is the count now plus those created before it on
    // the same tick.
    const pending = pendingCreationsRef.current;
    const earlier = pending.tick === tick ? pending.count : 0;
    pendingCreationsRef.current = { tick, count: earlier + 1 };
    setSelectedSpeciesId(latest.species.length + earlier);
  }

  /** The Panel `panel` names, or nothing while it has nothing to show. */
  function renderPanel(panel: PanelId): ReactNode {
    switch (panel) {
      case "tools":
        return (
          <ToolsPanel
            tool={tool}
            onToolChange={setTool}
            foodRichness={foodRichness}
            onFoodRichnessChange={setFoodRichness}
            layout={panelLayout(panel)}
          />
        );
      case "species":
        return (
          <SpeciesPanel
            species={species}
            stories={stories}
            selectedSpeciesId={selectedSpeciesId}
            onSelectSpecies={setSelectedSpeciesId}
            onCreateSpecies={createSpecies}
            input={speciesPanelInput}
            onInputChange={setSpeciesPanelInput}
            layout={panelLayout(panel)}
          />
        );
      case "population":
        return (
          <PopulationGraph
            species={species}
            sampleIntervalTicks={snapshot?.populationSampleIntervalTicks ?? 1}
            tick={worldTick}
            selectedSpeciesId={selectedSpeciesId}
            layout={panelLayout(panel)}
          />
        );
      case "environment":
        return (
          environment && (
            <EnvironmentPanel
              environment={environment}
              onEnvironmentChange={changeEnvironment}
              layout={panelLayout(panel)}
            />
          )
        );
    }
  }

  return (
    <div ref={pageRef} style={{ position: "relative", width: "100%", height: "100%" }}>
      <div ref={hostRef} style={{ width: "100%", height: "100%" }} />
      <div style={overlayStyle}>
        <Toolbar
          speed={speed}
          onSpeedChange={changeSpeed}
          wraparound={wraparound}
          onWraparoundToggle={toggleWraparound}
          trails={trails}
          onTrailsToggle={() => {
            setTrails(!trails);
          }}
          landscapeChoice={landscapeChoice}
          onLandscapeChoiceChange={setLandscapeChoice}
          onNewWorld={startNewWorld}
          onLayoutReset={resetLayout}
          framesPerSecond={framesPerSecond}
        />
        <div style={dockAreaStyle}>
          {DOCK_SIDES.map((side) => (
            <Dock key={side} side={side} ref={dockElementRef(side)}>
              {layout.docks[side].map((panel) => (
                <Fragment key={panel}>{renderPanel(panel)}</Fragment>
              ))}
            </Dock>
          ))}
        </div>
        {layout.floating.map(({ panel }) => (
          <Fragment key={panel}>{renderPanel(panel)}</Fragment>
        ))}
        {dropLine && <DropLine line={dropLine} />}
      </div>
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
  running: { readonly current: World | undefined },
  renderer: Renderer,
  currentSpeed: () => TimeSpeed,
  playerTarget: PlayerTarget,
  latestSnapshot: { current: WorldSnapshot | undefined },
): void {
  let pendingMs = 0;
  renderer.onFrame((elapsedMs) => {
    // Read each frame, so that New World swaps in a World (and its first snapshot) between frames.
    const world = running.current;
    let snapshot = latestSnapshot.current;
    if (!world || !snapshot) return;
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
  if (latestSnapshot.current) renderer.draw(latestSnapshot.current);
}
