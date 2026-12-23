import type { CSSProperties, FormEvent } from "react";
import type { Action, SpeciesSnapshot, TemplateChoice } from "../core";
import { Panel, type PanelLayout } from "./Panel";
import { SpeciesCard } from "./SpeciesCard";
import { familyRows, type FamilyRow } from "./speciesFamilies";
import { buttonStyle } from "./styles";
import { DEFAULT_TEMPLATE_CHOICE, TEMPLATE_CHOICES } from "./templateChoices";

/**
 * What the user has set in the Species Panel that the World knows nothing of. Its holder keeps it,
 * rather than the Species Panel itself, because React makes a Panel afresh whenever it moves between
 * the Docks and Floating, which would lose a half-typed name.
 */
export interface SpeciesPanelInput {
  /** The name, colour and Template picked so far for a new Species. */
  readonly newName: string;
  readonly newColour: string;
  readonly newTemplate: TemplateChoice;
  readonly extinctShown: boolean;
}

export const INITIAL_SPECIES_PANEL_INPUT: SpeciesPanelInput = {
  newName: "",
  newColour: "#ffd166",
  newTemplate: DEFAULT_TEMPLATE_CHOICE,
  extinctShown: false,
};

/**
 * A Species the user asks for, as the createSpecies action carries it, always with a Template: its
 * Seed is drawn from the Template and acclimatised to the World it joins (ADR 0008).
 */
export type NewSpecies = Required<
  Pick<Extract<Action, { type: "createSpecies" }>, "name" | "colour" | "template">
>;

// How far a Species nests under the Species it split from, within its Species Family.
const FAMILY_INDENT_PX = 12;
// Species deeper in a Species Family stop nesting further, so a long chain of splits leaves room for names.
const MAX_FAMILY_DEPTH = 4;
// Past this height the Extinct section scrolls, so a long run's Extinct Species can't bury the form
// for creating a new Species.
const EXTINCT_LIST_MAX_HEIGHT_PX = 180;

// As wide as the Species Card needs for its table of Traits.
const SPECIES_PANEL_WIDTH_PX = 320;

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
  readonly onSelectSpecies: (speciesId: number | undefined) => void;
  readonly onCreateSpecies: (newSpecies: NewSpecies) => void;
  readonly input: SpeciesPanelInput;
  readonly onInputChange: (input: SpeciesPanelInput) => void;
  readonly layout: PanelLayout;
}

/**
 * The Species list, with a form for creating a new Species, and below it the Species Card of the
 * selected Species, if one is.
 */
export function SpeciesPanel({
  species,
  selectedSpeciesId,
  onSelectSpecies,
  onCreateSpecies,
  input,
  onInputChange,
  layout,
}: SpeciesPanelProps) {
  const { newName, newColour, newTemplate, extinctShown } = input;
  const selected = species.find((entry) => entry.id === selectedSpeciesId);
  const selectedParent = species.find((entry) => entry.id === selected?.parentSpeciesId);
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
    onCreateSpecies({ name: trimmed, colour: newColour, template: newTemplate });
    onInputChange({ ...input, newName: "" });
  }

  return (
    <Panel
      layout={layout}
      label="Species"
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
      <form onSubmit={create} style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
        <select
          aria-label="New Species Template"
          value={newTemplate}
          onChange={(event) => {
            const picked = TEMPLATE_CHOICES.find(({ choice }) => choice === event.target.value);
            if (picked) onInputChange({ ...input, newTemplate: picked.choice });
          }}
          style={{ ...inputStyle, flexBasis: "100%" }}
        >
          {TEMPLATE_CHOICES.map(({ choice, label }) => (
            <option key={choice} value={choice}>
              {label}
            </option>
          ))}
        </select>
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
      {selected && (
        <SpeciesCard
          species={selected}
          parentSpecies={selectedParent}
          onClose={() => {
            onSelectSpecies(undefined);
          }}
        />
      )}
    </Panel>
  );
}
