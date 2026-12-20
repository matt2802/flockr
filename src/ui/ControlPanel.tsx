import type { CSSProperties } from "react";

/** Multiplier on the normal tick rate: 0 pauses, below 1 is slow motion, above 1 fast-forwards. */
export type TimeSpeed = 0 | 0.25 | 1 | 4;

const SPEEDS: readonly { readonly speed: TimeSpeed; readonly label: string }[] = [
  { speed: 0, label: "Pause" },
  { speed: 0.25, label: "Slow" },
  { speed: 1, label: "Play" },
  { speed: 4, label: "Fast" },
];

const panelStyle: CSSProperties = {
  position: "absolute",
  top: 12,
  left: 12,
  display: "flex",
  gap: 12,
  alignItems: "center",
  padding: "8px 10px",
  background: "rgba(12, 16, 26, 0.85)",
  border: "1px solid #1c2433",
  borderRadius: 6,
  color: "#c8d6e5",
  font: "13px system-ui, sans-serif",
};

function buttonStyle(active: boolean): CSSProperties {
  return {
    padding: "4px 10px",
    background: active ? "#7fd4ff" : "transparent",
    color: active ? "#05070d" : "#c8d6e5",
    border: "1px solid #2d3a50",
    borderRadius: 4,
    cursor: "pointer",
    font: "inherit",
  };
}

interface ControlPanelProps {
  readonly speed: TimeSpeed;
  readonly onSpeedChange: (speed: TimeSpeed) => void;
  readonly wraparound: boolean;
  readonly onWraparoundToggle: () => void;
}

export function ControlPanel({
  speed,
  onSpeedChange,
  wraparound,
  onWraparoundToggle,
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
    </div>
  );
}
