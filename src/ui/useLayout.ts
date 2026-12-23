import { useEffect, useReducer, useRef, useState, type PointerEvent, type RefObject } from "react";
import {
  DEFAULT_LAYOUT,
  DOCK_SIDES,
  dropTarget,
  floatingPosition,
  isCollapsed,
  layoutReducer,
  parseLayout,
  serialiseLayout,
  stackingIndex,
  type DockSide,
  type DropTarget,
  type Layout,
  type PagePoint,
  type PageRect,
  type PageSize,
  type PanelId,
} from "./layout";
import type { PanelLayout } from "./Panel";

// How far the pointer must move, holding a title bar, before the press counts as a drag rather
// than a click on the Panel.
const DRAG_THRESHOLD_PX = 4;

// Where the browser keeps the Layout between visits.
const LAYOUT_STORAGE_KEY = "flockr.layout";

// A press here belongs to the control, not to the title bar it sits in.
const CONTROL_SELECTOR = "button, input, select, textarea, a";

/**
 * The Layout, kept in step with the page: Floating Panels are pulled back on whenever the page or
 * a Panel changes size, and dragged by their title bars, to be Docked where they are dropped on a
 * Dock. The arranging itself is `layoutReducer`'s; this only measures the DOM and feeds it.
 */
export function useLayout(pageRef: RefObject<HTMLElement | null>): {
  readonly layout: Layout;
  readonly panelLayout: (panel: PanelId) => PanelLayout;
  /** Receives each Dock's element, by which a dragged Panel finds where it would land. */
  readonly dockRef: (side: DockSide) => (element: HTMLElement | null) => void;
  /** Where the Panel being dragged would land if dropped now, while it is over a Dock. */
  readonly dropLine: DropTarget["line"] | undefined;
  /** Puts back the default Layout. */
  readonly resetLayout: () => void;
} {
  // Opens with the Layout saved last visit. One saved on a larger page is pulled on by the first
  // fitToPage, which the ResizeObserver runs as soon as it starts observing.
  const [layout, changeLayout] = useReducer(layoutReducer, undefined, loadLayout);
  const [dropLine, setDropLine] = useState<DropTarget["line"]>();
  // The Layout as last rendered, for a drag, whose listeners outlive the render that started it.
  const layoutRef = useRef(layout);
  useEffect(() => {
    layoutRef.current = layout;
  });
  useEffect(() => {
    saveLayout(layout);
  }, [layout]);
  const docksRef = useRef(new Map<DockSide, HTMLElement>());
  const dockRefCallbacksRef = useRef(new Map<DockSide, (element: HTMLElement | null) => void>());
  // Each Panel's outermost element, while it is showing.
  const elementsRef = useRef(new Map<PanelId, HTMLElement>());
  const observerRef = useRef<ResizeObserver>(undefined);
  // One ref callback per Panel for good, so React doesn't detach and reattach it every render.
  const refCallbacksRef = useRef(new Map<PanelId, (element: HTMLElement | null) => void>());

  useEffect(() => {
    const page = pageRef.current;
    if (!page) return;
    const observer = new ResizeObserver(() => {
      const sizesPx: { [Panel in PanelId]?: PageSize } = {};
      for (const [panel, element] of elementsRef.current) {
        sizesPx[panel] = { widthPx: element.offsetWidth, heightPx: element.offsetHeight };
      }
      changeLayout({ type: "fitToPage", pagePx: pageSize(page), sizesPx });
    });
    observer.observe(page);
    for (const element of elementsRef.current.values()) observer.observe(element);
    observerRef.current = observer;
    return () => {
      observer.disconnect();
      observerRef.current = undefined;
    };
  }, [pageRef]);

  function refFor(panel: PanelId): (element: HTMLElement | null) => void {
    let callback = refCallbacksRef.current.get(panel);
    if (!callback) {
      callback = (element) => {
        const elements = elementsRef.current;
        const previous = elements.get(panel);
        if (previous) observerRef.current?.unobserve(previous);
        if (element) {
          elements.set(panel, element);
          observerRef.current?.observe(element);
        } else {
          elements.delete(panel);
        }
      };
      refCallbacksRef.current.set(panel, callback);
    }
    return callback;
  }

  function dockRef(side: DockSide): (element: HTMLElement | null) => void {
    let callback = dockRefCallbacksRef.current.get(side);
    if (!callback) {
      callback = (element) => {
        if (element) docksRef.current.set(side, element);
        else docksRef.current.delete(side);
      };
      dockRefCallbacksRef.current.set(side, callback);
    }
    return callback;
  }

  /** Where a Panel dragged to the page's `clientX, clientY` would land, if on a Dock. */
  function dropTargetAt(panel: PanelId, clientX: number, clientY: number): DropTarget | undefined {
    const page = pageRef.current;
    const left = docksRef.current.get("left");
    const right = docksRef.current.get("right");
    if (!page || !left || !right) return undefined;
    const pageRect = page.getBoundingClientRect();
    const onPage = (element: HTMLElement): PageRect => {
      const rect = element.getBoundingClientRect();
      return {
        xPx: rect.left - pageRect.left,
        yPx: rect.top - pageRect.top,
        widthPx: rect.width,
        heightPx: rect.height,
      };
    };
    const panelsPx: { [Panel in PanelId]?: PageRect } = {};
    for (const side of DOCK_SIDES) {
      for (const docked of layoutRef.current.docks[side]) {
        const element = elementsRef.current.get(docked);
        if (element) panelsPx[docked] = onPage(element);
      }
    }
    return dropTarget(layoutRef.current, {
      panel,
      pointer: { xPx: clientX - pageRect.left, yPx: clientY - pageRect.top },
      docksPx: { left: onPage(left), right: onPage(right) },
      panelsPx,
    });
  }

  /** Where the Panel sits on the page and how big it is, or undefined if it isn't showing. */
  function measure(
    panel: PanelId,
  ): { position: PagePoint; sizePx: PageSize; pagePx: PageSize } | undefined {
    const element = elementsRef.current.get(panel);
    const page = pageRef.current;
    if (!element || !page) return undefined;
    const pageRect = page.getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    return {
      position: { xPx: rect.left - pageRect.left, yPx: rect.top - pageRect.top },
      sizePx: { widthPx: rect.width, heightPx: rect.height },
      pagePx: pageSize(page),
    };
  }

  function startDrag(panel: PanelId, event: PointerEvent<HTMLElement>): void {
    if (event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest(CONTROL_SELECTOR)) return;
    const start = measure(panel);
    if (!start) return;
    // Keeps the press from selecting text as it drags.
    event.preventDefault();
    const { pointerId, clientX: startX, clientY: startY } = event;
    let dragging = false;
    let target: DropTarget | undefined;
    // Listening on the page rather than the title bar, because floating a Docked Panel moves it
    // out of its Dock, and React makes it afresh there.
    const onMove = (move: globalThis.PointerEvent) => {
      if (move.pointerId !== pointerId) return;
      const dxPx = move.clientX - startX;
      const dyPx = move.clientY - startY;
      if (!dragging && Math.hypot(dxPx, dyPx) < DRAG_THRESHOLD_PX) return;
      dragging = true;
      changeLayout({
        type: "float",
        panel,
        position: { xPx: start.position.xPx + dxPx, yPx: start.position.yPx + dyPx },
        sizePx: start.sizePx,
        pagePx: start.pagePx,
      });
      target = dropTargetAt(panel, move.clientX, move.clientY);
      setDropLine(target?.line);
    };
    const onEnd = (end: globalThis.PointerEvent) => {
      if (end.pointerId !== pointerId) return;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
      setDropLine(undefined);
      // Dropped where the line showed it would land; dropped anywhere else, it stays Floating.
      if (target && end.type === "pointerup") {
        changeLayout({ type: "dock", panel, place: target.place });
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
  }

  function panelLayout(panel: PanelId): PanelLayout {
    const position = floatingPosition(layout, panel);
    return {
      collapsed: isCollapsed(layout, panel),
      onCollapsedToggle: () => {
        changeLayout({ type: "toggleCollapsed", panel });
      },
      floatingPosition: position,
      stackingIndex: stackingIndex(layout, panel),
      onFloatToggle: () => {
        if (position) {
          changeLayout({ type: "returnToDock", panel });
          return;
        }
        const docked = measure(panel);
        if (docked) changeLayout({ type: "float", panel, ...docked });
      },
      onPress: () => {
        changeLayout({ type: "bringToFront", panel });
      },
      onTitleBarPointerDown: (event) => {
        startDrag(panel, event);
      },
      ref: refFor(panel),
    };
  }

  function resetLayout(): void {
    changeLayout({ type: "reset" });
  }

  return { layout, panelLayout, dockRef, dropLine, resetLayout };
}

// Storage can be missing or refuse, as in some private browsing modes or when full. The Layout is
// only a convenience, so then it simply isn't remembered.
function loadLayout(): Layout {
  try {
    return parseLayout(localStorage.getItem(LAYOUT_STORAGE_KEY));
  } catch {
    return DEFAULT_LAYOUT;
  }
}

function saveLayout(layout: Layout): void {
  try {
    localStorage.setItem(LAYOUT_STORAGE_KEY, serialiseLayout(layout));
  } catch {
    // Not remembered, as above.
  }
}

function pageSize(page: HTMLElement): PageSize {
  return { widthPx: page.clientWidth, heightPx: page.clientHeight };
}
