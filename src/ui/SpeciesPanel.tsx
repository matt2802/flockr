import { useState, type CSSProperties, type FormEvent } from "react";
import type { SpeciesDefinition, SpeciesSnapshot } from "../core";
import { buttonStyle, panelStyle } from "./styles";
import { TOOL_NAMES, TOOLS, type Tool } from "./tools";

const NEW_SPECIES_COLOUR = "#ffd166";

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

function speciesRowStyle(selected: boolean): CSSProperties {
  return {
    ...buttonStyle(false),
    display: "flex",
    gap: 8,
    alignItems: "center",
    textAlign: "left",
    borderColor: selected ? "#7fd4ff" : "transparent",
  };
}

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
      <div
        role="listbox"
        aria-label="Species"
        style={{ display: "flex", flexDirection: "column", gap: 2 }}
      >
        {species.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="option"
            aria-selected={entry.id === selectedSpeciesId}
            style={speciesRowStyle(entry.id === selectedSpeciesId)}
            onClick={() => {
              onSelectSpecies(entry.id);
            }}
          >
            <span style={swatchStyle(entry.colour)} />
            <span style={{ flex: 1 }}>{entry.name}</span>
            <span style={{ opacity: 0.7 }}>{entry.extinct ? "Extinct" : entry.population}</span>
          </button>
        ))}
      </div>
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
