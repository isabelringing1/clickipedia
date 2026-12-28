// Dev only: a spreadsheet of every event box's text and image on the Geneses
// tab — Reconstructions, catastrophes (disasters) and new eras — with a
// preview of the box. Its own page (event-editor.html), so the game can stay
// open beside it. Edits save to src/genesisEventText.json as they are made
// (see tools/event-editor/devServer.mjs), and the dev server sends them to
// any open game, which shows them at once.
// A pasted Wikipedia image link is looked up and filled in (see
// wikiImageLink.js).
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import EventBox from "./GenesisEventBox.jsx";
import { SIDE_IMAGE_WIDTH, imageLayout } from "./genesisImageLayout.js";
import {
  CATASTROPHE_BY_ID,
  ERAS,
  GIFTS,
  MIRACLE_OPTION,
  describeGift,
} from "./game/civilization.js";
import {
  GENESIS_EVENT_TITLE,
  TEXT,
  catastropheEvent,
  genesisEvent,
  giftEvent,
  replaceText,
} from "./genesisEvents.js";
import { WISDOM_CARDS } from "./wisdomCards.js";
import { formatYear } from "./format.js";
import { resolveWikiImage } from "./wikiImageLink.js";

const SAVE_DELAY_MS = 400;
// The width slider's range, in px.
const MIN_IMAGE_WIDTH = 60;
const MAX_IMAGE_WIDTH = 600;
// What the preview of a new era calls the civilization.
const PREVIEW_CIV_NAME = "Atlantis";
// The room kept either side of the preview's box, in px.
const PREVIEW_MARGIN = 12;
// Undo: how many steps back are kept, and how long a run of edits to one
// field (typing, dragging the width) stays one step.
const UNDO_LIMIT = 200;
const UNDO_GROUP_MS = 1000;
// The preview pane's width: where the divider was last left (kept in
// localStorage), within PREVIEW_MIN_WIDTH and all but SHEET_MIN_WIDTH of
// the window.
const PREVIEW_WIDTH_KEY = "clickipedia.eventEditor.previewWidth";
const PREVIEW_MIN_WIDTH = 240;
const SHEET_MIN_WIDTH = 320;
// How far an arrow key moves the divider, in px.
const DIVIDER_STEP_PX = 20;

const clampPreviewWidth = (width) =>
  Math.round(
    Math.max(
      PREVIEW_MIN_WIDTH,
      Math.min(window.innerWidth - SHEET_MIN_WIDTH, width),
    ),
  );

function savedPreviewWidth() {
  const saved = Number(localStorage.getItem(PREVIEW_WIDTH_KEY));
  return clampPreviewWidth(saved > 0 ? saved : Math.min(660, window.innerWidth * 0.48));
}

// The divider between the sheet and the preview: drag it, or focus it and
// use the arrow keys, to share the width between them. Double-click puts
// it back to the default.
function Divider({ width, onChange, onReset }) {
  const drag = useRef(null);
  return (
    <div
      className="event-editor-divider"
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize the sheet and the preview"
      aria-valuenow={width}
      tabIndex={0}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { startX: event.clientX, startWidth: width };
        document.body.classList.add("event-editor-resizing");
      }}
      onPointerMove={(event) => {
        if (!drag.current) return;
        // Dragging left widens the preview, on the right.
        onChange(drag.current.startWidth - (event.clientX - drag.current.startX));
      }}
      onPointerUp={() => {
        drag.current = null;
        document.body.classList.remove("event-editor-resizing");
      }}
      onPointerCancel={() => {
        drag.current = null;
        document.body.classList.remove("event-editor-resizing");
      }}
      onDoubleClick={onReset}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") onChange(width + DIVIDER_STEP_PX);
        else if (event.key === "ArrowRight") onChange(width - DIVIDER_STEP_PX);
        else return;
        event.preventDefault();
      }}
    />
  );
}

const GROUPS = [
  { id: "all", label: "All" },
  { id: "reconstruction", label: "Reconstructions" },
  { id: "catastrophe", label: "Disasters" },
  { id: "era", label: "New eras" },
];

const ERA_NAME = Object.fromEntries(ERAS.map((era) => [era.id, era.name]));

// The eras a catastrophe's version covers, as a range: "Stone Age – Bronze
// Age".
function eraRange(eras) {
  if (eras.length === ERAS.length) return "Every era";
  const first = ERA_NAME[eras[0]];
  const last = ERA_NAME[eras[eras.length - 1]];
  return eras.length === 1 ? first : `${first} – ${last}`;
}

// Every row of the sheet, from the text `data`.
function sheetRows(data) {
  return [
    ...WISDOM_CARDS.map((card) => ({
      key: `r:${card.id}`,
      kind: "reconstruction",
      card,
      name: card.title,
      sub: formatYear(card.year),
    })),
    ...Object.entries(data.catastrophes).flatMap(([id, text]) => [
      ...(text.byEra ?? []).map((entry, index) => ({
        key: `c:${id}:byEra:${index}`,
        kind: "catastrophe",
        id,
        list: "byEra",
        index,
        name: text.title || id,
        sub: eraRange(entry.eras),
      })),
      ...(text.variants ?? []).map((_, index) => ({
        key: `c:${id}:variants:${index}`,
        kind: "catastrophe",
        id,
        list: "variants",
        index,
        name: text.title || id,
        sub: `Random version ${index + 1} of ${text.variants.length}`,
      })),
    ]),
    ...ERAS.map((era, index) => ({
      key: `e:${era.id}`,
      kind: "era",
      era,
      eraIndex: index,
      name: era.name,
      sub: "New era",
    })),
  ];
}

// The part of `data` a row's description, buttons and image live in (made
// when `create` and missing).
function rowEntry(data, row, create = false) {
  if (row.kind === "reconstruction") {
    if (!data.reconstructions[row.card.id] && create) {
      data.reconstructions[row.card.id] = {};
    }
    return data.reconstructions[row.card.id] ?? null;
  }
  if (row.kind === "catastrophe") {
    return data.catastrophes[row.id][row.list][row.index];
  }
  return null;
}

function rowImage(data, row) {
  if (row.kind === "era") return data.eraGifts[row.era.id] ?? null;
  return rowEntry(data, row)?.image ?? null;
}

// Sets (or, with null, removes) a row's image in `data`.
function setRowImage(data, row, image) {
  if (row.kind === "era") {
    if (image) data.eraGifts[row.era.id] = image;
    else delete data.eraGifts[row.era.id];
    return;
  }
  const entry = rowEntry(data, row, true);
  if (image) entry.image = image;
  else delete entry.image;
  pruneReconstruction(data, row);
}

// A Reconstruction's entry left with nothing in it goes.
function pruneReconstruction(data, row) {
  if (row.kind !== "reconstruction") return;
  const entry = data.reconstructions[row.card.id];
  if (entry && Object.keys(entry).length === 0) {
    delete data.reconstructions[row.card.id];
  }
}

// Sets a row's text `field` in `data`: title, desc, no, yes, or a
// catastrophe button's "label:<option id>". Blank removes it, so the
// game's default shows.
function setRowField(data, row, field, value) {
  if (row.kind === "catastrophe" && field === "title") {
    data.catastrophes[row.id].title = value;
    return;
  }
  const entry = rowEntry(data, row, true);
  if (field.startsWith("label:")) {
    const option = field.slice("label:".length);
    entry.labels = { ...entry.labels };
    if (value) entry.labels[option] = value;
    else delete entry.labels[option];
    if (Object.keys(entry.labels).length === 0) delete entry.labels;
    return;
  }
  if (value) entry[field] = value;
  else delete entry[field];
  pruneReconstruction(data, row);
}

// The row's box as EventBox takes it (TEXT must already hold `data`).
function previewEvent(row) {
  if (row.kind === "reconstruction") {
    const text = genesisEvent(row.card);
    return {
      ...text,
      reconstruction: true,
      buttons: [
        { key: "yes", label: text.yes, detail: "×2 Population", tone: "progressive" },
        { key: "no", label: text.no, detail: "−1 Population" },
      ],
    };
  }
  if (row.kind === "catastrophe") {
    const text = TEXT.catastrophes[row.id];
    const entry = text[row.list][row.index];
    const event =
      row.list === "byEra"
        ? catastropheEvent(row.id, entry.eras[0])
        : catastropheEvent(row.id, null, (row.index + 0.5) / text.variants.length);
    return {
      ...event,
      buttons: [
        ...CATASTROPHE_BY_ID[row.id].options.map((option) => ({
          key: option.id,
          label: event.labels[option.id] ?? option.label,
          detail: option.skill ? "−3 Skill" : "−1 Population",
        })),
        { key: MIRACLE_OPTION, label: "Use a Miracle", detail: "1 left" },
      ],
    };
  }
  const text = giftEvent(row.era, PREVIEW_CIV_NAME);
  const civ = { era: row.eraIndex, perks: {} };
  return {
    ...text,
    gifts: true,
    buttons: GIFTS.filter((gift) => !gift.skill)
      .slice(0, 3)
      .map((gift) => {
        const described = describeGift(civ, gift.id);
        return { key: gift.id, label: described.title, detail: described.desc };
      }),
  };
}

// A text cell: an input the cell's size, or, `readOnly`, its text greyed.
function Cell({ value, placeholder, onChange, multiline, readOnly, title }) {
  if (readOnly) {
    return (
      <div className="event-editor-readonly" title={title ?? "Generated by the game"}>
        {value}
      </div>
    );
  }
  const Field = multiline ? "textarea" : "input";
  return (
    <Field
      className="event-editor-field"
      value={value ?? ""}
      placeholder={placeholder}
      title={title}
      onChange={(event) => onChange(event.target.value)}
      rows={multiline ? 3 : undefined}
    />
  );
}

// The image cell: its thumbnail and article, and a box to paste a
// Wikipedia image link into.
function ImageCell({ image, onPick, onClear }) {
  const [link, setLink] = useState("");
  const [status, setStatus] = useState(null);
  const lookUp = async (value) => {
    const pasted = value.trim();
    if (!pasted) return;
    setStatus({ loading: true });
    try {
      onPick(await resolveWikiImage(pasted));
      setLink("");
      setStatus(null);
    } catch (error) {
      setStatus({ error: error.message });
    }
  };
  return (
    <div className="event-editor-image">
      {image ? (
        <div className="event-editor-image-current">
          <img src={image.src} alt="" />
          <div className="event-editor-image-meta">
            {image.source ? (
              <a
                href={`https://${image.sourceLang ?? "en"}.wikipedia.org/wiki/${encodeURIComponent(
                  image.source.replaceAll(" ", "_"),
                )}`}
                target="_blank"
                rel="noreferrer"
              >
                {image.source}
                {image.sourceLang ? ` (${image.sourceLang})` : ""}
              </a>
            ) : (
              <span className="event-editor-muted">No article</span>
            )}
            <span className="event-editor-muted">
              {image.width}×{image.height}
            </span>
            <button type="button" className="event-editor-link-button" onClick={onClear}>
              Remove
            </button>
          </div>
        </div>
      ) : (
        <div className="event-editor-muted">No image</div>
      )}
      <input
        className="event-editor-field event-editor-paste"
        value={link}
        placeholder={image ? "Paste a link to replace" : "Paste a Wikipedia image link"}
        disabled={status?.loading}
        onChange={(event) => setLink(event.target.value)}
        onPaste={(event) => {
          const pasted = event.clipboardData.getData("text");
          if (!pasted) return;
          event.preventDefault();
          setLink(pasted);
          lookUp(pasted);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") lookUp(link);
        }}
      />
      {status?.loading && <div className="event-editor-muted">Loading…</div>}
      {status?.error && <div className="event-editor-error">{status.error}</div>}
    </div>
  );
}

// The default width an image shows at, without a displayWidth.
const defaultWidth = (image) => imageLayout({ ...image, displayWidth: undefined }).width;

function SizeInput({ image, onChange }) {
  if (!image) return <div className="event-editor-muted">—</div>;
  return (
    <input
      className="event-editor-field event-editor-size"
      type="number"
      min={MIN_IMAGE_WIDTH}
      max={MAX_IMAGE_WIDTH}
      step={10}
      value={image.displayWidth ?? ""}
      placeholder={String(defaultWidth(image))}
      title="How wide the image shows in the box, in px (blank: the default)"
      onChange={(event) =>
        onChange(event.target.value === "" ? null : Number(event.target.value))
      }
    />
  );
}

// The preview of a row's box, at its size in the game: scaled down to fit
// the pane when wider, rather than squeezed.
function PreviewStage({ event }) {
  const stageRef = useRef(null);
  const [zoom, setZoom] = useState(1);
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const box = stage?.querySelector(".genesis-event-box");
    if (!stage || !box) return undefined;
    const measure = () =>
      setZoom(Math.min(1, stage.clientWidth / (box.offsetWidth + 2 * PREVIEW_MARGIN)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="geneses event-editor-stage" ref={stageRef}>
      {zoom < 1 && (
        <span className="event-editor-zoom event-editor-muted">
          Shown at {Math.round(zoom * 100)}%
        </span>
      )}
      <div className="genesis-board-area" style={{ zoom }}>
        <EventBox event={event} onAnswer={() => {}} />
      </div>
    </div>
  );
}

export default function GenesisEventEditor() {
  const [data, setData] = useState(() => structuredClone(TEXT));
  const dataRef = useRef(data);
  const [group, setGroup] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedKey, setSelectedKey] = useState(null);
  const [save, setSave] = useState({ state: "saved" });
  const [previewWidth, setPreviewWidthState] = useState(savedPreviewWidth);
  const setPreviewWidth = (width) => {
    const clamped = clampPreviewWidth(width);
    setPreviewWidthState(clamped);
    localStorage.setItem(PREVIEW_WIDTH_KEY, String(clamped));
  };
  // A narrower window keeps room for the sheet.
  useEffect(() => {
    const onResize = () => setPreviewWidthState((width) => clampPreviewWidth(width));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Saving: the latest text waits SAVE_DELAY_MS for more typing, then goes.
  const pending = useRef(null);
  const timer = useRef(null);
  const flush = async () => {
    clearTimeout(timer.current);
    timer.current = null;
    const body = pending.current;
    if (!body) return;
    pending.current = null;
    setSave({ state: "saving" });
    try {
      const response = await fetch("/__event-text/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        // So a save made as the tab closes still arrives.
        keepalive: true,
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error ?? `HTTP ${response.status}`);
      setSave(pending.current ? { state: "saving" } : { state: "saved" });
    } catch (error) {
      setSave({ state: "error", message: error.message });
    }
  };
  const flushRef = useRef(flush);
  flushRef.current = flush;
  // Closing the tab sends what is still waiting.
  useEffect(() => {
    const onHide = () => flushRef.current();
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      flushRef.current();
    };
  }, []);

  // Puts `next` in place: the game shows it at once, and it saves shortly.
  const apply = (next) => {
    dataRef.current = next;
    replaceText(next);
    setData(next);
    pending.current = next;
    setSave({ state: "saving" });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => flushRef.current(), SAVE_DELAY_MS);
  };

  // Undo and redo: each step is { data, rowKey }, the whole text before (or,
  // for redo, after) it and the row it changed, which undoing selects so
  // its preview shows what came back. `group` names the field an edit
  // changes: edits to the same one in quick succession (typing a word,
  // dragging the width) are undone together; an image picked or removed
  // (group null) is always a step of its own.
  const history = useRef({ undo: [], redo: [], group: null, at: 0 });
  const [, setHistoryVersion] = useState(0);

  // Applies `change`, made to row `row`, to a copy of the text.
  const edit = (change, row, group = null) => {
    const now = Date.now();
    const steps = history.current;
    const merge =
      group !== null && steps.group === group && now - steps.at < UNDO_GROUP_MS;
    if (!merge) {
      steps.undo.push({ data: dataRef.current, rowKey: row?.key ?? null });
      if (steps.undo.length > UNDO_LIMIT) steps.undo.shift();
    }
    steps.redo = [];
    steps.group = group;
    steps.at = now;
    const next = structuredClone(dataRef.current);
    change(next);
    apply(next);
    setHistoryVersion((version) => version + 1);
  };

  // Moves one step from `from` to `to` (undo: from undo to redo).
  const step = (from, to) => {
    const steps = history.current;
    const target = steps[from].pop();
    if (!target) return;
    steps[to].push({ data: dataRef.current, rowKey: target.rowKey });
    steps.group = null;
    apply(target.data);
    if (target.rowKey) setSelectedKey(target.rowKey);
    setHistoryVersion((version) => version + 1);
  };
  const undo = () => step("undo", "redo");
  const redo = () => step("redo", "undo");
  const stepRef = useRef({ undo, redo });
  stepRef.current = { undo, redo };

  // ⌘Z / Ctrl+Z undoes and ⌘⇧Z / Ctrl+Y redoes every change made here —
  // a pasted image as well as text — even in a text box, so the whole
  // editor shares one history.
  useEffect(() => {
    const onKeyDown = (event) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "z") {
        event.preventDefault();
        if (event.shiftKey) stepRef.current.redo();
        else stepRef.current.undo();
      } else if (key === "y" && event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        stepRef.current.redo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const rows = useMemo(() => sheetRows(data), [data]);
  const shown = rows.filter((row) => {
    if (group !== "all" && row.kind !== group) return false;
    if (!query.trim()) return true;
    const haystack = [
      row.name,
      row.sub,
      row.kind === "reconstruction" ? genesisEvent(row.card).title : "",
      row.kind === "reconstruction" ? genesisEvent(row.card).desc : "",
      rowEntry(data, row)?.desc ?? "",
      rowImage(data, row)?.source ?? "",
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });
  const selected =
    shown.find((row) => row.key === selectedKey) ?? shown[0] ?? null;
  const selectedImage = selected && rowImage(data, selected);

  const setImageWidth = (row, width) =>
    edit(
      (next) => {
        const image = rowImage(next, row);
        if (!image) return;
        if (width === null || Number.isNaN(width)) delete image.displayWidth;
        else image.displayWidth = Math.max(1, Math.round(width));
      },
      row,
      `${row.key}:width`,
    );
  const pickImage = (row, image) =>
    edit((next) => {
      const old = rowImage(next, row);
      // A new image keeps the size the old one was given.
      setRowImage(next, row, {
        ...image,
        ...(old?.displayWidth ? { displayWidth: old.displayWidth } : {}),
      });
    }, row);
  const setCaption = (row, caption) =>
    edit((next) => {
      const image = rowImage(next, row);
      if (image) image.caption = caption;
    }, row, `${row.key}:caption`);

  const renderTextCells = (row) => {
    const field = (name) => (value) =>
      edit((next) => setRowField(next, row, name, value), row, `${row.key}:${name}`);
    if (row.kind === "reconstruction") {
      const entry = data.reconstructions[row.card.id] ?? {};
      return (
        <>
          <td>
            <Cell value={entry.title} placeholder={GENESIS_EVENT_TITLE} onChange={field("title")} />
          </td>
          <td>
            <Cell
              multiline
              value={entry.desc}
              placeholder={`[${row.card.title} Event Description]`}
              onChange={field("desc")}
            />
          </td>
          <td className="event-editor-buttons">
            <label>
              <span>Yes</span>
              <Cell value={entry.yes} placeholder={`Yes [${row.card.title}]`} onChange={field("yes")} />
            </label>
            <label>
              <span>No</span>
              <Cell value={entry.no} placeholder="No" onChange={field("no")} />
            </label>
          </td>
        </>
      );
    }
    if (row.kind === "catastrophe") {
      const text = data.catastrophes[row.id];
      const entry = text[row.list][row.index];
      return (
        <>
          <td>
            <Cell
              value={text.title}
              placeholder={row.id}
              onChange={field("title")}
              title={`Shared by every ${text.title || row.id} row`}
            />
          </td>
          <td>
            <Cell multiline value={entry.desc} placeholder={text.desc} onChange={field("desc")} />
          </td>
          <td className="event-editor-buttons">
            {CATASTROPHE_BY_ID[row.id].options.map((option) => (
              <label key={option.id}>
                <span>{option.skill ?? "Population"}</span>
                <Cell
                  value={entry.labels?.[option.id]}
                  placeholder={option.label}
                  onChange={field(`label:${option.id}`)}
                />
              </label>
            ))}
          </td>
        </>
      );
    }
    const text = giftEvent(row.era, "{Civilization}");
    return (
      <>
        <td>
          <Cell readOnly value={text.title} title="The era's name" />
        </td>
        <td>
          <Cell readOnly value={text.desc.replaceAll("\n\n", " ")} />
        </td>
        <td>
          <Cell readOnly value="The Gifts offered" />
        </td>
      </>
    );
  };

  return (
    <div className="event-editor">
      <header className="event-editor-header">
        <h2>Geneses event text</h2>
        <div className="event-editor-groups" role="tablist">
          {GROUPS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={group === entry.id}
              className={group === entry.id ? "selected" : undefined}
              onClick={() => setGroup(entry.id)}
            >
              {entry.label}
            </button>
          ))}
        </div>
        <input
          className="event-editor-search"
          type="search"
          placeholder="Search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="event-editor-history">
          <button
            type="button"
            onClick={undo}
            disabled={history.current.undo.length === 0}
            title="Undo (⌘Z)"
          >
            Undo
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={history.current.redo.length === 0}
            title="Redo (⇧⌘Z)"
          >
            Redo
          </button>
        </div>
        <span className={`event-editor-save event-editor-save-${save.state}`}>
          {save.state === "saved"
            ? "All changes saved"
            : save.state === "saving"
              ? "Saving…"
              : `Save failed: ${save.message}`}
        </span>
      </header>
      <div className="event-editor-body">
        <div className="event-editor-sheet">
          <table>
            <thead>
              <tr>
                <th>Event</th>
                <th>Title</th>
                <th>Description</th>
                <th>Buttons</th>
                <th>Image</th>
                <th>Caption</th>
                <th>Width</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => {
                const image = rowImage(data, row);
                return (
                  <tr
                    key={row.key}
                    className={row === selected ? "selected" : undefined}
                    onFocusCapture={() => setSelectedKey(row.key)}
                    onMouseDown={() => setSelectedKey(row.key)}
                  >
                    <th scope="row">
                      <span className={`event-editor-kind event-editor-kind-${row.kind}`}>
                        {row.kind === "reconstruction"
                          ? "Reconstruction"
                          : row.kind === "catastrophe"
                            ? "Disaster"
                            : "New era"}
                      </span>
                      <strong>{row.name}</strong>
                      <span className="event-editor-muted">{row.sub}</span>
                    </th>
                    {renderTextCells(row)}
                    <td>
                      <ImageCell
                        image={image}
                        onPick={(picked) => pickImage(row, picked)}
                        onClear={() => edit((next) => setRowImage(next, row, null), row)}
                      />
                    </td>
                    <td>
                      {image ? (
                        <Cell
                          multiline
                          value={image.caption}
                          placeholder="Caption ([text](url) makes a link)"
                          onChange={(value) => setCaption(row, value)}
                        />
                      ) : (
                        <div className="event-editor-muted">—</div>
                      )}
                    </td>
                    <td>
                      <SizeInput image={image} onChange={(width) => setImageWidth(row, width)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Divider
          width={previewWidth}
          onChange={setPreviewWidth}
          onReset={() => {
            localStorage.removeItem(PREVIEW_WIDTH_KEY);
            setPreviewWidthState(savedPreviewWidth());
          }}
        />
        <aside className="event-editor-preview" style={{ width: previewWidth }}>
          {selected ? (
            <>
              <div className="event-editor-preview-head">
                <strong>{selected.name}</strong>{" "}
                <span className="event-editor-muted">{selected.sub}</span>
              </div>
              {selectedImage && (
                <div className="event-editor-width">
                  <label>
                    Image width
                    <input
                      type="range"
                      min={MIN_IMAGE_WIDTH}
                      max={MAX_IMAGE_WIDTH}
                      step={5}
                      value={imageLayout(selectedImage).width}
                      onChange={(event) =>
                        setImageWidth(selected, Number(event.target.value))
                      }
                    />
                  </label>
                  <span>{imageLayout(selectedImage).width}px</span>
                  <button
                    type="button"
                    className="event-editor-link-button"
                    disabled={selectedImage.displayWidth === undefined}
                    onClick={() => setImageWidth(selected, null)}
                    title={`Back to the default (${defaultWidth(selectedImage)}px${
                      imageLayout(selectedImage).side ? `, at most ${SIDE_IMAGE_WIDTH}px beside the text` : ""
                    })`}
                  >
                    Reset
                  </button>
                </div>
              )}
              <PreviewStage event={previewEvent(selected)} />
            </>
          ) : (
            <p className="event-editor-muted">No event matches.</p>
          )}
        </aside>
      </div>
    </div>
  );
}
