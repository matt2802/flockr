import type { CSSProperties } from "react";
import type { FoodSource } from "../story";

/** The gap, in pixels, between a Panel and the edge of the page or the next Panel. */
export const PANEL_MARGIN = 12;
/** The gap, in pixels, between the parts inside a Panel or the Toolbar. */
export const PANEL_GAP = 12;
const PANEL_PADDING_X = 10;
const PANEL_BORDER_WIDTH = 1;

/** The box every Panel and the Toolbar are drawn in. Where each sits is up to whatever holds it. */
export const panelStyle: CSSProperties = {
  display: "flex",
  gap: PANEL_GAP,
  alignItems: "center",
  padding: `8px ${PANEL_PADDING_X}px`,
  background: "rgba(12, 16, 26, 0.85)",
  border: `${PANEL_BORDER_WIDTH}px solid #1c2433`,
  borderRadius: 6,
  color: "#c8d6e5",
  font: "13px system-ui, sans-serif",
};

export function buttonStyle(active: boolean): CSSProperties {
  return {
    padding: "4px 10px",
    background: active ? "#7fd4ff" : "transparent",
    color: active ? "#05070d" : "#c8d6e5",
    border: "1px solid #2d3a50",
    borderRadius: 4,
    cursor: "pointer",
    font: "inherit",
  };
}

/** A borderless button showing just a symbol, as in a Panel's title bar. */
export const iconButtonStyle: CSSProperties = {
  ...buttonStyle(false),
  padding: "0 4px",
  border: "none",
  lineHeight: 1,
};

/** A button that reads as the text around it, such as a Species' name. */
export const plainButtonStyle: CSSProperties = {
  padding: 0,
  background: "none",
  border: "none",
  color: "inherit",
  font: "inherit",
  textAlign: "left",
  cursor: "pointer",
};

/** Text that labels or qualifies what stands beside it. */
export const MUTED_TEXT_COLOUR = "#8fa0b5";

/** The one colour each food source has wherever it is shown. */
export const FOOD_SOURCE_COLOURS: Readonly<Record<FoodSource, string>> = {
  food: "#8fce6b",
  kills: "#e8697d",
  carcasses: "#c49a6c",
  swallows: "#5fb3e6",
  drinks: "#a78bfa",
};
