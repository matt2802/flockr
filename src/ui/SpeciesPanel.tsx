import type { CSSProperties, FormEvent } from "react";
import { FOOD_RICHNESS_BOUNDS, type SpeciesDefinition, type SpeciesSnapshot } from "../core";
import { familyRows, type FamilyRow } from "./speciesFamilies";
import { Panel, type PanelLayout } from "./Panel";
import { buttonStyle } from "./styles";
import { TOOL_NAMES, TOOLS, type Tool } from "./tools";

/**
 * What the user has set in the Species list that the World knows nothing of. Its holder keeps it,
 * rather than the Species list itself, because React makes a Panel afresh whenever it moves between
 * the Docks and Floating, which would lose a half-typed name.
 */
export interface SpeciesPanelInput {
  /** The name and colour typed so far for a new Species. */
  readonly newName: string;
  readonly newColour: string;
  readonly extinctShown: boolean;
}

export const INITIAL_SPECIES_PANEL_INPUT: SpeciesPanelInput = {
  newName: "",
  newColour: "#ffd166",
  extinctShown: false,
};

// How far a Species nests under the Species it split from, within its Species Family.
const FAMILY_INDENT_PX = 12;
// Species deeper in a Species Family stop nesting further, so a long chain of splits leaves room for names.
const MAX_FAMILY_DEPTH = 4;
// Past this height the Extinct section scrolls, so a long run's Extinct Species can't bury the tools.
const EXTINCT_LIST_MAX_HEIGHT_PX = 180;

// The Food Richness slider steps evenly in proportion, not in Energy, so the poor end, where the
// default sits, gets as much of its travel as the rich end.
const RICHNESS_SLIDER_STEPS = 100;
const RICHNESS_RATIO = FOOD_RICHNESS_BOUNDS.max / FOOD_RICHNESS_BOUNDS.min;

/** The Food Richness at `step` of the slider, to two significant figures so it reads cleanly. */
function richnessAtStep(step: number): number {
  const richness = FOOD_RICHNESS_BOUNDS.min * RICHNESS_RATIO ** (step / RICHNESS_SLIDER_STEPS);
  return Number(richness.toPrecision(2));
}

/** The slider step nearest `richness`. */
function stepOfRichness(richness: number): number {
  const proportion = Math.log(richness / FOOD_RICHNESS_BOUNDS.min) / Math.log(RICHNESS_RATIO);
  return Math.round(proportion * RICHNESS_SLIDER_STEPS);
}

const SPECIES_PANEL_WIDTH_PX = 220;

const inputStyle: CSSProperties = {
  minWidth: 0,
  flex: 1,
  padding: "4px 6px",
  background: "#0b1019",
  color: "inherit",
  border: "1px solid #2d3a50",
  borderRadius: 4,
  font: "inherit",
};

function swatchStyle(colour: string): CSSProperties {
  return {
    width: 12,
    height: 12,
    borderRadius: "50%",
    background: colour,
    flexShrink: 0,
  };
}

function speciesRowStyle(selected: boolean, depth: number): CSSProperties {
  return {
    ...buttonStyle(false),
    display: "flex",
    gap: 8,
    alignItems: "center",
    textAlign: "left",
    marginLeft: Math.min(depth, MAX_FAMILY_DEPTH) * FAMILY_INDENT_PX,
    borderColor: selected ? "#7fd4ff" : "transparent",
  };
}

const listStyle: CSSProperties = { display: "flex", flexDirection: "column", gap: 2 };

interface SpeciesPanelProps {
  readonly species: readonly SpeciesSnapshot[];
  readonly selectedSpeciesId: number | undefined;
  readonly onSelectSpecies: (speciesId: number) => void;
  readonly onCreateSpecies: (definition: SpeciesDefinition) => void;
  readonly tool: Tool;
  readonly onToolChange: (tool: Tool) => void;
  /** The Food Richness the Food brush paints with. */
  readonly foodRichness: number;
  readonly onFoodRichnessChange: (foodRichness: number) => void;
  readonly input: SpeciesPanelInput;
  readonly onInputChange: (input: SpeciesPanelInput) => void;
  readonly layout: PanelLayout;
}

export function SpeciesPanel({
  species,
  selectedSpeciesId,
  onSelectSpecies,
  onCreateSpecies,
  tool,
  onToolChange,
  foodRichness,
  onFoodRichnessChange,
  input,
  onInputChange,
  layout,
}: SpeciesPanelProps) {
  const { newName, newColour, extinctShown } = input;
  // Extinct Species collapse into a section of their own, so the list stays short as Species come
  // and go. Each section nests Species under the ones they split from.
  const living = species.filter((entry) => !entry.extinct);
  const extinct = species.filter((entry) => entry.extinct);

  function speciesRow({ species: entry, depth }: FamilyRow) {
    const parent = species.find((other) => other.id === entry.parentSpeciesId);
    // Nesting shows a parent in the same section; one in the other section is named instead.
    const parentElsewhere = parent !== undefined && parent.extinct !== entry.extinct;
    return (
      <button
        key={entry.id}
        type="button"
        role="option"
        aria-selected={entry.id === selectedSpeciesId}
        title={parent && `Split from ${parent.name}`}
        style={speciesRowStyle(entry.id === selectedSpeciesId, depth)}
        onClick={() => {
          onSelectSpecies(entry.id);
        }}
      >
        <span style={swatchStyle(entry.colour)} />
        <span style={{ flex: 1, minWidth: 0 }}>
          {entry.name}
          {parentElsewhere && (
            <span style={{ display: "block", fontSize: 11, opacity: 0.6 }}>from {parent.name}</span>
          )}
        </span>
        <span style={{ opacity: 0.7 }}>{entry.extinct ? "Extinct" : entry.population}</span>
      </button>
    );
  }

  function create(event: FormEvent): void {
    event.preventDefault();
    const trimmed = newName.trim();
    if (trimmed === "") return;
    onCreateSpecies({ name: trimmed, colour: newColour });
    onInputChange({ ...input, newName: "" });
  }

  return (
    <Panel
      layout={layout}
      label="Species list"
      title={<strong>Species</strong>}
      widthPx={SPECIES_PANEL_WIDTH_PX}
    >
      <div role="listbox" aria-label="Species" style={listStyle}>
        {familyRows(living, species).map(speciesRow)}
      </div>
      {extinct.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={extinctShown}
            aria-controls="extinct-species"
            style={{ ...buttonStyle(false), textAlign: "left", opacity: 0.8 }}
            onClick={() => {
              onInputChange({ ...input, extinctShown: !extinctShown });
            }}
          >
            {extinctShown ? "▾" : "▸"} Extinct ({extinct.length})
          </button>
          {extinctShown && (
            <div
              id="extinct-species"
              role="listbox"
              aria-label="Extinct Species"
              style={{ ...listStyle, maxHeight: EXTINCT_LIST_MAX_HEIGHT_PX, overflowY: "auto" }}
            >
              {familyRows(extinct, species).map(speciesRow)}
            </div>
          )}
        </>
      )}
      <form onSubmit={create} style={{ display: "flex", gap: 4 }}>
        <input
          aria-label="New Species name"
          placeholder="New Species"
          value={newName}
          onChange={(event) => {
            onInputChange({ ...input, newName: event.target.value });
          }}
          style={inputStyle}
        />
        <input
          type="color"
          aria-label="New Species colour"
          value={newColour}
          onChange={(event) => {
            onInputChange({ ...input, newColour: event.target.value });
          }}
          style={{ width: 28, padding: 0, border: "none", background: "none" }}
        />
        <button type="submit" style={buttonStyle(false)}>
          Create
        </button>
      </form>
      <div
        role="group"
        aria-label="Tool"
        style={{ display: "flex", flexDirection: "column", gap: 4 }}
      >
        {TOOL_NAMES.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={tool === option}
            title={TOOLS[option].title}
            style={buttonStyle(tool === option)}
            onClick={() => {
              onToolChange(option);
            }}
          >
            {TOOLS[option].label}
          </button>
        ))}
      </div>
      {tool === "paintFood" && (
        <label
          style={{ display: "flex", flexDirection: "column", gap: 4 }}
          title="The Energy each Food of a painted Patch holds. The same area regrows the same Energy either way: rich Patches grow a few big Food that big Boids can stand at, poor ones many small Food that reward fast searchers."
        >
          <span style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Food richness</span>
            <span>{Number(foodRichness.toPrecision(2))} Energy</span>
          </span>
          <input
            type="range"
            min={0}
            max={RICHNESS_SLIDER_STEPS}
            step={1}
            value={stepOfRichness(foodRichness)}
            onChange={(event) => {
              onFoodRichnessChange(richnessAtStep(Number(event.target.value)));
            }}
          />
        </label>
      )}
    </Panel>
  );
}
