import { useEffect, useRef, useState } from "react";
import { createWorld, type World } from "../core";
import { createRenderer, type Renderer } from "../renderer";
import { ControlPanel, type TimeSpeed } from "./ControlPanel";

const TICKS_PER_SECOND = 60;
const MS_PER_TICK = 1000 / TICKS_PER_SECOND;
// Caps catch-up after the tab was hidden, so the sim doesn't stall the page churning ticks.
const MAX_CATCH_UP_TICKS_AT_NORMAL_SPEED = 5;
// Panels re-render from snapshots at about 10 Hz, not every tick (docs/coding-standards.md).
const PANEL_REFRESH_MS = 100;

const WORLD_SIZE = { width: 1600, height: 900 };
const DEFAULT_BOID_COUNT = 400;
// Enough headroom to check the performance target (about 2,000 Boids) without freezing the page.
const MAX_BOID_COUNT_FROM_URL = 10_000;

export function App() {
  const hostRef = useRef<HTMLDivElement>(null);
  const speedRef = useRef<TimeSpeed>(1);
  const [world, setWorld] = useState<World>();
  const [speed, setSpeed] = useState<TimeSpeed>(1);
  const [wraparound, setWraparound] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let cancelled = false;
    let renderer: Renderer | undefined;

    void createRenderer(host).then((created) => {
      // React may unmount (or StrictMode remount) before PixiJS finishes initialising.
      if (cancelled) {
        created.destroy();
        return;
      }
      renderer = created;
      const newWorld = createWorld({
        randomSeed: randomSeedFromUrl(),
        ...WORLD_SIZE,
        boidCount: boidCountFromUrl(),
      });
      runWorld(newWorld, created, () => speedRef.current);
      setWorld(newWorld);
    });

    return () => {
      cancelled = true;
      renderer?.destroy();
    };
  }, []);

  useEffect(() => {
    if (!world) return;
    const refresh = () => {
      setWraparound(world.snapshot().wraparound);
    };
    refresh();
    const interval = setInterval(refresh, PANEL_REFRESH_MS);
    return () => {
      clearInterval(interval);
    };
  }, [world]);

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

  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      <div ref={hostRef} style={{ width: "100%", height: "100%" }} />
      <ControlPanel
        speed={speed}
        onSpeedChange={changeSpeed}
        wraparound={wraparound}
        onWraparoundToggle={toggleWraparound}
      />
    </div>
  );
}

/**
 * Advances the World at a fixed tick rate scaled by the time speed, however fast the display
 * refreshes. Speed only changes how many ticks run per frame, never what a tick does (ADR 0002).
 */
function runWorld(world: World, renderer: Renderer, currentSpeed: () => TimeSpeed): void {
  let pendingMs = 0;
  renderer.onFrame((elapsedMs) => {
    const speed = currentSpeed();
    const maxPendingMs = MAX_CATCH_UP_TICKS_AT_NORMAL_SPEED * MS_PER_TICK * speed;
    pendingMs = Math.min(pendingMs + elapsedMs * speed, maxPendingMs);
    const ticks = Math.floor(pendingMs / MS_PER_TICK);
    pendingMs -= ticks * MS_PER_TICK;
    world.advance(ticks);
    renderer.draw(world.snapshot());
  });
  renderer.draw(world.snapshot());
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
