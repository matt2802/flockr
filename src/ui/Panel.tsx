import { useId, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import type { PagePoint } from "./layout";
import { buttonStyle, PANEL_GAP, panelStyle } from "./styles";

/** What a Panel is told about its place in the Layout, and how it asks to change it. */
export interface PanelLayout {
  readonly collapsed: boolean;
  readonly onCollapsedToggle: () => void;
  /** Undefined while the Panel is Docked. */
  readonly floatingPosition: PagePoint | undefined;
  /** Its place in the Stacking order: the higher, the further in front. */
  readonly stackingIndex: number;
  /** Floats a Docked Panel where it sits, or returns a Floating one to its Dock. */
  readonly onFloatToggle: () => void;
  readonly onPress: () => void;
  readonly onTitleBarPointerDown: (event: PointerEvent<HTMLElement>) => void;
  /** Receives the Panel's outermost element, by which the Layout measures and moves it. */
  readonly elementRef: (element: HTMLElement | null) => void;
  /** Receives the float/dock button, which keeps the keyboard focus as the Panel moves. */
  readonly floatButtonRef: (element: HTMLElement | null) => void;
}

interface PanelProps {
  readonly layout: PanelLayout;
  /** The Panel's name, for assistive technology. */
  readonly label: string;
  /** What the title bar shows beside the collapse button: the Panel's heading. */
  readonly title: ReactNode;
  /** The content width, kept while collapsed so the Panel doesn't jump about. */
  readonly widthPx?: number;
  /** The space between the title bar and each part of the Panel's content. */
  readonly gapPx?: number;
  /** Puts a × at the end of the title bar that calls this, for a Panel that can be dismissed. */
  readonly onClose?: () => void;
  readonly children: ReactNode;
}

const titleBarStyle: CSSProperties = { display: "flex", gap: 8, alignItems: "center" };

// The title bar is the Panel's handle: dragging it mustn't select text or scroll the page instead.
// It never shrinks, so a Floating Panel taller than the page keeps it in view as its content scrolls.
const draggableTitleBarStyle: CSSProperties = {
  ...titleBarStyle,
  flexShrink: 0,
  cursor: "grab",
  userSelect: "none",
  touchAction: "none",
};

const titleBarButtonStyle: CSSProperties = {
  ...buttonStyle(false),
  padding: "0 4px",
  border: "none",
  lineHeight: 1,
};

/**
 * A Panel: a box over the World with a slim title bar, made from its heading, that collapses it to
 * just that bar and expands it again, and by which it is dragged. A Floating Panel is held at its
 * place on the page by a box as tall as the page at most, which it shrinks to fit.
 *
 * React makes a Panel afresh whenever it moves to another Dock or between a Dock and Floating, so
 * anything its content must remember belongs to whatever holds the Panel, not to the Panel.
 */
export function Panel({
  layout,
  label,
  title,
  widthPx,
  gapPx = PANEL_GAP,
  onClose,
  children,
}: PanelProps) {
  const contentId = useId();
  const { collapsed, floatingPosition } = layout;
  const floating = floatingPosition !== undefined;
  const style: CSSProperties = {
    ...panelStyle,
    flexDirection: "column",
    alignItems: "stretch",
    gap: gapPx,
    pointerEvents: "auto",
    ...(widthPx === undefined ? {} : { width: widthPx }),
    ...(floating
      ? // Shrinks to the height of the page, set by its holder, and its content scrolls.
        { flexShrink: 1, minHeight: 0 }
      : // A Dock lines its Panels up at full height and scrolls instead, so none may squash.
        { flexShrink: 0, position: "relative", zIndex: layout.stackingIndex }),
  };
  const contentStyle: CSSProperties = {
    display: "flex",
    flexDirection: "column",
    alignItems: "stretch",
    gap: gapPx,
    ...(floating ? { minHeight: 0, overflowY: "auto", overscrollBehavior: "contain" } : {}),
  };
  const section = (
    <section
      ref={floating ? undefined : layout.elementRef}
      style={style}
      aria-label={label}
      onPointerDownCapture={layout.onPress}
    >
      <div style={draggableTitleBarStyle} onPointerDown={layout.onTitleBarPointerDown}>
        <button
          type="button"
          aria-expanded={!collapsed}
          // The content isn't there to point at while collapsed.
          aria-controls={collapsed ? undefined : contentId}
          aria-label={label}
          title={collapsed ? "Expand" : "Collapse"}
          style={titleBarButtonStyle}
          onClick={layout.onCollapsedToggle}
        >
          {collapsed ? "▸" : "▾"}
        </button>
        <div style={{ ...titleBarStyle, flex: 1, minWidth: 0 }}>{title}</div>
        <button
          ref={layout.floatButtonRef}
          type="button"
          aria-label={floating ? `Dock ${label}` : `Float ${label}`}
          title={floating ? "Return to its Dock" : "Float over the World"}
          style={titleBarButtonStyle}
          onClick={layout.onFloatToggle}
        >
          {floating ? "↙" : "↗"}
        </button>
        {onClose && (
          <button
            type="button"
            aria-label={`Close ${label}`}
            title="Close"
            style={titleBarButtonStyle}
            onClick={onClose}
          >
            ×
          </button>
        )}
      </div>
      {!collapsed && (
        <div id={contentId} style={contentStyle}>
          {children}
        </div>
      )}
    </section>
  );
  if (!floating) return section;
  return (
    <div
      ref={layout.elementRef}
      style={{
        position: "absolute",
        left: floatingPosition.xPx,
        top: floatingPosition.yPx,
        zIndex: layout.stackingIndex,
        maxHeight: "100%",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {section}
    </div>
  );
}
