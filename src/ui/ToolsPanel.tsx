import { FOOD_RICHNESS_BOUNDS } from "../core";
import { Panel, type PanelLayout } from "./Panel";
import { buttonStyle } from "./styles";
import { TOOL_NAMES, TOOLS, type Tool } from "./tools";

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

const TOOLS_PANEL_WIDTH_PX = 220;

interface ToolsPanelProps {
  /** The selected Tool, or undefined for none. */
  readonly tool: Tool | undefined;
  readonly onToolChange: (tool: Tool | undefined) => void;
  /** The Food Richness the Food brush paints with. */
  readonly foodRichness: number;
  readonly onFoodRichnessChange: (foodRichness: number) => void;
  readonly layout: PanelLayout;
}

/**
 * The Tools, of which the user picks the one that pressing and dragging on the World uses. Pressing
 * the selected Tool again puts it down, leaving none selected.
 */
export function ToolsPanel({
  tool,
  onToolChange,
  foodRichness,
  onFoodRichnessChange,
  layout,
}: ToolsPanelProps) {
  return (
    <Panel
      layout={layout}
      label="Tools"
      title={<strong>Tools</strong>}
      widthPx={TOOLS_PANEL_WIDTH_PX}
    >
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
            title={
              tool === option
                ? `${TOOLS[option].title}. Press again to put it down`
                : TOOLS[option].title
            }
            style={buttonStyle(tool === option)}
            onClick={() => {
              onToolChange(tool === option ? undefined : option);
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
