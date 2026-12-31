import type { CSSProperties, FormEvent } from "react";
import type { Action, NewcomerKind, SpeciesSnapshot } from "../core";
import type { SpeciesStory } from "../story";
import { Panel, type PanelLayout } from "./Panel";
import { SpeciesCard } from "./SpeciesCard";
import { familyRows, type FamilyRow } from "./speciesFamilies";
import { buttonStyle } from "./styles";
import { DEFAULT_NEWCOMER_KIND, NEWCOMER_KINDS } from "./newcomerKinds";

/**
 * What the user has set in the Species Panel that the World knows nothing of. Its holder keeps it,
 * rather than the Species Panel itself, because React makes a Panel afresh whenever it moves between
 * the Docks and Floating, which would lose a half-typed name.
 */
export interface SpeciesPanelInput {
  /** The name, colour and kind picked so far for a new Species. */
  readonly newName: string;
  readonly newColour: string;
  readonly newKind: NewcomerKind;
  readonly extinctShown: boolean;
  /** Whether the Species Card's Advanced part is open, whichever Species it shows. */
  readonly advancedShown: boolean;
}

export const INITIAL_SPECIES_PANEL_INPUT: SpeciesPanelInput = {
  newName: "",
  newColour: "#ffd166",
  newKind: DEFAULT_NEWCOMER_KIND,
  extinctShown: false,
  advancedShown: false,
};

/**
 * A Species the user asks for, as the createSpecies action carries it, always with a kind: its
 * Seed is drawn near the Plain Seed of that kind (ADR 0009).
 */
export type NewSpecies = Required<
  Pick<Extract<Action, { type: "createSpecies" }>, "name" | "colour" | "kind">
>;

// How far a Species nests under the Species it split from, within its Species Family.
const FAMILY_INDENT_PX = 12;
// Species deeper in a Species Family stop nesting further, so a long chain of splits leaves room for names.
const MAX_FAMILY_DEPTH = 4;
// Past this height the Extinct section scrolls, so a long run's Extinct Species can't bury the form
// for creating a new Species.
const EXTINCT_LIST_MAX_HEIGHT_PX = 180;

// As wide as the Species Card needs for its table of Traits, under Advanced.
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
  /** Each Species' story by id; a Species that has never had Boids has none. */
  readonly stories: ReadonlyMap<number, SpeciesStory>;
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
  stories,
  selectedSpeciesId,
  onSelectSpecies,
  onCreateSpecies,
  input,
  onInputChange,
  layout,
}: SpeciesPanelProps) {
  const { newName, newColour, newKind, extinctShown, advancedShown } = input;
  const selected = species.find((entry) => entry.id === selectedSpeciesId);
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
    onCreateSpecies({ name: trimmed, colour: newColour, kind: newKind });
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
          aria-label="New Species kind"
          value={newKind}
          onChange={(event) => {
            const picked = NEWCOMER_KINDS.find(({ kind }) => kind === event.target.value);
            if (picked) onInputChange({ ...input, newKind: picked.kind });
          }}
          style={{ ...inputStyle, flexBasis: "100%" }}
        >
          {NEWCOMER_KINDS.map(({ kind, label }) => (
            <option key={kind} value={kind}>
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
          allSpecies={species}
          story={stories.get(selected.id)}
          advancedShown={advancedShown}
          onAdvancedToggle={() => {
            onInputChange({ ...input, advancedShown: !advancedShown });
          }}
          onSelectSpecies={onSelectSpecies}
          onClose={() => {
            onSelectSpecies(undefined);
          }}
        />
      )}
    </Panel>
  );
}
