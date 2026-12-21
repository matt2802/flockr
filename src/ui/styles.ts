import type { CSSProperties } from "react";

/** The gap, in pixels, between a panel and the edge of the page or the next panel. */
export const PANEL_MARGIN = 12;
const PANEL_PADDING_X = 10;
const PANEL_BORDER_WIDTH = 1;

/** The width a panel takes on the page, given the width of its content. */
export function panelOuterWidth(contentWidth: number): number {
  return contentWidth + 2 * PANEL_PADDING_X + 2 * PANEL_BORDER_WIDTH;
}

export const panelStyle: CSSProperties = {
  position: "absolute",
  top: PANEL_MARGIN,
  left: PANEL_MARGIN,
  display: "flex",
  gap: 12,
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
