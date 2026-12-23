import type { CSSProperties } from "react";
import { buttonStyle, panelStyle } from "./styles";
import { LANDSCAPE_CHOICES, landscapeChoiceIndex, type LandscapeChoice } from "./worldFromUrl";

/** Multiplier on the normal tick rate: 0 pauses, below 1 is slow motion, above 1 fast-forwards. */
export type TimeSpeed = 0 | 0.25 | 1 | 4;

const SPEEDS: readonly { readonly speed: TimeSpeed; readonly label: string }[] = [
  { speed: 0, label: "Pause" },
  { speed: 0.25, label: "Slow" },
  { speed: 1, label: "Play" },
  { speed: 4, label: "Fast" },
];

const toolbarStyle: CSSProperties = {
  ...panelStyle,
  // On a narrow page the Toolbar wraps onto more lines, and the Docks start below however many.
  flexWrap: "wrap",
  rowGap: 8,
  alignSelf: "flex-start",
  pointerEvents: "auto",
};

// Small and muted, as a reading for convenience rather than a control. Tabular figures and a minimum
// width keep the Toolbar from shifting as the number changes.
const frameRateStyle: CSSProperties = {
  fontSize: 11,
  opacity: 0.6,
  fontVariantNumeric: "tabular-nums",
  minWidth: "6ch",
  whiteSpace: "nowrap",
};

interface ToolbarProps {
  readonly speed: TimeSpeed;
  readonly onSpeedChange: (speed: TimeSpeed) => void;
  readonly wraparound: boolean;
  readonly onWraparoundToggle: () => void;
  readonly trails: boolean;
  readonly onTrailsToggle: () => void;
  /**
   * The Landscape New World lays out next, or undefined for Random. It is the running World's own
   * Landscape until the user picks another.
   */
  readonly landscapeChoice: LandscapeChoice;
  readonly onLandscapeChoiceChange: (landscape: LandscapeChoice) => void;
  readonly onNewWorld: () => void;
  readonly onLayoutReset: () => void;
  /** Display frames the renderer draws per second, whole, or undefined before it has a reading. */
  readonly framesPerSecond: number | undefined;
}

/** The strip of buttons at the top left. It is not a Panel, so it never collapses. */
export function Toolbar({
  speed,
  onSpeedChange,
  wraparound,
  onWraparoundToggle,
  trails,
  onTrailsToggle,
  landscapeChoice,
  onLandscapeChoiceChange,
  onNewWorld,
  onLayoutReset,
  framesPerSecond,
}: ToolbarProps) {
  return (
    <div style={toolbarStyle}>
      <div role="group" aria-label="Time speed" style={{ display: "flex", gap: 4 }}>
        {SPEEDS.map((option) => (
          <button
            key={option.label}
            type="button"
            aria-pressed={speed === option.speed}
            style={buttonStyle(speed === option.speed)}
            onClick={() => {
              onSpeedChange(option.speed);
            }}
          >
            {option.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        aria-pressed={wraparound}
        style={buttonStyle(wraparound)}
        onClick={onWraparoundToggle}
        title="Switch the World's edges between Walls and wraparound"
      >
        Edges: {wraparound ? "Wrap" : "Walls"}
      </button>
      <button
        type="button"
        aria-pressed={trails}
        style={buttonStyle(trails)}
        onClick={onTrailsToggle}
        title="Show fading trails behind every Boid"
      >
        Trails: {trails ? "On" : "Off"}
      </button>
      <div role="group" aria-label="New World" style={{ display: "flex", gap: 4 }}>
        <select
          aria-label="Landscape for New World"
          title="The Landscape New World lays out, starting on the running World's: Random picks one"
          // Each option's value is its place in LANDSCAPE_CHOICES: the strings stay in this select.
          value={landscapeChoiceIndex(landscapeChoice)}
          style={buttonStyle(false)}
          onChange={(event) => {
            onLandscapeChoiceChange(LANDSCAPE_CHOICES[Number(event.target.value)]?.landscape);
          }}
        >
          {LANDSCAPE_CHOICES.map((choice, index) => (
            <option key={choice.label} value={index} style={{ background: "#0c101a" }}>
              {choice.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          style={buttonStyle(false)}
          onClick={onNewWorld}
          title="Replace the running World with a new one, from a new Random Seed"
        >
          New World
        </button>
      </div>
      <button
        type="button"
        style={buttonStyle(false)}
        onClick={onLayoutReset}
        title="Put back the default Layout: every Panel Docked in its default place, expanded"
      >
        Reset layout
      </button>
      <span
        style={frameRateStyle}
        title="Display frames drawn per second, over the last second: how smoothly this page runs. The World runs the same Ticks a second whatever it reads."
      >
        {framesPerSecond ?? "–"} fps
      </span>
    </div>
  );
}
