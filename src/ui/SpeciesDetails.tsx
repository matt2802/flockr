import { Fragment, type CSSProperties } from "react";
import {
  ATTITUDES_HELD_AT_ZERO,
  physiqueOf,
  TRAIT_NAMES,
  type SpeciesSnapshot,
  type TraitName,
  type Traits,
} from "../core";
import { PANEL_GAP } from "./styles";
import { radiansToDegrees, TICKS_PER_SECOND } from "./units";

// Averages this close to zero read as ignoring rather than a faint chase or flee.
const IGNORE_THRESHOLD = 0.005;

/** An Attitude as the direction it steers and how strongly: "chase 1.20", "ignore", "flee 2.00". */
function formatAttitude(value: number): string {
  if (Math.abs(value) < IGNORE_THRESHOLD) return "ignore";
  return `${value > 0 ? "chase" : "flee"} ${Math.abs(value).toFixed(2)}`;
}

/**
 * A herbivore's Attitude towards Boids. It never chases one, so a value above 0 only weakens its
 * flight from another Cue (ADR 0016): "flees less 0.40".
 */
function formatHerbivoreAttitudeToBoids(value: number): string {
  return value >= IGNORE_THRESHOLD ? `flees less ${value.toFixed(2)}` : formatAttitude(value);
}

/** A Spread of an Attitude: how far apart the Boids sit on the chase–flee scale. */
function formatAttitudeSpread(value: number): string {
  return value.toFixed(2);
}

/** A fraction from 0 to 1 as a percentage: "90%". */
function formatPercent(value: number): string {
  return `${(value * 100).toFixed(0)}%`;
}

/** A Rating on its 0–20 scale: "10.0 / 20". */
function formatRating(value: number): string {
  return `${value.toFixed(1)} / 20`;
}

/** A Spread of a Rating, in Rating points. */
function formatRatingSpread(value: number): string {
  return value.toFixed(1);
}

/** A speed in World units per tick, as World units per second at normal speed. */
function formatSpeed(speed: number): string {
  return `${(speed * TICKS_PER_SECOND).toFixed(0)} u/s`;
}

type Section = "Physical" | "Movement and Drives" | "Flocking" | "Attitudes";

/**
 * How the Species Card's Advanced part names and shows each Trait, converting the core's World
 * units, ticks and radians for display, and the section it sits under. Keyed by every TraitName, so
 * a new Trait won't compile until it has a row. A Trait whose value reads as a word or a direction
 * ("chase") gets a `formatSpread`, since its Spread is a plain distance; the others
 * show their Spread in the same units as the value. One that means something else to a herbivore gets
 * a `formatForHerbivore`. A Rating shows on its 0–20 scale, with the physical quantity it gives in
 * the row's tooltip (`describe`), read from the Species' average Traits.
 */
const TRAIT_DISPLAY: {
  readonly [Name in TraitName]: {
    section: Section;
    label: string;
    format: (value: number) => string;
    formatSpread?: (value: number) => string;
    formatForHerbivore?: (value: number) => string;
    describe?: (traits: Traits) => string;
  };
} = {
  sprintRating: {
    section: "Physical",
    label: "Sprint",
    format: formatRating,
    formatSpread: formatRatingSpread,
    describe: (traits) =>
      `Sprint Rating: ${formatSpeed(physiqueOf(traits).sprintSpeed)} when it sprints`,
  },
  size: { section: "Physical", label: "Size", format: (value) => `${value.toFixed(1)} u` },
  sightRating: {
    section: "Physical",
    label: "Sight",
    format: formatRating,
    formatSpread: formatRatingSpread,
    describe: (traits) => {
      const { sightRange, sightConeWidthRadians } = physiqueOf(traits);
      return (
        `Sight Rating: the area Sight covers, ${sightRange.toFixed(0)} u out across a ` +
        `${radiansToDegrees(sightConeWidthRadians).toFixed(0)}° cone at this Sight shape`
      );
    },
  },
  sightShape: {
    section: "Physical",
    label: "Sight shape",
    format: (value) => value.toFixed(2),
    describe: () =>
      "How Sight's area splits between range and cone: 0 sees narrow and far, 1 wide and near",
  },
  biteRating: {
    section: "Physical",
    label: "Bite",
    format: formatRating,
    formatSpread: formatRatingSpread,
    describe: (traits) =>
      `Bite Rating: ${(physiqueOf(traits).bite * TICKS_PER_SECOND).toFixed(0)} Health/s ` +
      "before the target's Toughness",
  },
  toughnessRating: {
    section: "Physical",
    label: "Toughness",
    format: formatRating,
    formatSpread: formatRatingSpread,
    describe: (traits) =>
      `Toughness Rating: Toughness ${physiqueOf(traits).toughness.toFixed(2)}, which cuts ` +
      "every Bite and adds Mass",
  },
  staminaRating: {
    section: "Physical",
    label: "Stamina",
    format: formatRating,
    formatSpread: formatRatingSpread,
    describe: (traits) =>
      `Stamina Rating: a full pool lasts ${(physiqueOf(traits).staminaTicks / TICKS_PER_SECOND).toFixed(1)} s of sprinting`,
  },
  cruiseSpeed: {
    section: "Movement and Drives",
    label: "Cruise speed",
    format: formatPercent,
    formatSpread: formatPercent,
    describe: (traits) =>
      `Cruise speed: ${formatSpeed(physiqueOf(traits).sprintSpeed * traits.cruiseSpeed)} when it is not sprinting, as a share of its sprint speed`,
  },
  hungerThreshold: {
    section: "Movement and Drives",
    label: "Hunger threshold",
    format: formatPercent,
    formatSpread: formatPercent,
    describe: () =>
      "How hungry it must be before it goes looking for Food, Carcasses or prey; at 0 it never stops looking",
  },
  alarmResponse: {
    section: "Movement and Drives",
    label: "Alarm response",
    format: (value) => value.toFixed(2),
    describe: () =>
      "How much Alarm strengthens its flight from Boids and makes it sprint; 0 ignores Alarm",
  },
  confidenceResponse: {
    section: "Movement and Drives",
    label: "Confidence response",
    format: (value) => value.toFixed(2),
    describe: () =>
      "How much its own Species around it emboldens it towards Boids its size or larger; 0 ignores it",
  },
  herding: { section: "Flocking", label: "Herding", format: (value) => value.toFixed(2) },
  // The Attitudes towards other Boids, labelled by what a chase is drawn towards.
  smallerAttitude: {
    section: "Attitudes",
    label: "Smaller Boids",
    format: formatAttitude,
    formatForHerbivore: formatHerbivoreAttitudeToBoids,
    formatSpread: formatAttitudeSpread,
  },
  similarAttitude: {
    section: "Attitudes",
    label: "Boids its size",
    format: formatAttitude,
    formatForHerbivore: formatHerbivoreAttitudeToBoids,
    formatSpread: formatAttitudeSpread,
  },
  largerAttitude: {
    section: "Attitudes",
    label: "Larger Boids",
    format: formatAttitude,
    formatForHerbivore: formatHerbivoreAttitudeToBoids,
    formatSpread: formatAttitudeSpread,
  },
  dietAttitude: {
    section: "Attitudes",
    label: "Carnivores",
    format: formatAttitude,
    formatForHerbivore: formatHerbivoreAttitudeToBoids,
    formatSpread: formatAttitudeSpread,
  },
  smallFoodAttitude: {
    section: "Attitudes",
    label: "Small Food",
    format: formatAttitude,
    formatSpread: formatAttitudeSpread,
  },
  richFoodAttitude: {
    section: "Attitudes",
    label: "Rich Food",
    format: formatAttitude,
    formatSpread: formatAttitudeSpread,
  },
  carcassAttitude: {
    section: "Attitudes",
    label: "Carcasses",
    format: formatAttitude,
    formatSpread: formatAttitudeSpread,
  },
  playerAttitude: {
    section: "Attitudes",
    label: "Player",
    format: formatAttitude,
    formatSpread: formatAttitudeSpread,
  },
  thicketAttitude: {
    section: "Attitudes",
    label: "Thicket",
    format: formatAttitude,
    formatSpread: formatAttitudeSpread,
  },
};

const cellStyle: CSSProperties = { padding: "1px 0", textAlign: "right" };
const mutedStyle: CSSProperties = { opacity: 0.6 };
const sectionStyle: CSSProperties = { textAlign: "left", fontWeight: "normal", paddingTop: 6 };

/**
 * What Trait `name` gives a Boid of `traits`, for a tooltip: its physical quantity, or its value.
 */
export function traitTooltip(name: TraitName, traits: Traits): string {
  const { label, format, describe } = TRAIT_DISPLAY[name];
  return describe?.(traits) ?? `${label}: ${format(traits[name])}`;
}

const detailsStyle: CSSProperties = { display: "flex", flexDirection: "column", gap: PANEL_GAP };

interface SpeciesDetailsProps {
  readonly species: SpeciesSnapshot;
  /** The Species it split from by Speciation, if it did. */
  readonly parentSpecies: SpeciesSnapshot | undefined;
}

/** A tick count as the time it takes at normal speed: "45 s", "12 min 5 s". */
function formatTicks(ticks: number): string {
  const seconds = Math.floor(ticks / TICKS_PER_SECOND);
  const minutes = Math.floor(seconds / 60);
  return minutes > 0 ? `${minutes} min ${seconds % 60} s` : `${seconds} s`;
}

/**
 * What the Species Card shows under Advanced: where the Species split from, its Diet, its average
 * Traits with their Spread beside its Seed, its average Mass, Power, Health, Energy Capacity and
 * Gut fill, and how far its deepest line has evolved.
 */
export function SpeciesDetails({ species, parentSpecies }: SpeciesDetailsProps) {
  const { averageTraits: average, traitSpread: spread, averages } = species;
  const { diet } = species.seed;
  // An Attitude its Diet can't use is always 0, so its row would say nothing.
  const shownTraits = TRAIT_NAMES.filter((name) => !ATTITUDES_HELD_AT_ZERO[diet].includes(name));
  return (
    <div style={detailsStyle}>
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
      <div title="What its Boids live on, which never changes. Herbivores eat Food and chase no Boid; carnivores eat Carcasses and the Boids they kill or swallow.">
        Diet: {diet}
      </div>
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
          {shownTraits.map((name, index) => {
            const display = TRAIT_DISPLAY[name];
            const { section, label, formatSpread = display.format, describe } = display;
            const format = (diet === "herbivore" && display.formatForHerbivore) || display.format;
            const previous = shownTraits[index - 1];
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
                <tr title={describe?.(average ?? species.seed)}>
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
        <span>{averages ? averages.mass.toFixed(2) : "–"}</span>
      </div>
      <div
        style={{ display: "flex", justifyContent: "space-between" }}
        title="How strong the Species' Boids are on average: the sum of their Ratings' prices, each point dearer the higher the Rating already is. A plain Boid, every Rating at 10, has a Power of 100. Power costs Energy as a share of living, and Mutation pulls it back towards 100."
      >
        <span>Average Power</span>
        <span>{averages ? averages.power.toFixed(0) : "–"}</span>
      </div>
      <div
        style={{ display: "flex", justifyContent: "space-between" }}
        title="What Bites have left of the Species' Boids' Health on average, and how whole that leaves them. Health when whole grows with Mass; a wounded Boid heals over time, paying for it from its Energy, and dies at 0."
      >
        <span>Average Health</span>
        <span>
          {averages
            ? `${averages.health.toFixed(0)} (${(averages.healthFraction * 100).toFixed(0)}%)`
            : "–"}
        </span>
      </div>
      <div
        style={{ display: "flex", justifyContent: "space-between" }}
        title="The most Energy the Species' Boids can hold on average, growing with their Mass. Digestion pauses at it, keeping what they have eaten in their Gut, but a Boid reproduces as soon as it has enough Energy, so it rarely gets there."
      >
        <span>Average Energy Capacity</span>
        <span>{averages ? averages.energyCapacity.toFixed(0) : "–"}</span>
      </div>
      <div
        style={{ display: "flex", justifyContent: "space-between" }}
        title="How full the Species' Boids' Guts are on average. What a Boid eats waits in its Gut until Digestion turns it into Energy, and a Boid with a full Gut can't eat."
      >
        <span>Average Gut fill</span>
        <span>{averages ? `${(averages.gutFill * 100).toFixed(0)}%` : "–"}</span>
      </div>
      <div
        style={{ display: "flex", justifyContent: "space-between" }}
        title="The most Reproductions separating any living Boid of this Species from one that was Spawned."
      >
        <span>Deepest Lineage Depth</span>
        <span>{species.population > 0 ? species.deepestLineageDepth : "–"}</span>
      </div>
    </div>
  );
}
