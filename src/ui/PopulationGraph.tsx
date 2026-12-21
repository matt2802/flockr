import type { CSSProperties } from "react";
import type { SpeciesSnapshot } from "../core";
import { SPECIES_CARD_WIDTH } from "./SpeciesCard";
import { PANEL_MARGIN, panelOuterWidth, panelStyle } from "./styles";
import { TICKS_PER_SECOND } from "./units";

const GRAPH_WIDTH = 300;
const GRAPH_HEIGHT = 110;
const LINE_WIDTH = 1.5;
const SELECTED_LINE_WIDTH = 2.5;
// Extinct Species' lines stay, so their history isn't lost, but recede behind the living.
const EXTINCT_LINE_WIDTH = 1;
const EXTINCT_LINE_OPACITY = 0.3;
// Marks where a Species founded by Speciation split off.
const FOUNDING_DOT_RADIUS = 2.5;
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
  /** The World's tick, which places the latest sample that every history ends at. */
  readonly tick: number;
  readonly selectedSpeciesId: number | undefined;
}

/**
 * Each Species' population over the whole run, so booms, crashes and Extinctions show. A Species
 * created or founded later starts its line at the first sample after it, with a dot if it split
 * off by Speciation.
 */
export function PopulationGraph({
  species,
  sampleIntervalTicks,
  tick,
  selectedSpeciesId,
}: PopulationGraphProps) {
  // Samples fall at ticks 0, I, 2I… and every Species' history ends at the latest one.
  const sampleCount = Math.floor(tick / sampleIntervalTicks) + 1;
  let peak = 1;
  for (const entry of species) {
    for (const population of entry.populationHistory) peak = Math.max(peak, population);
  }
  const xOf = (k: number) => (sampleCount > 1 ? (k / (sampleCount - 1)) * GRAPH_WIDTH : 0);
  // Extinct lines first, then living, then the selected Species, so the lines that matter are on top.
  const layerOf = (entry: SpeciesSnapshot) =>
    entry.id === selectedSpeciesId ? 2 : entry.extinct ? 0 : 1;
  const drawOrder = [...species].sort((a, b) => layerOf(a) - layerOf(b));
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
        {drawOrder.map((entry) => {
          const firstSample = sampleCount - entry.populationHistory.length;
          const opacity =
            entry.extinct && entry.id !== selectedSpeciesId ? EXTINCT_LINE_OPACITY : 1;
          const start = entry.populationHistory[0];
          return (
            <g key={entry.id} opacity={opacity}>
              <polyline
                fill="none"
                stroke={entry.colour}
                strokeWidth={lineWidthOf(entry, selectedSpeciesId)}
                strokeLinejoin="round"
                points={entry.populationHistory
                  .map(
                    (population, k) =>
                      `${xOf(firstSample + k).toFixed(1)},${yOf(population).toFixed(1)}`,
                  )
                  .join(" ")}
              />
              {entry.parentSpeciesId !== null && start !== undefined && (
                <circle
                  cx={xOf(firstSample)}
                  cy={yOf(start)}
                  r={FOUNDING_DOT_RADIUS}
                  fill={entry.colour}
                />
              )}
            </g>
          );
        })}
      </svg>
      <div style={mutedStyle}>
        <span>{formatSpan(spanSeconds)} ago</span>
        <span>now</span>
      </div>
    </section>
  );
}

function lineWidthOf(entry: SpeciesSnapshot, selectedSpeciesId: number | undefined): number {
  if (entry.id === selectedSpeciesId) return SELECTED_LINE_WIDTH;
  return entry.extinct ? EXTINCT_LINE_WIDTH : LINE_WIDTH;
}

function formatSpan(seconds: number): string {
  if (seconds < SECONDS_PER_MINUTE) return `${seconds.toFixed(0)} s`;
  return `${(seconds / SECONDS_PER_MINUTE).toFixed(1)} min`;
}
