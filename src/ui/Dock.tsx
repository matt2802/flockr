import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { DOCK_PAGE_EDGE, FRONT_STACKING_INDEX, type DockSide, type DropTarget } from "./layout";
import { PANEL_MARGIN } from "./styles";

const DOCK_LABELS: { readonly [Side in DockSide]: string } = {
  left: "Left Dock",
  right: "Right Dock",
};

// The pointer reaches the World through the Dock everywhere but its Panels, which take it back, so
// the Tools work in the gaps between and beside them. Wheel and touch scrolling over a Panel still
// scroll the Dock, but its own scrollbar would ignore the pointer too, so the Dock hides it and
// shows a scrollbar of its own, the rail, kept in step with it, while its Panels overflow.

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
    display: "flex",
    pointerEvents: "none",
  };
}

const scrollerStyle: CSSProperties = {
  minWidth: 0,
  overflow: "auto",
  overscrollBehavior: "contain",
  scrollbarWidth: "none",
};

function panelsStyle(side: DockSide): CSSProperties {
  return {
    display: "flex",
    flexDirection: "column",
    // Panels keep their own widths, lined up along the page's edge.
    alignItems: `flex-${DOCK_PAGE_EDGE[side]}`,
    gap: PANEL_MARGIN,
  };
}

// Wide enough to grab where scrollbars overlay the content and take no width of their own.
const RAIL_MIN_WIDTH_PX = 8;

const railStyle: CSSProperties = {
  flexShrink: 0,
  minWidth: RAIL_MIN_WIDTH_PX,
  overflowX: "hidden",
  overflowY: "scroll",
  overscrollBehavior: "contain",
  pointerEvents: "auto",
};

interface DockProps {
  readonly side: DockSide;
  readonly ref: (element: HTMLElement | null) => void;
  /** The Dock's Panels, top to bottom. */
  readonly children: ReactNode;
}

/** A column of Panels over the World, from the top of the space below the Toolbar. */
export function Dock({ side, ref, children }: DockProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const panelsRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  // How tall the Dock's Panels are while they overflow it, which the rail scrolls over.
  const [overflowHeightPx, setOverflowHeightPx] = useState<number>();

  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const panels = panelsRef.current;
    if (!scroller || !panels) return;
    const observer = new ResizeObserver(() => {
      const { scrollHeight, clientHeight } = scroller;
      setOverflowHeightPx(scrollHeight > clientHeight ? scrollHeight : undefined);
    });
    observer.observe(scroller);
    observer.observe(panels);
    return () => {
      observer.disconnect();
    };
  }, []);

  // A rail that has just appeared starts where the Dock is scrolled to.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const rail = railRef.current;
    if (scroller && rail) rail.scrollTop = scroller.scrollTop;
  }, [overflowHeightPx]);

  return (
    <div ref={ref} role="region" aria-label={DOCK_LABELS[side]} style={dockStyle(side)}>
      <div
        ref={scrollerRef}
        style={scrollerStyle}
        onScroll={(event) => {
          if (railRef.current) railRef.current.scrollTop = event.currentTarget.scrollTop;
        }}
      >
        <div ref={panelsRef} style={panelsStyle(side)}>
          {children}
        </div>
      </div>
      {overflowHeightPx !== undefined && (
        <div
          ref={railRef}
          aria-hidden
          style={railStyle}
          onScroll={(event) => {
            if (scrollerRef.current) scrollerRef.current.scrollTop = event.currentTarget.scrollTop;
          }}
        >
          <div style={{ width: 1, height: overflowHeightPx }} />
        </div>
      )}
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
        zIndex: FRONT_STACKING_INDEX,
        pointerEvents: "none",
      }}
    />
  );
}
