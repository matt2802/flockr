import type { CSSProperties } from "react";
import type { Genome, SpeciesSnapshot } from "../core";
import { barsOf, FOOD_SOURCES, type FoodSource, type SpeciesStory } from "../story";
import { PhysiqueBars } from "./PhysiqueBars";
import { SpeciesDetails } from "./SpeciesDetails";
import {
  FOOD_SOURCE_COLOURS,
  iconButtonStyle,
  MUTED_TEXT_COLOUR,
  PANEL_GAP,
  plainButtonStyle,
} from "./styles";

const FOOD_SOURCE_LABELS: Readonly<Record<FoodSource, string>> = {
  food: "Food",
  kills: "Kills",
  carcasses: "Carcasses",
  swallows: "Swallows",
  drinks: "Drinks",
};

const TREND_LABELS: Readonly<Record<SpeciesStory["trend"], string>> = {
  growing: "▲ growing",
  shrinking: "▼ shrinking",
  steady: "steady",
};

// How many Species Hunts and Hunted by name before counting the rest.
const MAX_NAMED_SPECIES = 3;

// Set off by a rule from the Species list above it, in the same Panel.
const cardStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: PANEL_GAP,
  paddingTop: PANEL_GAP,
  borderTop: "1px solid #1c2433",
};
const mutedStyle: CSSProperties = { color: MUTED_TEXT_COLOUR };
const smallMutedStyle: CSSProperties = { ...mutedStyle, fontSize: 11 };
const headlineStyle: CSSProperties = { fontSize: 16, fontWeight: 650, color: "#fff" };

/** `text` with a capital, for display only: a Niche's label stays as the story module gives it. */
function capitalised(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function percentOf(share: number): number {
  return Math.round(share * 100);
}

function dotStyle(colour: string): CSSProperties {
  return {
    display: "inline-block",
    width: 9,
    height: 9,
    borderRadius: "50%",
    background: colour,
    flexShrink: 0,
  };
}

/** A Boid's shape in its Species' colour, larger for a larger Species. */
function BoidShape({ colour, traits }: { readonly colour: string; readonly traits: Genome }) {
  // The largest size still fits the box, and the smallest can still be made out.
  const r = 3 + barsOf(traits).size * 0.4;
  return (
    <svg
      width="34"
      height="34"
      viewBox="-17 -17 34 34"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path
        fill={colour}
        d={`M${r * 1.5},0 L${-r},${-r * 0.85} L${-r * 0.5},0 L${-r},${r * 0.85} Z`}
      />
    </svg>
  );
}

/** The shares of the Energy a Species gained lately, as one bar with a key. */
function FoodBar({ shares }: { readonly shares: SpeciesStory["foodShares"] }) {
  // A trace, such as a grazer keeps from Biting back, would only clutter the key.
  const sources =
    shares === null ? [] : FOOD_SOURCES.filter((source) => percentOf(shares[source]) > 0);
  return (
    <div
      style={{ display: "flex", flexDirection: "column", gap: 4 }}
      title="Where the Energy it gained over the last two minutes at normal speed came from."
    >
      <div style={smallMutedStyle}>Eats</div>
      {shares === null ? (
        <div style={{ ...mutedStyle, fontSize: 12 }}>Nothing yet</div>
      ) : (
        <>
          <div style={{ display: "flex", gap: 2, height: 8, borderRadius: 4, overflow: "hidden" }}>
            {sources.map((source) => (
              <div
                key={source}
                style={{ flex: shares[source], background: FOOD_SOURCE_COLOURS[source] }}
              />
            ))}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 10px", fontSize: 12 }}>
            {sources.map((source) => (
              <span key={source}>
                <span style={dotStyle(FOOD_SOURCE_COLOURS[source])} /> {FOOD_SOURCE_LABELS[source]}{" "}
                {percentOf(shares[source])}%
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

interface SpeciesLinksProps {
  readonly label: string;
  readonly title: string;
  readonly speciesIds: readonly number[];
  readonly allSpecies: readonly SpeciesSnapshot[];
  readonly onSelectSpecies: (speciesId: number) => void;
}

/** The Species it hunts or is hunted by, each a button that selects it. */
function SpeciesLinks({
  label,
  title,
  speciesIds,
  allSpecies,
  onSelectSpecies,
}: SpeciesLinksProps) {
  const named = speciesIds
    .slice(0, MAX_NAMED_SPECIES)
    .flatMap((id) => allSpecies.find((entry) => entry.id === id) ?? []);
  const rest = speciesIds.length - named.length;
  return (
    <div style={{ display: "flex", gap: 6, fontSize: 12 }} title={title}>
      <span style={{ ...mutedStyle, width: 68, flexShrink: 0 }}>{label}</span>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 10px", minWidth: 0 }}>
        {speciesIds.length === 0 && <span style={mutedStyle}>Nothing</span>}
        {named.map(({ id, name, colour }) => (
          <button
            key={id}
            type="button"
            title={`Select ${name}`}
            style={plainButtonStyle}
            onClick={() => {
              onSelectSpecies(id);
            }}
          >
            <span style={dotStyle(colour)} /> {name}
          </button>
        ))}
        {rest > 0 && <span style={mutedStyle}>+{rest} more</span>}
      </div>
    </div>
  );
}

interface SpeciesCardProps {
  readonly species: SpeciesSnapshot;
  /** Every Species, to name and colour what it hunts and what hunts it. */
  readonly allSpecies: readonly SpeciesSnapshot[];
  /** Undefined until the Species has had Boids. */
  readonly story: SpeciesStory | undefined;
  readonly advancedShown: boolean;
  readonly onAdvancedToggle: () => void;
  readonly onSelectSpecies: (speciesId: number) => void;
  /** Clears the selected Species, which hides the card. */
  readonly onClose: () => void;
}

/**
 * One Species at a glance, shown in the Species Panel: its Niche, population and trend, what it is
 * good and bad at, what it eats, what it hunts and what hunts it. Everything else is under Advanced.
 */
export function SpeciesCard({
  species,
  allSpecies,
  story,
  advancedShown,
  onAdvancedToggle,
  onSelectSpecies,
  onClose,
}: SpeciesCardProps) {
  // From the story, so that the words change no more often than its readings. A Species with no story,
  // such as one never Spawned, shows its average now, or its Seed when it has no Boids.
  const traits = story?.traits ?? species.averageTraits ?? species.seed;
  return (
    <section aria-label={`${species.name} Species Card`} style={cardStyle}>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <BoidShape colour={species.colour} traits={traits} />
        <div style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
          <div style={headlineStyle}>{species.name}</div>
          {story && <div>{capitalised(story.label)}</div>}
        </div>
        {species.extinct ? (
          <span style={mutedStyle}>Extinct</span>
        ) : (
          <div style={{ textAlign: "right", whiteSpace: "nowrap" }}>
            <div style={headlineStyle} title="How many living Boids it has.">
              {species.population}
            </div>
            {story && (
              <div
                style={smallMutedStyle}
                title="How its population has moved over the last thirty seconds at normal speed."
              >
                {TREND_LABELS[story.trend]}
              </div>
            )}
          </div>
        )}
        <button
          type="button"
          aria-label={`Close the ${species.name} Species Card`}
          title="Close, clearing the selected Species"
          style={iconButtonStyle}
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <PhysiqueBars traits={traits} />
      <FoodBar shares={story?.foodShares ?? null} />
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <SpeciesLinks
          label="Hunts"
          title="The Species whose live Boids it gains Energy from, the most first."
          speciesIds={story?.hunts ?? []}
          allSpecies={allSpecies}
          onSelectSpecies={onSelectSpecies}
        />
        <SpeciesLinks
          label="Hunted by"
          title="The Species that gain Energy from its live Boids, the most first."
          speciesIds={story?.huntedBy ?? []}
          allSpecies={allSpecies}
          onSelectSpecies={onSelectSpecies}
        />
      </div>
      <button
        type="button"
        aria-expanded={advancedShown}
        style={{
          ...plainButtonStyle,
          ...mutedStyle,
          fontSize: 12,
          paddingTop: 8,
          borderTop: "1px solid #1c2433",
        }}
        onClick={onAdvancedToggle}
      >
        {advancedShown ? "▾" : "▸"} Advanced
      </button>
      {advancedShown && (
        <SpeciesDetails
          species={species}
          parentSpecies={allSpecies.find((entry) => entry.id === species.parentSpeciesId)}
        />
      )}
    </section>
  );
}
