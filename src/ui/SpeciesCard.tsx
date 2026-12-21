import { Fragment, type CSSProperties } from "react";
import {
  massAndTurningCircleOf,
  TRAIT_NAMES,
  type BoidSnapshot,
  type Genome,
  type SpeciesSnapshot,
  type TraitName,
} from "../core";
import { PANEL_MARGIN, panelStyle } from "./styles";
import { radiansToDegrees, TICKS_PER_SECOND } from "./units";

/** Diet as how carnivorous it is: "0% carnivore" is a pure herbivore. */
function formatDiet(value: number): string {
  return `${(value * 100).toFixed(0)}% carnivore`;
}

// Averages this close to zero read as ignoring rather than a faint chase or flee.
const IGNORE_THRESHOLD = 0.005;

/** An Attitude as the direction it steers and how strongly: "chase 1.20", "ignore", "flee 2.00". */
function formatAttitude(value: number): string {
  if (Math.abs(value) < IGNORE_THRESHOLD) return "ignore";
  return `${value > 0 ? "chase" : "flee"} ${Math.abs(value).toFixed(2)}`;
}

type Section = "Body" | "Flocking" | "Diet and Attitudes";

/**
 * How the Species Card names and shows each Trait, converting the core's World units, ticks and
 * radians for display, and the section it sits under. Keyed by every TraitName, so a new Trait
 * won't compile until it has a row.
 */
const TRAIT_DISPLAY: {
  readonly [Name in TraitName]: {
    section: Section;
    label: string;
    format: (value: number) => string;
  };
} = {
  speed: {
    section: "Body",
    label: "Speed",
    format: (value) => `${(value * TICKS_PER_SECOND).toFixed(0)} u/s`,
  },
  size: { section: "Body", label: "Size", format: (value) => `${value.toFixed(1)} u` },
  sightRange: { section: "Body", label: "Sight range", format: (value) => `${value.toFixed(0)} u` },
  sightConeWidthRadians: {
    section: "Body",
    label: "Sight cone",
    format: (value) => `${radiansToDegrees(value).toFixed(0)}°`,
  },
  bite: {
    section: "Body",
    label: "Bite",
    format: (value) => `${(value * TICKS_PER_SECOND).toFixed(0)} Energy/s`,
  },
  toughness: { section: "Body", label: "Toughness", format: (value) => value.toFixed(2) },
  separationWeight: {
    section: "Flocking",
    label: "Separation",
    format: (value) => value.toFixed(2),
  },
  alignmentWeight: { section: "Flocking", label: "Alignment", format: (value) => value.toFixed(2) },
  cohesionWeight: { section: "Flocking", label: "Cohesion", format: (value) => value.toFixed(2) },
  diet: { section: "Diet and Attitudes", label: "Diet", format: formatDiet },
  // The four Cue Attitudes, labelled by the end of each Cue that a chase is drawn towards.
  sizeAttitude: { section: "Diet and Attitudes", label: "Bigger Boids", format: formatAttitude },
  approachAttitude: {
    section: "Diet and Attitudes",
    label: "Approaching Boids",
    format: formatAttitude,
  },
  dietAttitude: { section: "Diet and Attitudes", label: "Carnivores", format: formatAttitude },
  groupAttitude: { section: "Diet and Attitudes", label: "Groups", format: formatAttitude },
  foodAttitude: { section: "Diet and Attitudes", label: "Food", format: formatAttitude },
  carcassAttitude: { section: "Diet and Attitudes", label: "Carcasses", format: formatAttitude },
  playerAttitude: { section: "Diet and Attitudes", label: "Player", format: formatAttitude },
};

/** The Species Card's content width, in pixels; the Population Graph sits just left of it. */
export const SPECIES_CARD_WIDTH = 260;

const cardStyle: CSSProperties = {
  ...panelStyle,
  // Bottom right, clear of the Species panel down the left.
  top: "auto",
  left: "auto",
  bottom: PANEL_MARGIN,
  right: PANEL_MARGIN,
  flexDirection: "column",
  alignItems: "stretch",
  width: SPECIES_CARD_WIDTH,
};

const cellStyle: CSSProperties = { padding: "1px 0", textAlign: "right" };
const mutedStyle: CSSProperties = { opacity: 0.6 };
const sectionStyle: CSSProperties = { textAlign: "left", fontWeight: "normal", paddingTop: 6 };

interface SpeciesCardProps {
  readonly species: SpeciesSnapshot;
  /** Every living Boid in the World, from the same snapshot as `species`. */
  readonly boids: readonly BoidSnapshot[];
}

/**
 * The average Mass of the Species' living Boids, or null when it has none. Averaged over the Boids
 * rather than worked out from the average Traits, since Mass grows faster than size.
 */
function averageMassOf(speciesId: number, boids: readonly BoidSnapshot[]): number | null {
  let total = 0;
  let count = 0;
  for (const boid of boids) {
    if (boid.speciesId !== speciesId) continue;
    total += massAndTurningCircleOf(boid.genome).mass;
    count++;
  }
  return count === 0 ? null : total / count;
}

/**
 * A live summary of one Species: its population, its average Traits beside its Seed, its average
 * Mass, and how far its deepest line has evolved.
 */
export function SpeciesCard({ species, boids }: SpeciesCardProps) {
  const average: Genome | null = species.averageTraits;
  const averageMass = averageMassOf(species.id, boids);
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
          {TRAIT_NAMES.map((name, index) => {
            const { section, label, format } = TRAIT_DISPLAY[name];
            const previous = TRAIT_NAMES[index - 1];
            const startsSection = !previous || TRAIT_DISPLAY[previous].section !== section;
            return (
              <Fragment key={name}>
                {startsSection && (
                  <tr style={mutedStyle}>
                    <th colSpan={3} style={sectionStyle}>
                      {section}
                    </th>
                  </tr>
                )}
                <tr>
                  <td>{label}</td>
                  <td style={cellStyle}>{average ? format(average[name]) : "–"}</td>
                  <td style={{ ...cellStyle, ...mutedStyle }}>{format(species.seed[name])}</td>
                </tr>
              </Fragment>
            );
          })}
        </tbody>
      </table>
      <div
        style={{ display: "flex", justifyContent: "space-between" }}
        title="How heavy the Species' Boids are on average, from their size and Toughness. A default Seed's Boid has a Mass of 1; heavier Boids have a wider Turning Circle."
      >
        <span>Average Mass</span>
        <span>{averageMass === null ? "–" : averageMass.toFixed(2)}</span>
      </div>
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
