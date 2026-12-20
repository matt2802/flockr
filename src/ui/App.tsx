import { useEffect, useRef } from "react";
import { createWorld, type World } from "../core";
import { createRenderer, type Renderer } from "../renderer";

const TICKS_PER_SECOND = 60;
const MS_PER_TICK = 1000 / TICKS_PER_SECOND;
// Caps catch-up after the tab was hidden, so the sim doesn't stall the page churning ticks.
const MAX_TICKS_PER_FRAME = 5;

const DEFAULT_WORLD = { width: 1600, height: 900, boidCount: 120 };

export function App() {
  const hostRef = useRef<HTMLDivElement>(null);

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
      runWorld(createWorld({ randomSeed: randomSeedFromUrl(), ...DEFAULT_WORLD }), created);
    });

    return () => {
      cancelled = true;
      renderer?.destroy();
    };
  }, []);

  return <div ref={hostRef} style={{ width: "100%", height: "100%" }} />;
}

/** Advances the World at a fixed tick rate, however fast the display refreshes. */
function runWorld(world: World, renderer: Renderer): void {
  let pendingMs = 0;
  renderer.onFrame((elapsedMs) => {
    pendingMs = Math.min(pendingMs + elapsedMs, MAX_TICKS_PER_FRAME * MS_PER_TICK);
    const ticks = Math.floor(pendingMs / MS_PER_TICK);
    pendingMs -= ticks * MS_PER_TICK;
    world.advance(ticks);
    renderer.draw(world.snapshot());
  });
  renderer.draw(world.snapshot());
}

/** `?seed=123` replays a particular World; otherwise each visit gets a fresh one. */
function randomSeedFromUrl(): number {
  const param = new URLSearchParams(window.location.search).get("seed");
  const fromUrl = param === null || param === "" ? NaN : Number(param);
  return Number.isInteger(fromUrl) ? fromUrl : Math.floor(Math.random() * 2 ** 32);
}
