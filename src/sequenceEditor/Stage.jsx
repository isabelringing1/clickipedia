import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import appCss from "../style/App.css?inline";
import { SequenceItem } from "../VitalArticleSequence.jsx";
import { QUOTE_WIDTH_SCALE, resolveSequenceItem } from "../sequenceItems.js";
import {
  describeLayout,
  formatPercent,
  horizontalAnchor,
  percent,
  verticalAnchor,
} from "./layout.js";

const WIKIPEDIA_CSS =
  "https://en.wikipedia.org/w/load.php?lang=en&amp;modules=ext.cite.parsoid.styles%7Cext.cite.styles%7Cmediawiki.skinning.content.parsoid%7Cmediawiki.skinning.interface%7Csite.styles&amp;only=styles&amp;skin=vector";

const STAGE_CSS = `
html, body { margin: 0; overflow: hidden; }
.vital-sequence-collage { pointer-events: auto; }
.vital-sequence-item { cursor: grab; user-select: none; -webkit-user-select: none; }
.vital-sequence-item:active { cursor: grabbing; }
.vital-sequence-item img { -webkit-user-drag: none; user-select: none; pointer-events: none; }
.vital-sequence-item.editor-ghost { opacity: 0.22; }
.vital-sequence-item.editor-ghost.editor-selected { opacity: 0.6; }
.vital-sequence-item.editor-selected { outline: 3px solid #3366cc; outline-offset: 3px; }
.vital-sequence-understand { pointer-events: none; }
.editor-handle {
  position: absolute; z-index: 2147483647; display: none;
  width: 12px; height: 44px; margin: -22px 0 0 -6px;
  border: 2px solid white; border-radius: 6px; background: #3366cc;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35); cursor: ew-resize;
}
.editor-readout {
  position: absolute; z-index: 2147483647; display: none;
  padding: 2px 6px; border-radius: 3px; background: #3366cc; color: white;
  font: 12px/1.4 ui-monospace, Menlo, monospace; white-space: nowrap; pointer-events: none;
}
`;

// The preview runs in an iframe sized to the chosen viewport, so the game's
// vw-based CSS sizes everything exactly as it will in the real overlay.
const SRC_DOC = `<!DOCTYPE html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${WIKIPEDIA_CSS}"><style>${appCss}</style><style>${STAGE_CSS}</style></head><body></body></html>`;

function trackPointer(win, event, onMove) {
  const startX = event.clientX;
  const startY = event.clientY;
  const tag = `drag-${Date.now()}-${Math.random()}`;
  let active = false;
  event.currentTarget.setPointerCapture?.(event.pointerId);
  const move = (moveEvent) => {
    let dx = moveEvent.clientX - startX;
    let dy = moveEvent.clientY - startY;
    if (!active && Math.hypot(dx, dy) < 3) {
      return;
    }
    active = true;
    if (moveEvent.shiftKey) {
      if (Math.abs(dx) > Math.abs(dy)) {
        dy = 0;
      } else {
        dx = 0;
      }
    }
    onMove(dx, dy, tag);
  };
  const up = () => {
    win.removeEventListener("pointermove", move);
    win.removeEventListener("pointerup", up);
    win.removeEventListener("pointercancel", up);
  };
  win.addEventListener("pointermove", move);
  win.addEventListener("pointerup", up);
  win.addEventListener("pointercancel", up);
}

function StageContent({
  doc,
  items,
  step,
  ghosts,
  selectedKey,
  onSelect,
  onBackground,
  onLayoutChange,
}) {
  const win = doc.defaultView;
  const handleRef = useRef(null);
  const readoutRef = useRef(null);
  const selected = items.find((item) => item.__key === selectedKey);

  const findElement = useCallback(
    (key) => doc.querySelector(`[data-seq-key="${key}"]`),
    [doc],
  );

  const placeChrome = useCallback(() => {
    const handle = handleRef.current;
    const readout = readoutRef.current;
    if (!handle || !readout) {
      return;
    }
    const element = selected ? findElement(selected.__key) : null;
    if (!element) {
      handle.style.display = "none";
      readout.style.display = "none";
      return;
    }
    const rect = element.getBoundingClientRect();
    const anchor = horizontalAnchor(selected.layout);
    handle.style.display = "block";
    handle.style.left = `${anchor === "left" ? rect.right : rect.left}px`;
    handle.style.top = `${rect.top + rect.height / 2}px`;
    readout.style.display = "block";
    readout.textContent = describeLayout(selected.layout);
    readout.style.left = `${Math.max(0, rect.left)}px`;
    readout.style.top = `${rect.top > 30 ? rect.top - 28 : rect.bottom + 8}px`;
  }, [findElement, selected]);

  useLayoutEffect(() => {
    placeChrome();
  });

  useEffect(() => {
    const element = selected ? findElement(selected.__key) : null;
    if (!element) {
      return undefined;
    }
    const observer = new win.ResizeObserver(placeChrome);
    observer.observe(element);
    return () => observer.disconnect();
  }, [findElement, placeChrome, selected, step, ghosts, win]);

  const startMove = (event, item, index) => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    onSelect(item.__key, index);
    const layout = item.layout ?? {};
    const h = horizontalAnchor(layout);
    const v = verticalAnchor(layout);
    const startH = percent(layout[h]);
    const startV = percent(layout[v]);
    const width = win.innerWidth;
    const height = win.innerHeight;
    trackPointer(win, event, (dx, dy, tag) => {
      const moveH = (dx / width) * 100;
      const moveV = (dy / height) * 100;
      onLayoutChange(
        item.__key,
        {
          [h]: formatPercent(startH + (h === "left" ? moveH : -moveH)),
          [v]: formatPercent(startV + (v === "top" ? moveV : -moveV)),
        },
        tag,
      );
    });
  };

  const startResize = (event) => {
    if (!selected || event.button !== 0) {
      return;
    }
    const element = findElement(selected.__key);
    if (!element) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const width = win.innerWidth;
    const scale = parseFloat(win.getComputedStyle(element).scale) || 1;
    const widthScale = selected.type === "quote" ? QUOTE_WIDTH_SCALE : 1;
    const anchor = horizontalAnchor(selected.layout);
    const startWidth = selected.layout?.width
      ? percent(selected.layout.width)
      : (element.offsetWidth / width / widthScale) * 100;
    const key = selected.__key;
    trackPointer(win, event, (dx, _dy, tag) => {
      // The item is scaled about its centre, so its far edge moves by
      // (1 + scale) / 2 of any change to its layout width.
      const edge = anchor === "left" ? dx : -dx;
      const layoutPx = edge / ((1 + scale) / 2);
      const next = Math.max(3, startWidth + (layoutPx / widthScale / width) * 100);
      onLayoutChange(key, { width: formatPercent(next) }, tag);
    });
  };

  return (
    <div
      className="vital-sequence-overlay"
      onPointerDown={(event) => {
        if (event.button === 0) {
          onBackground();
        }
      }}
    >
      <div className="vital-sequence-collage">
        {items.map((item, index) => {
          const ghost = index >= step;
          if (ghost && !ghosts) {
            return null;
          }
          const className = [
            ghost && "editor-ghost",
            item.__key === selectedKey && "editor-selected",
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <SequenceItem
              key={item.__key}
              item={resolveSequenceItem(item)}
              index={index}
              className={className}
              style={ghost ? { zIndex: 0 } : undefined}
              data-seq-key={item.__key}
              onPointerDown={(event) => startMove(event, item, index)}
              onDragStart={(event) => event.preventDefault()}
            />
          );
        })}
      </div>
      <button className="vital-sequence-understand" type="button" tabIndex={-1}>
        Understand
      </button>
      <div className="editor-readout" ref={readoutRef} />
      <div
        className="editor-handle"
        ref={handleRef}
        title="Drag to resize"
        onPointerDown={startResize}
      />
    </div>
  );
}

function Stage({ viewport, onResizeViewport, doc, onDoc, ...contentProps }) {
  const areaRef = useRef(null);
  const frameRef = useRef(null);
  const [area, setArea] = useState({ width: 0, height: 0 });
  // While a resize handle is held the zoom stays fixed so the edge follows
  // the pointer; the preview refits when the handle is let go.
  const [heldScale, setHeldScale] = useState(null);

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      setArea({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      });
    });
    observer.observe(areaRef.current);
    return () => observer.disconnect();
  }, []);

  const fitScale =
    area.width && area.height
      ? Math.min(1, area.width / viewport.width, area.height / viewport.height)
      : 0;
  const scale = heldScale ?? fitScale;

  const startFrameResize = (event, edges) => {
    if (event.button !== 0 || !fitScale) {
      return;
    }
    event.preventDefault();
    const startX = event.clientX;
    const startY = event.clientY;
    const start = { width: viewport.width, height: viewport.height };
    const held = fitScale;
    setHeldScale(held);
    // The frame is centred, so each edge moves half as far as the size
    // changes: double the pointer movement.
    const move = (moveEvent) => {
      onResizeViewport({
        width: edges.includes("x")
          ? start.width + ((moveEvent.clientX - startX) * 2) / held
          : start.width,
        height: edges.includes("y")
          ? start.height + ((moveEvent.clientY - startY) * 2) / held
          : start.height,
      });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setHeldScale(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <div className="stage-area" ref={areaRef}>
      <div
        className="stage-frame"
        style={{
          width: viewport.width * scale,
          height: viewport.height * scale,
        }}
      >
        <iframe
          ref={frameRef}
          title="Sequence preview"
          srcDoc={SRC_DOC}
          onLoad={() => onDoc(frameRef.current.contentDocument)}
          style={{
            width: viewport.width,
            height: viewport.height,
            transform: `scale(${scale})`,
            pointerEvents: heldScale ? "none" : undefined,
          }}
        />
        <div
          className="frame-resize frame-resize-x"
          title="Drag to change the preview width"
          onPointerDown={(event) => startFrameResize(event, "x")}
        />
        <div
          className="frame-resize frame-resize-y"
          title="Drag to change the preview height"
          onPointerDown={(event) => startFrameResize(event, "y")}
        />
        <div
          className="frame-resize frame-resize-xy"
          title="Drag to resize the preview"
          onPointerDown={(event) => startFrameResize(event, "xy")}
        />
      </div>
      <div className="stage-scale">
        {viewport.width}×{viewport.height} at {Math.round(scale * 100)}%
      </div>
      {doc?.body && createPortal(<StageContent doc={doc} {...contentProps} />, doc.body)}
    </div>
  );
}

export default Stage;
