import { ENVIRONMENT_BOUNDS, type Environment } from "../core";
import { Panel, type PanelLayout } from "./Panel";
import { TICKS_PER_SECOND } from "./units";

const ENVIRONMENT_PANEL_WIDTH_PX = 220;

/**
 * How the panel names, explains and steps each part of the Environment. Keyed by every part, so a
 * new one won't compile until it has a slider.
 */
const ENVIRONMENT_DISPLAY: {
  readonly [Name in keyof Environment]: {
    label: string;
    hint: string;
    step: number;
    format: (value: number) => string;
  };
} = {
  movementCost: {
    label: "Movement cost",
    hint: "How much Energy moving costs every Boid. Dearer moving favours slower, leaner bodies.",
    step: 0.1,
    format: (value) => `×${value.toFixed(1)}`,
  },
  foodRegrowthRate: {
    label: "Food regrowth",
    hint: "How fast Food regrows in its Food Patches. Faster regrowth makes a richer World that sustains more Boids; zero stops it.",
    step: 0.1,
    format: (value) => `×${value.toFixed(1)}`,
  },
  mutationRate: {
    label: "Mutation rate",
    hint: "The largest change Mutation makes to each Trait of a Child, as a share of the Trait's range. Higher evolves faster but less steadily; zero makes exact copies.",
    step: 0.01,
    format: (value) => `±${(value * 100).toFixed(0)}%`,
  },
  carcassFadeTicks: {
    label: "Carcass fade time",
    hint: "How long a Carcass lasts before it fades to nothing, unless it is eaten first. Slower fading leaves more for scavengers.",
    // Whole seconds at normal speed.
    step: TICKS_PER_SECOND,
    format: (value) => `${(value / TICKS_PER_SECOND).toFixed(0)} s`,
  },
  speciationThreshold: {
    label: "Speciation threshold",
    hint: "How far apart a Species' two most distinct groups must be, as a share of each Trait's range, with size, Diet, sprint and cruise speed counting most, before the smaller becomes a new Species. Lower splits Species more often, and very low lets small Species split on gaps that aren't really there, founding a churn of tiny Species that soon die out; 100% never splits.",
    step: 0.01,
    format: (value) => (value >= 1 ? "never" : `${(value * 100).toFixed(0)}%`),
  },
};

const ENVIRONMENT_PARTS = Object.keys(ENVIRONMENT_DISPLAY) as (keyof Environment)[];

interface EnvironmentPanelProps {
  readonly environment: Environment;
  readonly onEnvironmentChange: (changes: Partial<Environment>) => void;
  readonly layout: PanelLayout;
}

/**
 * The World-wide conditions the user can steer at any time. They change selection, never a Genome
 * (ADR 0001).
 */
export function EnvironmentPanel({
  environment,
  onEnvironmentChange,
  layout,
}: EnvironmentPanelProps) {
  return (
    <Panel
      layout={layout}
      label="Environment"
      title={<strong>Environment</strong>}
      widthPx={ENVIRONMENT_PANEL_WIDTH_PX}
    >
      {ENVIRONMENT_PARTS.map((name) => {
        const { label, hint, step, format } = ENVIRONMENT_DISPLAY[name];
        const { min, max } = ENVIRONMENT_BOUNDS[name];
        return (
          <label
            key={name}
            style={{ display: "flex", flexDirection: "column", gap: 4 }}
            title={hint}
          >
            <span style={{ display: "flex", justifyContent: "space-between" }}>
              <span>{label}</span>
              <span>{format(environment[name])}</span>
            </span>
            <input
              type="range"
              min={min}
              max={max}
              step={step}
              value={environment[name]}
              onChange={(event) => {
                onEnvironmentChange({ [name]: Number(event.target.value) });
              }}
            />
          </label>
        );
      })}
    </Panel>
  );
}
