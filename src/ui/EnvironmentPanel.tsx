import type { CSSProperties } from "react";
import { ENVIRONMENT_BOUNDS, type Environment } from "../core";
import { panelStyle } from "./styles";

const environmentPanelStyle: CSSProperties = {
  ...panelStyle,
  // Top right, clear of the time controls and Species panel down the left.
  left: "auto",
  right: 12,
  flexDirection: "column",
  alignItems: "stretch",
  width: 220,
};

// Slider steps per unit of a multiplier setting.
const MULTIPLIER_STEP = 0.1;

interface EnvironmentPanelProps {
  readonly environment: Environment;
  readonly onEnvironmentChange: (changes: Partial<Environment>) => void;
}

/**
 * The World-wide conditions the user can steer at any time. They change selection, never a Genome
 * (ADR 0001).
 */
export function EnvironmentPanel({ environment, onEnvironmentChange }: EnvironmentPanelProps) {
  const { min, max } = ENVIRONMENT_BOUNDS.movementCost;
  return (
    <section style={environmentPanelStyle} aria-label="Environment">
      <strong>Environment</strong>
      <label
        style={{ display: "flex", flexDirection: "column", gap: 4 }}
        title="How much Energy moving costs every Boid. Dearer moving favours slower, leaner bodies."
      >
        <span style={{ display: "flex", justifyContent: "space-between" }}>
          <span>Movement cost</span>
          <span>×{environment.movementCost.toFixed(1)}</span>
        </span>
        <input
          type="range"
          min={min}
          max={max}
          step={MULTIPLIER_STEP}
          value={environment.movementCost}
          onChange={(event) => {
            onEnvironmentChange({ movementCost: Number(event.target.value) });
          }}
        />
      </label>
    </section>
  );
}
