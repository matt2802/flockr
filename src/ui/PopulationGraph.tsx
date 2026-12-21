import type { CSSProperties } from "react";
import type { SpeciesSnapshot } from "../core";
import { SPECIES_CARD_WIDTH } from "./SpeciesCard";
import { PANEL_MARGIN, panelOuterWidth, panelStyle } from "./styles";
import { TICKS_PER_SECOND } from "./units";

const GRAPH_WIDTH = 300;
const GRAPH_HEIGHT = 110;
const LINE_WIDTH = 1.5;
const SECONDS_PER_MINUTE = 60;

const graphPanelStyle: CSSProperties = {
  ...panelStyle,
  // Along the bottom, just left of the Species Card.
  top: "auto",
  left: "auto",
  bottom: PANEL_MARGIN,
  right: PANEL_MARGIN + panelOuterWidth(SPECIES_CARD_WIDTH) + PANEL_MARGIN,
  flexDirection: "column",
  alignItems: "stretch",
  gap: 4,
};

const mutedStyle: CSSProperties = {
  opacity: 0.6,
  display: "flex",
  justifyContent: "space-between",
};

interface PopulationGraphProps {
  readonly species: readonly SpeciesSnapshot[];
  /** Ticks between the samples in each Species' population history. */
  readonly sampleIntervalTicks: number;
}

/** Each Species' population over the whole run, so booms, crashes and Extinctions show. */
export function PopulationGraph({ species, sampleIntervalTicks }: PopulationGraphProps) {
  const sampleCount = species[0]?.populationHistory.length ?? 0;
  let peak = 1;
  for (const entry of species) {
    for (const population of entry.populationHistory) peak = Math.max(peak, population);
  }
  const xOf = (k: number) => (sampleCount > 1 ? (k / (sampleCount - 1)) * GRAPH_WIDTH : 0);
  const yOf = (population: number) => GRAPH_HEIGHT - (population / peak) * GRAPH_HEIGHT;
  const spanSeconds = (Math.max(0, sampleCount - 1) * sampleIntervalTicks) / TICKS_PER_SECOND;

  return (
    <section style={graphPanelStyle} aria-label="Population Graph">
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <strong>Population</strong>
        <span style={{ opacity: 0.6 }}>peak {peak}</span>
      </div>
      <svg
        width={GRAPH_WIDTH}
        height={GRAPH_HEIGHT}
        viewBox={`0 0 ${GRAPH_WIDTH} ${GRAPH_HEIGHT}`}
        role="img"
        aria-label="Population of each Species over time"
        style={{ overflow: "visible" }}
      >
        <line x1={0} y1={GRAPH_HEIGHT} x2={GRAPH_WIDTH} y2={GRAPH_HEIGHT} stroke="#2d3a50" />
        {species.map((entry) => (
          <polyline
            key={entry.id}
            fill="none"
            stroke={entry.colour}
            strokeWidth={LINE_WIDTH}
            strokeLinejoin="round"
            // An Extinct Species' line stays, faded, so its history isn't lost.
            strokeOpacity={entry.extinct ? 0.45 : 1}
            points={entry.populationHistory
              .map((population, k) => `${xOf(k).toFixed(1)},${yOf(population).toFixed(1)}`)
              .join(" ")}
          />
        ))}
      </svg>
      <div style={mutedStyle}>
        <span>{formatSpan(spanSeconds)} ago</span>
        <span>now</span>
      </div>
    </section>
  );
}

function formatSpan(seconds: number): string {
  if (seconds < SECONDS_PER_MINUTE) return `${seconds.toFixed(0)} s`;
  return `${(seconds / SECONDS_PER_MINUTE).toFixed(1)} min`;
}
