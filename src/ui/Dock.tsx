import type { CSSProperties, ReactNode } from "react";
import { DEFAULT_LAYOUT, type DockSide, type DropTarget } from "./layout";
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
  readonly ref: (element: HTMLElement | null) => void;
  /** The Dock's Panels, top to bottom. */
  readonly children: ReactNode;
}

/** A column of Panels over the World, from the top of the space below the Toolbar. */
export function Dock({ side, ref, children }: DockProps) {
  return (
    <div ref={ref} role="region" aria-label={DOCK_LABELS[side]} style={dockStyle(side)}>
      {children}
    </div>
  );
}

const DROP_LINE_THICKNESS_PX = 3;

/**
 * The line across a Dock that marks where the Panel being dragged would land if dropped now. It is
 * drawn over every Panel, and the pointer passes through it.
 */
export function DropLine({ line }: { readonly line: DropTarget["line"] }) {
  return (
    <div
      aria-hidden
      style={{
        position: "absolute",
        left: line.xPx,
        top: line.yPx - DROP_LINE_THICKNESS_PX / 2,
        width: line.widthPx,
        height: DROP_LINE_THICKNESS_PX,
        borderRadius: DROP_LINE_THICKNESS_PX,
        background: "#7fd4ff",
        // In front of every Panel: past the highest stackingIndex, which counts from 0.
        zIndex: DEFAULT_LAYOUT.stackingOrder.length,
        pointerEvents: "none",
      }}
    />
  );
}
