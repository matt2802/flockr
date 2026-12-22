import { Fragment, type CSSProperties } from "react";
import {
  gutAndDigestionOf,
  healthAndHealingOf,
  massAndTurningCircleOf,
  reproductionAndCapacityOf,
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

/** A Spread of Diet, in percentage points on the scale from herbivore to carnivore. */
function formatDietSpread(value: number): string {
  return `${(value * 100).toFixed(0)}%`;
}

// Averages this close to zero read as ignoring rather than a faint chase or flee.
const IGNORE_THRESHOLD = 0.005;

/** An Attitude as the direction it steers and how strongly: "chase 1.20", "ignore", "flee 2.00". */
function formatAttitude(value: number): string {
  if (Math.abs(value) < IGNORE_THRESHOLD) return "ignore";
  return `${value > 0 ? "chase" : "flee"} ${Math.abs(value).toFixed(2)}`;
}

/** A Spread of an Attitude: how far apart the Boids sit on the chase–flee scale. */
function formatAttitudeSpread(value: number): string {
  return value.toFixed(2);
}

type Section = "Physical" | "Flocking" | "Diet and Attitudes";

/**
 * How the Species Card names and shows each Trait, converting the core's World units, ticks and
 * radians for display, and the section it sits under. Keyed by every TraitName, so a new Trait
 * won't compile until it has a row. A Trait whose value reads as a word or a direction ("chase",
 * "carnivore") gets a `formatSpread`, since its Spread is a plain distance; the others show their
 * Spread in the same units as the value.
 */
const TRAIT_DISPLAY: {
  readonly [Name in TraitName]: {
    section: Section;
    label: string;
    format: (value: number) => string;
    formatSpread?: (value: number) => string;
  };
} = {
  speed: {
    section: "Physical",
    label: "Speed",
    format: (value) => `${(value * TICKS_PER_SECOND).toFixed(0)} u/s`,
  },
  size: { section: "Physical", label: "Size", format: (value) => `${value.toFixed(1)} u` },
  sightRange: {
    section: "Physical",
    label: "Sight range",
    format: (value) => `${value.toFixed(0)} u`,
  },
  sightConeWidthRadians: {
    section: "Physical",
    label: "Sight cone",
    format: (value) => `${radiansToDegrees(value).toFixed(0)}°`,
  },
  bite: {
    section: "Physical",
    label: "Bite",
    format: (value) => `${(value * TICKS_PER_SECOND).toFixed(0)} Health/s`,
  },
  toughness: { section: "Physical", label: "Toughness", format: (value) => value.toFixed(2) },
  separationWeight: {
    section: "Flocking",
    label: "Separation",
    format: (value) => value.toFixed(2),
  },
  alignmentWeight: { section: "Flocking", label: "Alignment", format: (value) => value.toFixed(2) },
  cohesionWeight: { section: "Flocking", label: "Cohesion", format: (value) => value.toFixed(2) },
  diet: {
    section: "Diet and Attitudes",
    label: "Diet",
    format: formatDiet,
    formatSpread: formatDietSpread,
  },
  // The four Cue Attitudes, labelled by the end of each Cue that a chase is drawn towards.
  sizeAttitude: {
    section: "Diet and Attitudes",
    label: "Bigger Boids",
    format: formatAttitude,
    formatSpread: formatAttitudeSpread,
  },
  approachAttitude: {
    section: "Diet and Attitudes",
    label: "Approaching Boids",
    format: formatAttitude,
    formatSpread: formatAttitudeSpread,
  },
  dietAttitude: {
    section: "Diet and Attitudes",
    label: "Carnivores",
    format: formatAttitude,
    formatSpread: formatAttitudeSpread,
  },
  groupAttitude: {
    section: "Diet and Attitudes",
    label: "Groups",
    format: formatAttitude,
    formatSpread: formatAttitudeSpread,
  },
  foodAttitude: {
    section: "Diet and Attitudes",
    label: "Food",
    format: formatAttitude,
    formatSpread: formatAttitudeSpread,
  },
  carcassAttitude: {
    section: "Diet and Attitudes",
    label: "Carcasses",
    format: formatAttitude,
    formatSpread: formatAttitudeSpread,
  },
  playerAttitude: {
    section: "Diet and Attitudes",
    label: "Player",
    format: formatAttitude,
    formatSpread: formatAttitudeSpread,
  },
};

/** The Species Card's content width, in pixels; the Population Graph sits just left of it. */
export const SPECIES_CARD_WIDTH = 320;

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
  /** The Species it split from by Speciation, if it did. */
  readonly parentSpecies?: SpeciesSnapshot | undefined;
  /** Every living Boid in the World, from the same snapshot as `species`. */
  readonly boids: readonly BoidSnapshot[];
}

/** A tick count as the time it takes at normal speed: "45 s", "12 min 5 s". */
function formatTicks(ticks: number): string {
  const seconds = Math.floor(ticks / TICKS_PER_SECOND);
  const minutes = Math.floor(seconds / 60);
  return minutes > 0 ? `${minutes} min ${seconds % 60} s` : `${seconds} s`;
}

/**
 * The average of `measure` over the Species' living Boids, or null when it has none. Averaged over
 * the Boids rather than worked out from the average Traits, since Mass grows faster than size.
 */
function averageOverBoids(
  speciesId: number,
  boids: readonly BoidSnapshot[],
  measure: (boid: BoidSnapshot) => number,
): number | null {
  let total = 0;
  let count = 0;
  for (const boid of boids) {
    if (boid.speciesId !== speciesId) continue;
    total += measure(boid);
    count++;
  }
  return count === 0 ? null : total / count;
}

const massOf = ({ genome }: BoidSnapshot) => massAndTurningCircleOf(genome).mass;
const energyCapacityOf = ({ genome }: BoidSnapshot) =>
  reproductionAndCapacityOf(genome).energyCapacity;
/** How whole a Boid is, from 0 (dead of its wounds) to 1 (unwounded). */
const healthFractionOf = ({ genome, health }: BoidSnapshot) =>
  health / healthAndHealingOf(genome).maxHealth;
/** How full a Boid's Gut is, from 0 (empty) to 1 (full). */
const gutFillOf = ({ genome, gut }: BoidSnapshot) => gut / gutAndDigestionOf(genome).gutCapacity;

/**
 * A live summary of one Species: where it split from, its population, its average Traits with
 * their Spread beside its Seed, its average Mass, Health, Energy Capacity and Gut fill, and how far its
 * deepest line has evolved.
 */
export function SpeciesCard({ species, parentSpecies, boids }: SpeciesCardProps) {
  const average: Genome | null = species.averageTraits;
  const spread: Genome | null = species.traitSpread;
  const averageMass = averageOverBoids(species.id, boids, massOf);
  const averageHealth = averageOverBoids(species.id, boids, ({ health }) => health);
  const averageHealthFraction = averageOverBoids(species.id, boids, healthFractionOf);
  const averageEnergyCapacity = averageOverBoids(species.id, boids, energyCapacityOf);
  const averageGutFill = averageOverBoids(species.id, boids, gutFillOf);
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
      {parentSpecies && (
        <div
          style={mutedStyle}
          title="The Species this one split from by Speciation, and the time into the run at normal speed."
        >
          Split from{" "}
          <span
            style={{
              display: "inline-block",
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: parentSpecies.colour,
            }}
          />{" "}
          {parentSpecies.name} at {formatTicks(species.foundedTick)}
        </div>
      )}
      <table style={{ borderCollapse: "collapse", width: "100%" }}>
        <thead>
          <tr style={mutedStyle}>
            <th style={{ textAlign: "left", fontWeight: "normal" }}>Trait</th>
            <th style={{ ...cellStyle, fontWeight: "normal" }}>Average</th>
            <th
              style={{ ...cellStyle, fontWeight: "normal" }}
              title="How widely the Trait varies among the Species' living Boids (one standard deviation)."
            >
              Spread
            </th>
            <th style={{ ...cellStyle, fontWeight: "normal" }}>Seed</th>
          </tr>
        </thead>
        <tbody>
          {TRAIT_NAMES.map((name, index) => {
            const { section, label, format, formatSpread = format } = TRAIT_DISPLAY[name];
            const previous = TRAIT_NAMES[index - 1];
            const startsSection = !previous || TRAIT_DISPLAY[previous].section !== section;
            return (
              <Fragment key={name}>
                {startsSection && (
                  <tr style={mutedStyle}>
                    <th colSpan={4} style={sectionStyle}>
                      {section}
                    </th>
                  </tr>
                )}
                <tr>
                  <td>{label}</td>
                  <td style={cellStyle}>{average ? format(average[name]) : "–"}</td>
                  <td style={{ ...cellStyle, ...mutedStyle }}>
                    {spread ? `±${formatSpread(spread[name])}` : "–"}
                  </td>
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
        title="What Bites have left of the Species' Boids' Health on average, and how whole that leaves them. Health when whole grows with Mass; a wounded Boid heals over time, paying for it from its Energy, and dies at 0."
      >
        <span>Average Health</span>
        <span>
          {averageHealth === null || averageHealthFraction === null
            ? "–"
            : `${averageHealth.toFixed(0)} (${(averageHealthFraction * 100).toFixed(0)}%)`}
        </span>
      </div>
      <div
        style={{ display: "flex", justifyContent: "space-between" }}
        title="The most Energy the Species' Boids can hold on average, in proportion to their Mass. Digestion pauses at it, keeping what they have eaten in their Gut, but a Boid reproduces as soon as it has enough Energy, so it rarely gets there."
      >
        <span>Average Energy Capacity</span>
        <span>{averageEnergyCapacity === null ? "–" : averageEnergyCapacity.toFixed(0)}</span>
      </div>
      <div
        style={{ display: "flex", justifyContent: "space-between" }}
        title="How full the Species' Boids' Guts are on average. What a Boid eats waits in its Gut until Digestion turns it into Energy, and a Boid with a full Gut can't eat."
      >
        <span>Average Gut fill</span>
        <span>{averageGutFill === null ? "–" : `${(averageGutFill * 100).toFixed(0)}%`}</span>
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
