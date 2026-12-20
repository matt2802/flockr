import type { CSSProperties } from "react";

export const panelStyle: CSSProperties = {
  position: "absolute",
  top: 12,
  left: 12,
  display: "flex",
  gap: 12,
  alignItems: "center",
  padding: "8px 10px",
  background: "rgba(12, 16, 26, 0.85)",
  border: "1px solid #1c2433",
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
