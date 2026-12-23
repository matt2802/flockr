import type { CSSProperties, ReactNode } from "react";
import type { DockSide } from "./layout";
import { PANEL_MARGIN } from "./styles";

const DOCK_LABELS: { readonly [Side in DockSide]: string } = {
  left: "Left Dock",
  right: "Right Dock",
};

function dockStyle(side: DockSide): CSSProperties {
  return {
    position: "absolute",
    top: 0,
    [side]: 0,
    // As tall as its Panels, so the World below them stays in reach of the Tools, but never
    // taller than the space below the Toolbar: past that the Dock scrolls as a whole.
    maxHeight: "100%",
    // Each Dock keeps to its own half, so the two can never overlap.
    maxWidth: `calc(50% - ${PANEL_MARGIN / 2}px)`,
    overflow: "auto",
    overscrollBehavior: "contain",
    display: "flex",
    flexDirection: "column",
    // Panels keep their own widths, lined up along the page's edge.
    alignItems: side === "left" ? "flex-start" : "flex-end",
    gap: PANEL_MARGIN,
    pointerEvents: "auto",
  };
}

interface DockProps {
  readonly side: DockSide;
  /** The Dock's Panels, top to bottom. */
  readonly children: ReactNode;
}

/** A stack of Panels floating over the World, from the top of the space below the Toolbar. */
export function Dock({ side, children }: DockProps) {
  return (
    <div role="region" aria-label={DOCK_LABELS[side]} style={dockStyle(side)}>
      {children}
    </div>
  );
}
