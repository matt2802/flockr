import { useId, type CSSProperties, type ReactNode } from "react";
import { buttonStyle, panelStyle } from "./styles";

/** What a Panel is told about its place in the Layout, and how it asks to change it. */
export interface PanelLayout {
  readonly collapsed: boolean;
  readonly onCollapsedToggle: () => void;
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
  readonly children: ReactNode;
}

const titleBarStyle: CSSProperties = { display: "flex", gap: 8, alignItems: "center" };

const collapseButtonStyle: CSSProperties = {
  ...buttonStyle(false),
  padding: "0 4px",
  border: "none",
  lineHeight: 1,
};

/**
 * A Panel: a box over the World with a slim title bar, made from its heading, that collapses it to
 * just that bar and expands it again.
 */
export function Panel({ layout, label, title, widthPx, gapPx = 12, children }: PanelProps) {
  const contentId = useId();
  const { collapsed } = layout;
  const style: CSSProperties = {
    ...panelStyle,
    flexDirection: "column",
    alignItems: "stretch",
    gap: gapPx,
    // A Dock stacks its Panels at full height and scrolls instead, so none may squash.
    flexShrink: 0,
    pointerEvents: "auto",
    ...(widthPx === undefined ? {} : { width: widthPx }),
  };
  return (
    <section style={style} aria-label={label}>
      <div style={titleBarStyle}>
        <button
          type="button"
          aria-expanded={!collapsed}
          aria-controls={contentId}
          aria-label={label}
          title={collapsed ? "Expand" : "Collapse"}
          style={collapseButtonStyle}
          onClick={layout.onCollapsedToggle}
        >
          {collapsed ? "▸" : "▾"}
        </button>
        <div style={{ ...titleBarStyle, flex: 1, minWidth: 0 }}>{title}</div>
      </div>
      {!collapsed && (
        <div
          id={contentId}
          style={{ display: "flex", flexDirection: "column", alignItems: "stretch", gap: gapPx }}
        >
          {children}
        </div>
      )}
    </section>
  );
}
