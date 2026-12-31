import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import ArticlePanel from "./ArticlePanel.jsx";
import { plainOf, slugify } from "./article.js";
import Inspector from "./Inspector.jsx";
import Stage from "./Stage.jsx";
import Timeline from "./Timeline.jsx";
import {
  formatPercent,
  horizontalAnchor,
  moveItem,
  orderLayout,
  percent,
  uniqueId,
  verticalAnchor,
} from "./layout.js";

const API = `${import.meta.env.BASE_URL}__sequence-editor/`;

const VIEWPORTS = [
  { id: "1440x900", label: "Laptop · 1440×900", width: 1440, height: 900 },
  { id: "1280x800", label: "Small laptop · 1280×800", width: 1280, height: 800 },
  { id: "1920x1080", label: "Desktop · 1920×1080", width: 1920, height: 1080 },
  { id: "1024x768", label: "Tablet · 1024×768", width: 1024, height: 768 },
  { id: "390x844", label: "Phone · 390×844", width: 390, height: 844 },
  { id: "screen", label: "My screen (maximised browser)", width: 0, height: 0 },
  { id: "custom", label: "Custom size", width: 0, height: 0 },
];

const MIN_VIEWPORT = 240;
const MAX_VIEWPORT = 4000;
const clampViewport = (value) =>
  Math.round(Math.min(MAX_VIEWPORT, Math.max(MIN_VIEWPORT, value)));

let keyCounter = 0;
const newKey = () => `k${(keyCounter += 1)}`;

function withKeys(raw) {
  return Object.fromEntries(
    Object.entries(raw).map(([label, items]) => [
      label,
      items.map((item) => ({ ...item, __key: newKey() })),
    ]),
  );
}

function serialize(data) {
  const plain = Object.fromEntries(
    Object.entries(data).map(([label, items]) => [
      label,
      // eslint-disable-next-line no-unused-vars
      items.map(({ __key, ...item }) => item),
    ]),
  );
  return `${JSON.stringify(plain, null, 2)}\n`;
}

function findProblem(data) {
  for (const [label, items] of Object.entries(data)) {
    const ids = new Set();
    for (const [index, item] of items.entries()) {
      if (!item.id?.trim()) {
        return `${label}: item ${index + 1} needs an id.`;
      }
      if (ids.has(item.id)) {
        return `${label}: two items use the id "${item.id}".`;
      }
      ids.add(item.id);
    }
  }
  return null;
}

function isEditable(target) {
  return (
    target instanceof target.ownerDocument.defaultView.HTMLElement &&
    (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}

function useStored(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const stored = localStorage.getItem(`sequenceEditor.${key}`);
      return stored === null ? initial : JSON.parse(stored);
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    localStorage.setItem(`sequenceEditor.${key}`, JSON.stringify(value));
  }, [key, value]);
  return [value, setValue];
}

function SequenceEditor() {
  const [data, setData] = useState(null);
  const dataRef = useRef(null);
  const history = useRef({ past: [], future: [], lastTag: null });
  const [revision, setRevision] = useState(0);
  const [saved, setSaved] = useState("");
  const [status, setStatus] = useState(null);
  const [saving, setSaving] = useState(false);
  const [imageOptions, setImageOptions] = useState([]);
  const [doc, setDoc] = useState(null);

  const [storedLabel, setLabel] = useStored("label", null);
  const [viewportId, setViewportId] = useStored("viewport", "1440x900");
  const [customViewport, setCustomViewport] = useStored("customViewport", {
    width: 1440,
    height: 900,
  });
  const [ghosts, setGhosts] = useStored("ghosts", true);
  const [showArticle, setShowArticle] = useStored("showArticle", true);
  const [articleWidth, setArticleWidth] = useStored("articleWidth", 440);
  const [step, setStepRaw] = useState(0);
  const [selectedKey, setSelectedKey] = useState(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch(`${API}data`).then((response) => response.json()),
      fetch(`${API}images`).then((response) => response.json()),
    ])
      .then(([raw, images]) => {
        const keyed = withKeys(raw);
        dataRef.current = keyed;
        setData(keyed);
        setSaved(serialize(keyed));
        setImageOptions(images);
      })
      .catch((error) =>
        setStatus({ kind: "error", text: `Could not load sequences: ${error.message}` }),
      );
  }, []);

  const labels = data ? Object.keys(data) : [];
  const label = labels.includes(storedLabel) ? storedLabel : labels[0];
  const items = useMemo(() => (data && label ? data[label] : []), [data, label]);
  const shownStep = Math.min(step, items.length);
  const selectedIndex = items.findIndex((item) => item.__key === selectedKey);
  const selectedItem = selectedIndex >= 0 ? items[selectedIndex] : null;
  const viewportChoice = VIEWPORTS.find((option) => option.id === viewportId) ?? VIEWPORTS[0];
  const viewport =
    viewportChoice.id === "screen"
      ? // Roughly the page area of a maximised browser on this screen.
        { width: window.screen.availWidth, height: window.screen.availHeight - 90 }
      : viewportChoice.id === "custom"
        ? customViewport
        : viewportChoice;

  const resizeViewport = useCallback(
    (size) => {
      setCustomViewport({
        width: clampViewport(size.width),
        height: clampViewport(size.height),
      });
      setViewportId("custom");
    },
    [setCustomViewport, setViewportId],
  );
  const dirty = data ? serialize(data) !== saved : false;

  const setStep = useCallback(
    (next) => setStepRaw(Math.max(0, Math.min(next, items.length))),
    [items.length],
  );

  // Every edit goes through commit so it can be undone. Edits sharing a tag
  // (one drag, typing in one field) collapse into a single undo step.
  const commit = useCallback((recipe, tag = null) => {
    const current = dataRef.current;
    const next = recipe(current);
    if (next === current) {
      return;
    }
    const h = history.current;
    if (!tag || tag !== h.lastTag) {
      h.past.push(current);
      if (h.past.length > 300) {
        h.past.shift();
      }
    }
    h.future = [];
    h.lastTag = tag;
    dataRef.current = next;
    setData(next);
  }, []);

  const travel = useCallback((from, to) => {
    const h = history.current;
    if (!h[from].length) {
      return;
    }
    h[to].push(dataRef.current);
    const next = h[from].pop();
    h.lastTag = null;
    dataRef.current = next;
    setData(next);
    setRevision((value) => value + 1);
  }, []);
  const undo = useCallback(() => travel("past", "future"), [travel]);
  const redo = useCallback(() => travel("future", "past"), [travel]);

  const updateItems = useCallback(
    (recipe, tag) => commit((current) => ({ ...current, [label]: recipe(current[label]) }), tag),
    [commit, label],
  );

  const updateItem = useCallback(
    (key, recipe, tag) =>
      updateItems(
        (list) => list.map((item) => (item.__key === key ? recipe(item) : item)),
        tag,
      ),
    [updateItems],
  );

  const updateLayout = useCallback(
    (key, patch, tag) =>
      updateItem(key, (item) => ({ ...item, layout: orderLayout({ ...item.layout, ...patch }) }), tag),
    [updateItem],
  );

  const select = useCallback(
    (key, index) => {
      setSelectedKey(key);
      history.current.lastTag = null;
      if (index !== undefined && index >= shownStep) {
        setStep(index + 1);
      }
    },
    [setStep, shownStep],
  );

  const save = useCallback(async () => {
    const current = dataRef.current;
    if (!current) {
      return;
    }
    const problem = findProblem(current);
    if (problem) {
      setStatus({ kind: "error", text: problem });
      return;
    }
    const body = serialize(current);
    setSaving(true);
    try {
      const response = await fetch(`${API}save`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.error ?? response.statusText);
      }
      setSaved(body);
      setStatus({
        kind: "ok",
        text: `Saved to vitalArticleSequences.json at ${new Date().toLocaleTimeString()}`,
      });
    } catch (error) {
      setStatus({ kind: "error", text: `Save failed: ${error.message}` });
    } finally {
      setSaving(false);
    }
  }, []);

  const insertItem = (item) => {
    const insertAt = selectedIndex >= 0 ? selectedIndex + 1 : shownStep;
    const keyed = { ...item, __key: newKey() };
    updateItems((list) => [...list.slice(0, insertAt), keyed, ...list.slice(insertAt)]);
    setSelectedKey(keyed.__key);
    setStepRaw(insertAt + 1);
  };

  // Items picked from the article panel.
  const addQuoteFromArticle = (paragraphs) =>
    insertItem({
      id: uniqueId(items, slugify(plainOf(paragraphs), 4)),
      type: "quote",
      paragraphs,
      layout: { top: "10%", left: "10%", width: "40%" },
    });

  const appendToSelectedQuote = (paragraphs) => {
    if (selectedItem?.type !== "quote") {
      return;
    }
    updateItem(selectedItem.__key, (item) => ({
      ...item,
      paragraphs: [...(item.paragraphs ?? []), ...paragraphs],
    }));
    setRevision((value) => value + 1);
  };

  const addImageFromArticle = (images, caption) => {
    const plain = images.map(({ src, alt }) => ({ src, alt }));
    insertItem({
      id: uniqueId(items, slugify(images[0].fileName.replace(/\.[a-z0-9]+$/i, ""), 4)),
      type: "image",
      ...(plain.length === 1 ? plain[0] : { images: plain }),
      caption,
      layout: { top: "10%", right: "10%", width: "28%" },
    });
  };

  const stackOntoSelectedImage = (images) => {
    if (selectedItem?.type !== "image") {
      return;
    }
    updateItem(selectedItem.__key, (item) => {
      const current = item.images ?? [{ src: item.src ?? "", alt: item.alt ?? "" }];
      const next = { ...item, images: [...current, ...images.map(({ src, alt }) => ({ src, alt }))] };
      delete next.src;
      delete next.alt;
      return next;
    });
    setRevision((value) => value + 1);
  };

  const refreshImages = () =>
    fetch(`${API}images`)
      .then((response) => response.json())
      .then(setImageOptions)
      .catch(() => {});

  const startArticleResize = (event) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = articleWidth;
    const move = (moveEvent) =>
      setArticleWidth(Math.round(Math.min(900, Math.max(280, startWidth + moveEvent.clientX - startX))));
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const addItem = (type) => {
    const item =
      type === "quote"
        ? {
            id: uniqueId(items, "quote"),
            type: "quote",
            paragraphs: [[{ text: "New quote. Use " }, { text: "links", style: "link" }, { text: " like this." }]],
            layout: { top: "10%", left: "10%", width: "40%" },
          }
        : {
            id: uniqueId(items, "image"),
            type: "image",
            src: imageOptions[0] ?? "",
            alt: "",
            caption: [{ text: "Caption" }],
            layout: { top: "10%", right: "10%", width: "28%" },
          };
    insertItem(item);
  };

  const duplicateSelected = () => {
    if (!selectedItem) {
      return;
    }
    const copy = {
      ...structuredClone(selectedItem),
      id: uniqueId(items, `${selectedItem.id}-copy`),
      __key: newKey(),
    };
    updateItems((list) => [
      ...list.slice(0, selectedIndex + 1),
      copy,
      ...list.slice(selectedIndex + 1),
    ]);
    setSelectedKey(copy.__key);
    setStepRaw(selectedIndex + 2);
  };

  const deleteSelected = () => {
    if (!selectedItem) {
      return;
    }
    const key = selectedItem.__key;
    const neighbour = items[selectedIndex + 1] ?? items[selectedIndex - 1];
    updateItems((list) => list.filter((item) => item.__key !== key));
    setSelectedKey(neighbour?.__key ?? null);
  };

  const reorder = (from, to) => {
    const moved = items[from];
    updateItems((list) => moveItem(list, from, to));
    setSelectedKey(moved.__key);
  };

  const switchAnchor = (axis, to) => {
    if (!selectedItem) {
      return;
    }
    const layout = selectedItem.layout ?? {};
    const from = axis === "h" ? horizontalAnchor(layout) : verticalAnchor(layout);
    if (from === to) {
      return;
    }
    // Keep the item where it is on screen by measuring it in the preview.
    const element = doc?.querySelector(`[data-seq-key="${selectedItem.__key}"]`);
    const win = doc?.defaultView;
    let value;
    if (element && win) {
      const total = axis === "h" ? win.innerWidth : win.innerHeight;
      const start = axis === "h" ? element.offsetLeft : element.offsetTop;
      const size = axis === "h" ? element.offsetWidth : element.offsetHeight;
      value = ((to === "left" || to === "top" ? start : total - start - size) / total) * 100;
    } else {
      value = 100 - percent(layout[from]) - (axis === "h" ? percent(layout.width, 30) : 20);
    }
    const next = { ...layout, [to]: formatPercent(value) };
    delete next[from];
    updateItem(selectedItem.__key, (item) => ({ ...item, layout: orderLayout(next) }));
  };

  const newSequence = () => {
    const name = window.prompt("Vital article name for the new sequence (must match its label):");
    if (!name?.trim()) {
      return;
    }
    if (data[name.trim()]) {
      window.alert(`"${name.trim()}" already has a sequence.`);
      return;
    }
    commit((current) => ({ ...current, [name.trim()]: [] }));
    setLabel(name.trim());
    setSelectedKey(null);
    setStepRaw(0);
  };

  const renameSequence = () => {
    const name = window.prompt("Rename this sequence to:", label);
    if (!name?.trim() || name.trim() === label) {
      return;
    }
    if (data[name.trim()]) {
      window.alert(`"${name.trim()}" already has a sequence.`);
      return;
    }
    commit((current) =>
      Object.fromEntries(
        Object.entries(current).map(([key, value]) => [key === label ? name.trim() : key, value]),
      ),
    );
    setLabel(name.trim());
  };

  const deleteSequence = () => {
    if (!window.confirm(`Delete the "${label}" sequence? You can undo before saving.`)) {
      return;
    }
    commit((current) => {
      const next = { ...current };
      delete next[label];
      return next;
    });
    setSelectedKey(null);
  };

  const changeLabel = (next) => {
    setLabel(next);
    setSelectedKey(null);
    setStepRaw(dataRef.current?.[next]?.length ?? 0);
    setPlaying(false);
  };

  // Playback steps through the clicks like the Understand button does.
  useEffect(() => {
    if (!playing) {
      return undefined;
    }
    const timer = setInterval(() => {
      setStepRaw((current) => {
        if (current >= items.length) {
          setPlaying(false);
          return current;
        }
        return current + 1;
      });
    }, 700);
    return () => clearInterval(timer);
  }, [playing, items.length]);

  const togglePlay = () => {
    if (!playing && shownStep >= items.length) {
      setStepRaw(0);
    }
    setPlaying((value) => !value);
  };

  // Keyboard shortcuts work from the editor and from inside the preview.
  const keyHandler = useRef(null);
  keyHandler.current = (event) => {
    const mod = event.metaKey || event.ctrlKey;
    if (mod && event.key.toLowerCase() === "s") {
      event.preventDefault();
      save();
      return;
    }
    if (isEditable(event.target)) {
      return;
    }
    if (mod && event.key.toLowerCase() === "z") {
      event.preventDefault();
      if (event.shiftKey) {
        redo();
      } else {
        undo();
      }
      return;
    }
    if (mod && event.key.toLowerCase() === "y") {
      event.preventDefault();
      redo();
      return;
    }
    if (mod || event.altKey) {
      return;
    }
    if (event.key === "[") {
      setStep(shownStep - 1);
    } else if (event.key === "]") {
      setStep(shownStep + 1);
    } else if (event.key === " ") {
      event.preventDefault();
      togglePlay();
    } else if (event.key === "Escape") {
      setSelectedKey(null);
    } else if (selectedItem && event.key.startsWith("Arrow")) {
      event.preventDefault();
      const amount = event.shiftKey ? 2 : 0.5;
      const layout = selectedItem.layout ?? {};
      const h = horizontalAnchor(layout);
      const v = verticalAnchor(layout);
      const patch = {};
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        const sign = (event.key === "ArrowRight") === (h === "left") ? 1 : -1;
        patch[h] = formatPercent(percent(layout[h]) + sign * amount);
      } else {
        const sign = (event.key === "ArrowDown") === (v === "top") ? 1 : -1;
        patch[v] = formatPercent(percent(layout[v]) + sign * amount);
      }
      updateLayout(selectedItem.__key, patch, `${selectedItem.__key}:nudge`);
    }
  };

  useEffect(() => {
    const listener = (event) => keyHandler.current(event);
    const frameWindow = doc?.defaultView;
    window.addEventListener("keydown", listener);
    frameWindow?.addEventListener("keydown", listener);
    return () => {
      window.removeEventListener("keydown", listener);
      frameWindow?.removeEventListener("keydown", listener);
    };
  }, [doc]);

  useEffect(() => {
    if (!dirty) {
      return undefined;
    }
    const warn = (event) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (!data) {
    return (
      <div className="editor-loading">
        {status?.text ?? "Loading sequences…"}
      </div>
    );
  }

  return (
    <div className="sequence-editor">
      <header className="editor-top">
        <h1>Sequence editor</h1>
        <label className="top-field">
          <span>Sequence</span>
          <select value={label ?? ""} onChange={(event) => changeLabel(event.target.value)}>
            {labels.map((name) => (
              <option value={name} key={name}>
                {name} ({data[name].length})
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={newSequence}>
          New
        </button>
        <button type="button" onClick={renameSequence} disabled={!label}>
          Rename
        </button>
        <button type="button" onClick={deleteSequence} disabled={!label}>
          Delete
        </button>
        <label className="top-field article-toggle">
          <input
            type="checkbox"
            checked={showArticle}
            onChange={(event) => setShowArticle(event.target.checked)}
          />
          <span>Article</span>
        </label>
        <label className="top-field">
          <span>Viewport</span>
          <select value={viewportChoice.id} onChange={(event) => setViewportId(event.target.value)}>
            {VIEWPORTS.map((option) => (
              <option value={option.id} key={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <span className="viewport-size">
          <input
            type="number"
            aria-label="Viewport width"
            value={viewport.width}
            min={MIN_VIEWPORT}
            max={MAX_VIEWPORT}
            onChange={(event) => {
              const width = parseFloat(event.target.value);
              if (Number.isFinite(width)) {
                resizeViewport({ ...viewport, width });
              }
            }}
          />
          ×
          <input
            type="number"
            aria-label="Viewport height"
            value={viewport.height}
            min={MIN_VIEWPORT}
            max={MAX_VIEWPORT}
            onChange={(event) => {
              const height = parseFloat(event.target.value);
              if (Number.isFinite(height)) {
                resizeViewport({ ...viewport, height });
              }
            }}
          />
        </span>
        <span className="top-spacer" />
        <button type="button" onClick={undo} title="Undo (⌘Z)">
          Undo
        </button>
        <button type="button" onClick={redo} title="Redo (⇧⌘Z)">
          Redo
        </button>
        <span className={`save-state ${dirty ? "dirty" : "clean"}`}>
          {dirty ? "Unsaved changes" : "All changes saved"}
        </span>
        <button
          type="button"
          className="save-button"
          onClick={save}
          disabled={saving || !dirty}
          title="Save (⌘S)"
        >
          {saving ? "Saving…" : "Save ⌘S"}
        </button>
      </header>

      {status && (
        <div className={`editor-status ${status.kind}`}>
          {status.text}
          <button type="button" onClick={() => setStatus(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}

      <main
        className="editor-main"
        style={
          showArticle && label
            ? { gridTemplateColumns: `${articleWidth}px minmax(0, 1fr) 340px` }
            : undefined
        }
      >
        {showArticle && label && (
          <div className="article-column">
            <ArticlePanel
              label={label}
              selectedItem={selectedItem}
              onAddQuote={addQuoteFromArticle}
              onAppendQuote={appendToSelectedQuote}
              onAddImage={addImageFromArticle}
              onStackImages={stackOntoSelectedImage}
              onImagesChanged={refreshImages}
              onStatus={setStatus}
            />
            <div className="article-resize" onPointerDown={startArticleResize} />
          </div>
        )}
        <Stage
          viewport={viewport}
          onResizeViewport={resizeViewport}
          doc={doc}
          onDoc={setDoc}
          items={items}
          step={shownStep}
          ghosts={ghosts}
          selectedKey={selectedKey}
          onSelect={select}
          onBackground={() => setSelectedKey(null)}
          onLayoutChange={updateLayout}
        />
        <aside className="editor-side">
          {selectedItem ? (
            <Inspector
              key={`${selectedItem.__key}:${revision}`}
              item={selectedItem}
              index={selectedIndex}
              count={items.length}
              imageOptions={imageOptions}
              onChange={(recipe, tag) => updateItem(selectedItem.__key, recipe, tag)}
              onLayout={(patch, tag) => updateLayout(selectedItem.__key, patch, tag)}
              onAnchor={switchAnchor}
              onMove={(delta) => reorder(selectedIndex, selectedIndex + delta)}
              onDuplicate={duplicateSelected}
              onDelete={deleteSelected}
            />
          ) : (
            <div className="inspector empty">
              <p>Select an item on the preview or the timeline to edit it.</p>
              <ul className="shortcut-list">
                <li><kbd>⌘S</kbd> save</li>
                <li><kbd>⌘Z</kbd> / <kbd>⇧⌘Z</kbd> undo / redo</li>
                <li><kbd>[</kbd> <kbd>]</kbd> step back / forward</li>
                <li><kbd>space</kbd> play / pause</li>
                <li><kbd>←↑↓→</kbd> nudge the selected item (<kbd>shift</kbd>: more)</li>
                <li><kbd>shift</kbd>-drag moves along one axis</li>
                <li><kbd>esc</kbd> deselect</li>
              </ul>
            </div>
          )}
        </aside>
      </main>

      <Timeline
        items={items}
        step={shownStep}
        selectedKey={selectedKey}
        playing={playing}
        onStep={(next) => {
          setPlaying(false);
          setStep(next);
        }}
        onTogglePlay={togglePlay}
        onSelectChip={(key, index) => {
          setSelectedKey(key);
          history.current.lastTag = null;
          setStepRaw(index + 1);
        }}
        onReorder={reorder}
      >
        <label className="ghost-toggle">
          <input type="checkbox" checked={ghosts} onChange={(event) => setGhosts(event.target.checked)} />
          Show upcoming items faintly
        </label>
        <button type="button" onClick={() => addItem("quote")} disabled={!label}>
          + Quote
        </button>
        <button type="button" onClick={() => addItem("image")} disabled={!label}>
          + Image
        </button>
      </Timeline>
    </div>
  );
}

export default SequenceEditor;
