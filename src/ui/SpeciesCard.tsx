import type { CSSProperties } from "react";
import { TRAIT_NAMES, type Genome, type SpeciesSnapshot, type TraitName } from "../core";
import { panelStyle } from "./styles";
import { radiansToDegrees, TICKS_PER_SECOND } from "./units";

/**
 * How the Species Card names and shows each Trait, converting the core's World units, ticks and
 * radians for display. Keyed by every TraitName, so a new Trait won't compile until it has a row.
 */
const TRAIT_DISPLAY: {
  readonly [Name in TraitName]: { label: string; format: (value: number) => string };
} = {
  speed: { label: "Speed", format: (value) => `${(value * TICKS_PER_SECOND).toFixed(0)} u/s` },
  size: { label: "Size", format: (value) => `${value.toFixed(1)} u` },
  sightRange: { label: "Sight range", format: (value) => `${value.toFixed(0)} u` },
  sightConeWidthRadians: {
    label: "Sight cone",
    format: (value) => `${radiansToDegrees(value).toFixed(0)}°`,
  },
  separationWeight: { label: "Separation", format: (value) => value.toFixed(2) },
  alignmentWeight: { label: "Alignment", format: (value) => value.toFixed(2) },
  cohesionWeight: { label: "Cohesion", format: (value) => value.toFixed(2) },
};

const cardStyle: CSSProperties = {
  ...panelStyle,
  // Bottom right, clear of the Species panel down the left.
  top: "auto",
  left: "auto",
  bottom: 12,
  right: 12,
  flexDirection: "column",
  alignItems: "stretch",
  width: 220,
};

const cellStyle: CSSProperties = { padding: "1px 0", textAlign: "right" };
const mutedStyle: CSSProperties = { opacity: 0.6 };

interface SpeciesCardProps {
  readonly species: SpeciesSnapshot;
}

/**
 * A live summary of one Species: its population, its average Traits beside its Seed, and how far
 * its deepest line has evolved.
 */
export function SpeciesCard({ species }: SpeciesCardProps) {
  const average: Genome | null = species.averageTraits;
  return (
    <section style={cardStyle} aria-label={`${species.name} Species Card`}>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <span
          style={{
            width: 12,
            height: 12,
            borderRadius: "50%",
            background: species.colour,
            flexShrink: 0,
          }}
        />
        <strong style={{ flex: 1 }}>{species.name}</strong>
        <span>
          {species.extinct
            ? "Extinct"
            : `${species.population} ${species.population === 1 ? "Boid" : "Boids"}`}
        </span>
      </div>
      <table style={{ borderCollapse: "collapse", width: "100%" }}>
        <thead>
          <tr style={mutedStyle}>
            <th style={{ textAlign: "left", fontWeight: "normal" }}>Trait</th>
            <th style={{ ...cellStyle, fontWeight: "normal" }}>Average</th>
            <th style={{ ...cellStyle, fontWeight: "normal" }}>Seed</th>
          </tr>
        </thead>
        <tbody>
          {TRAIT_NAMES.map((name) => {
            const { label, format } = TRAIT_DISPLAY[name];
            return (
              <tr key={name}>
                <td>{label}</td>
                <td style={cellStyle}>{average ? format(average[name]) : "–"}</td>
                <td style={{ ...cellStyle, ...mutedStyle }}>{format(species.seed[name])}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div
        style={{ display: "flex", justifyContent: "space-between" }}
        title="The most Reproductions separating any living Boid of this Species from one that was Spawned."
      >
        <span>Deepest Lineage Depth</span>
        <span>{species.population > 0 ? species.deepestLineageDepth : "–"}</span>
      </div>
    </section>
  );
}
