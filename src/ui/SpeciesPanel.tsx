import { useState, type CSSProperties, type FormEvent } from "react";
import type { SpeciesDefinition, SpeciesSnapshot } from "../core";
import { familyRows, type FamilyRow } from "./speciesFamilies";
import { buttonStyle, panelStyle } from "./styles";
import { TOOL_NAMES, TOOLS, type Tool } from "./tools";

const NEW_SPECIES_COLOUR = "#ffd166";
// How far each generation of Speciation nests under the Species it split from.
const FAMILY_INDENT_PX = 12;
// Deeper families stop nesting further, so a long chain of splits leaves room for names.
const MAX_FAMILY_DEPTH = 4;
// Past this height the Extinct section scrolls, so a long run's Extinct Species can't bury the tools.
const EXTINCT_LIST_MAX_HEIGHT_PX = 180;

const speciesPanelStyle: CSSProperties = {
  ...panelStyle,
  top: 60,
  flexDirection: "column",
  alignItems: "stretch",
  width: 220,
};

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
}

export function SpeciesPanel({
  species,
  selectedSpeciesId,
  onSelectSpecies,
  onCreateSpecies,
  tool,
  onToolChange,
}: SpeciesPanelProps) {
  const [name, setName] = useState("");
  const [colour, setColour] = useState(NEW_SPECIES_COLOUR);

  // Extinct Species collapse into a section of their own, so the list stays short as Species come
  // and go. Each section nests Species under the ones they split from.
  const [showExtinct, setShowExtinct] = useState(false);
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
    const trimmed = name.trim();
    if (trimmed === "") return;
    onCreateSpecies({ name: trimmed, colour });
    setName("");
  }

  return (
    <div style={speciesPanelStyle}>
      <strong>Species</strong>
      <div role="listbox" aria-label="Species" style={listStyle}>
        {familyRows(living, species).map(speciesRow)}
      </div>
      {extinct.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={showExtinct}
            aria-controls="extinct-species"
            style={{ ...buttonStyle(false), textAlign: "left", opacity: 0.8 }}
            onClick={() => {
              setShowExtinct(!showExtinct);
            }}
          >
            {showExtinct ? "▾" : "▸"} Extinct ({extinct.length})
          </button>
          {showExtinct && (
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
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
          style={inputStyle}
        />
        <input
          type="color"
          aria-label="New Species colour"
          value={colour}
          onChange={(event) => {
            setColour(event.target.value);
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
    </div>
  );
}
