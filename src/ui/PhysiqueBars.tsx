import { Fragment, type CSSProperties } from "react";
import type { Genome, TraitName } from "../core";
import {
  BAR_NAMES,
  barsOf,
  standoutKindOf,
  standoutsOf,
  type BarName,
  type StandoutKind,
} from "../story";
import { traitTooltip } from "./SpeciesDetails";
import { MUTED_TEXT_COLOUR } from "./styles";

/** What each bar is called, and the Trait it shows. */
const BAR_DISPLAY: Readonly<Record<BarName, { label: string; trait: TraitName }>> = {
  speed: { label: "Speed", trait: "sprintRating" },
  bite: { label: "Bite", trait: "biteRating" },
  sight: { label: "Sight", trait: "sightRating" },
  stamina: { label: "Stamina", trait: "staminaRating" },
  toughness: { label: "Toughness", trait: "toughnessRating" },
  size: { label: "Size", trait: "size" },
};

const STANDOUT_COLOURS: Readonly<Record<StandoutKind, string>> = {
  strength: "#6ee7a0",
  weakness: "#f0a35e",
};
const ORDINARY_BAR_COLOUR = "#5b6b80";

// Bars run from 0 to 20, so a point is this share of a bar's width, and a plain Boid's 10 is midway.
const PERCENT_PER_POINT = 5;
const PLAIN_BAR = 10;

const lineStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "74px 1fr 24px",
  gap: 8,
  alignItems: "center",
};
const trackStyle: CSSProperties = {
  position: "relative",
  height: 8,
  background: "#1c2433",
  borderRadius: 4,
};
const plainMarkStyle: CSSProperties = {
  position: "absolute",
  left: "50%",
  top: -2,
  width: 1,
  height: 12,
  background: MUTED_TEXT_COLOUR,
};

/** Colour alone never tells a strength from a weakness: a strength is also bold. */
function textStyle(kind: StandoutKind | null): CSSProperties {
  return {
    color: kind ? STANDOUT_COLOURS[kind] : MUTED_TEXT_COLOUR,
    fontWeight: kind === "strength" ? 700 : 400,
  };
}

function fillStyle(value: number, kind: StandoutKind | null): CSSProperties {
  return {
    position: "absolute",
    height: "100%",
    left: `${Math.min(value, PLAIN_BAR) * PERCENT_PER_POINT}%`,
    width: `${Math.abs(value - PLAIN_BAR) * PERCENT_PER_POINT}%`,
    background: kind ? STANDOUT_COLOURS[kind] : ORDINARY_BAR_COLOUR,
    borderRadius: 4,
  };
}

/**
 * How `traits` are built at a glance: a word for each standout, or "Unspecialised", then the six
 * bars, each growing right or left from a plain Boid's 10.
 */
export function PhysiqueBars({ traits }: { readonly traits: Genome }) {
  const bars = barsOf(traits);
  const standouts = standoutsOf(bars);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <div style={{ fontSize: 14, marginBottom: 4 }}>
        {standouts.length === 0 && <span style={textStyle(null)}>Unspecialised</span>}
        {standouts.map(({ bar, kind, word }, index) => (
          <Fragment key={bar}>
            {index > 0 && <span style={textStyle(null)}> · </span>}
            <span style={textStyle(kind)}>{word}</span>
          </Fragment>
        ))}
      </div>
      {BAR_NAMES.map((bar) => {
        const { label, trait } = BAR_DISPLAY[bar];
        const kind = standoutKindOf(bars[bar]);
        return (
          <div key={bar} style={lineStyle} title={traitTooltip(trait, traits)}>
            <span style={textStyle(kind)}>{label}</span>
            <div style={trackStyle}>
              <div style={fillStyle(bars[bar], kind)} />
              <div style={plainMarkStyle} />
            </div>
            <span
              style={{
                ...textStyle(kind),
                fontWeight: 700,
                textAlign: "right",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {Math.round(bars[bar])}
            </span>
          </div>
        );
      })}
    </div>
  );
}
