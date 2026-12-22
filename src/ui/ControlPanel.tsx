import { buttonStyle, panelStyle } from "./styles";
import { LANDSCAPE_CHOICES } from "./worldFromUrl";

/** Multiplier on the normal tick rate: 0 pauses, below 1 is slow motion, above 1 fast-forwards. */
export type TimeSpeed = 0 | 0.25 | 1 | 4;

const SPEEDS: readonly { readonly speed: TimeSpeed; readonly label: string }[] = [
  { speed: 0, label: "Pause" },
  { speed: 0.25, label: "Slow" },
  { speed: 1, label: "Play" },
  { speed: 4, label: "Fast" },
];

interface ControlPanelProps {
  readonly speed: TimeSpeed;
  readonly onSpeedChange: (speed: TimeSpeed) => void;
  readonly wraparound: boolean;
  readonly onWraparoundToggle: () => void;
  readonly trails: boolean;
  readonly onTrailsToggle: () => void;
  /** The label of the Landscape the running World was laid out from, once there is one. */
  readonly landscapeLabel: string | undefined;
  /** The name of the Landscape New World lays out next, or RANDOM_LANDSCAPE. */
  readonly landscapeChoice: string;
  readonly onLandscapeChoiceChange: (landscapeName: string) => void;
  readonly onNewWorld: () => void;
}

export function ControlPanel({
  speed,
  onSpeedChange,
  wraparound,
  onWraparoundToggle,
  trails,
  onTrailsToggle,
  landscapeLabel,
  landscapeChoice,
  onLandscapeChoiceChange,
  onNewWorld,
}: ControlPanelProps) {
  return (
    <div style={panelStyle}>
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
      <span title="The Landscape the running World was laid out from">
        Landscape: <strong>{landscapeLabel ?? "…"}</strong>
      </span>
      <div role="group" aria-label="New World" style={{ display: "flex", gap: 4 }}>
        <select
          aria-label="Landscape for New World"
          title="The Landscape New World lays out: Random picks one"
          value={landscapeChoice}
          style={buttonStyle(false)}
          onChange={(event) => {
            onLandscapeChoiceChange(event.target.value);
          }}
        >
          {LANDSCAPE_CHOICES.map((choice) => (
            <option key={choice.name} value={choice.name} style={{ background: "#0c101a" }}>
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
    </div>
  );
}
