import {
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  type PointerEvent,
  type RefObject,
} from "react";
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

type RefCallback = (element: HTMLElement | null) => void;

/** A Panel drag under way, once the pointer has moved far enough to count as one. */
interface Drag {
  /** Where the Panel would land if dropped now, while it is over a Dock's Drop area. */
  readonly dropLine: DropTarget["line"] | undefined;
}

/**
 * The Layout, kept in step with the page: Floating Panels are pulled back on whenever the page or
 * a Panel changes size, and dragged by their title bars, to be Docked where they are dropped on a
 * Dock. The arranging itself is `layoutReducer`'s; this only measures the DOM and feeds it.
 */
export function useLayout(pageRef: RefObject<HTMLElement | null>): {
  readonly layout: Layout;
  readonly panelLayout: (panel: PanelId) => PanelLayout;
  /** Receives each Dock's element, by which a dragged Panel finds where it would land. */
  readonly dockElementRef: (side: DockSide) => RefCallback;
  readonly dropLine: DropTarget["line"] | undefined;
  readonly resetLayout: () => void;
} {
  // Opens with the Layout saved last visit. One saved on a larger page is pulled on by the first
  // fitToPage, which the ResizeObserver runs as soon as it starts observing.
  const [layout, changeLayout] = useReducer(layoutReducer, undefined, loadLayout);
  const [drag, setDrag] = useState<Drag>();
  // The Layout as last rendered, for a drag, whose listeners outlive the render that started it.
  // Synced before the browser can deliver the next pointer event.
  const layoutRef = useRef(layout);
  // The Panel whose float/dock button was just pressed, to take the focus once it is made afresh.
  const refocusRef = useRef<PanelId>(undefined);
  useLayoutEffect(() => {
    layoutRef.current = layout;
    refocusRef.current = undefined;
  });
  // Saved once a drag settles, not on its every move; every other change is saved as it comes.
  useEffect(() => {
    if (!drag) saveLayout(layout);
  }, [layout, drag]);

  const elementsRef = useRef(new Map<PanelId, HTMLElement>());
  const docksRef = useRef(new Map<DockSide, HTMLElement>());
  const observerRef = useRef<ResizeObserver>(undefined);
  const [panelElementRef] = useState(() =>
    keyedRefCallbacks<PanelId>((panel, element) => {
      const elements = elementsRef.current;
      const previous = elements.get(panel);
      if (previous) observerRef.current?.unobserve(previous);
      if (element) {
        elements.set(panel, element);
        observerRef.current?.observe(element);
      } else {
        elements.delete(panel);
      }
    }),
  );
  const [dockElementRef] = useState(() =>
    keyedRefCallbacks<DockSide>((side, element) => {
      if (element) docksRef.current.set(side, element);
      else docksRef.current.delete(side);
    }),
  );
  const [floatButtonRef] = useState(() =>
    keyedRefCallbacks<PanelId>((panel, element) => {
      if (!element || refocusRef.current !== panel) return;
      refocusRef.current = undefined;
      element.focus();
    }),
  );
  // Ends the drag under way, if any, as when the page goes before the pointer is let go.
  const endDragRef = useRef<() => void>(undefined);
  useEffect(
    () => () => {
      endDragRef.current?.();
    },
    [],
  );

  useEffect(() => {
    const page = pageRef.current;
    if (!page) return;
    const observer = new ResizeObserver(() => {
      const sizesPx: Partial<Record<PanelId, PageSize>> = {};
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

  /** Where a Panel dragged to `pointer` would land, if over a Dock's Drop area. */
  function dropTargetAt(panel: PanelId, pointer: ClientPoint): DropTarget | undefined {
    const page = pageRef.current;
    const left = docksRef.current.get("left");
    const right = docksRef.current.get("right");
    if (!page || !left || !right) return undefined;
    const panelsPx: Partial<Record<PanelId, PageRect>> = {};
    for (const side of DOCK_SIDES) {
      for (const docked of layoutRef.current.docks[side]) {
        const element = elementsRef.current.get(docked);
        if (element) panelsPx[docked] = rectOnPage(element, page);
      }
    }
    return dropTarget(layoutRef.current, {
      panel,
      pointer: pointOnPage(pointer, page),
      docksPx: { left: rectOnPage(left, page), right: rectOnPage(right, page) },
      panelsPx,
    });
  }

  /** The Panel's box and the page's size, or undefined if the Panel isn't showing. */
  function measure(panel: PanelId): { panelPx: PageRect; pagePx: PageSize } | undefined {
    const element = elementsRef.current.get(panel);
    const page = pageRef.current;
    if (!element || !page) return undefined;
    return { panelPx: rectOnPage(element, page), pagePx: pageSize(page) };
  }

  function startDrag(panel: PanelId, event: PointerEvent<HTMLElement>): void {
    if (event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest(CONTROL_SELECTOR)) return;
    // One Panel is dragged at a time.
    if (endDragRef.current) return;
    const start = measure(panel);
    if (!start) return;
    // Keeps the press from selecting text as it drags, which also keeps it from taking the focus
    // from wherever it was, such as a half-typed name: let that go as any other press would.
    event.preventDefault();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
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
      const { panelPx, pagePx } = start;
      changeLayout({
        type: "float",
        panel,
        panelPx: { ...panelPx, xPx: panelPx.xPx + dxPx, yPx: panelPx.yPx + dyPx },
        pagePx,
      });
      target = dropTargetAt(panel, move);
      setDrag({ dropLine: target?.line });
    };
    const stopListening = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
      endDragRef.current = undefined;
    };
    const onEnd = (end: globalThis.PointerEvent) => {
      if (end.pointerId !== pointerId) return;
      stopListening();
      setDrag(undefined);
      // Dropped where the line showed it would land; dropped anywhere else, it stays Floating.
      if (target && end.type === "pointerup") {
        changeLayout({ type: "dock", panel, place: target.place });
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
    endDragRef.current = stopListening;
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
          refocusRef.current = panel;
          changeLayout({ type: "returnToDock", panel });
          return;
        }
        const docked = measure(panel);
        if (!docked) return;
        refocusRef.current = panel;
        changeLayout({ type: "float", panel, ...docked });
      },
      onPress: () => {
        changeLayout({ type: "bringToFront", panel });
      },
      onTitleBarPointerDown: (event) => {
        startDrag(panel, event);
      },
      elementRef: panelElementRef(panel),
      floatButtonRef: floatButtonRef(panel),
    };
  }

  function resetLayout(): void {
    changeLayout({ type: "reset" });
  }

  return { layout, panelLayout, dockElementRef, dropLine: drag?.dropLine, resetLayout };
}

/**
 * One ref callback for each key, made the first time it is asked for and kept, so that React
 * doesn't detach and reattach the element on every render.
 */
function keyedRefCallbacks<Key>(
  attach: (key: Key, element: HTMLElement | null) => void,
): (key: Key) => RefCallback {
  const callbacks = new Map<Key, RefCallback>();
  return (key) => {
    let callback = callbacks.get(key);
    if (!callback) {
      callback = (element) => {
        attach(key, element);
      };
      callbacks.set(key, callback);
    }
    return callback;
  };
}

/** A point as the DOM gives it, in pixels from the viewport's top-left corner. */
interface ClientPoint {
  readonly clientX: number;
  readonly clientY: number;
}

function pointOnPage({ clientX, clientY }: ClientPoint, page: HTMLElement): PagePoint {
  const pageRect = page.getBoundingClientRect();
  return { xPx: clientX - pageRect.left, yPx: clientY - pageRect.top };
}

function rectOnPage(element: HTMLElement, page: HTMLElement): PageRect {
  const rect = element.getBoundingClientRect();
  return {
    ...pointOnPage({ clientX: rect.left, clientY: rect.top }, page),
    widthPx: rect.width,
    heightPx: rect.height,
  };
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
