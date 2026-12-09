import { useState } from "react";

import { resolveSequenceImage } from "../sequenceItems.js";
import {
  formatDegrees,
  formatPercent,
  horizontalAnchor,
  percent,
  verticalAnchor,
} from "./layout.js";
import {
  parseInline,
  parseParagraphs,
  serializeInline,
  serializeParagraphs,
} from "./markup.js";

function MarkupField({ label, initial, rows, onChange }) {
  const [draft, setDraft] = useState(initial);
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <textarea
        rows={rows}
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          onChange(event.target.value);
        }}
      />
    </label>
  );
}

function NumberInput({ value, step = 0.5, unit, onChange }) {
  return (
    <span className="number-input">
      <input
        type="number"
        step={step}
        value={Number.isFinite(value) ? value : ""}
        onChange={(event) => {
          const next = parseFloat(event.target.value);
          if (Number.isFinite(next)) {
            onChange(next);
          }
        }}
      />
      <span className="unit">{unit}</span>
    </span>
  );
}

function Segmented({ value, options, onChange }) {
  return (
    <span className="segmented">
      {options.map((option) => (
        <button
          type="button"
          key={option}
          className={option === value ? "active" : ""}
          onClick={() => onChange(option)}
        >
          {option}
        </button>
      ))}
    </span>
  );
}

function imagesOf(item) {
  return item.images ?? [{ src: item.src ?? "", alt: item.alt ?? "" }];
}

function withImages(item, images) {
  const rest = { ...item };
  delete rest.images;
  delete rest.src;
  delete rest.alt;
  if (images.length === 1) {
    return { ...rest, src: images[0].src, alt: images[0].alt };
  }
  return { ...rest, images };
}

function Inspector({
  item,
  index,
  count,
  imageOptions,
  onChange,
  onLayout,
  onAnchor,
  onMove,
  onDuplicate,
  onDelete,
}) {
  const layout = item.layout ?? {};
  const h = horizontalAnchor(layout);
  const v = verticalAnchor(layout);
  const tag = (field) => `${item.__key}:${field}`;
  const images = item.type === "image" ? imagesOf(item) : [];

  const setImages = (next, field) => onChange((current) => withImages(current, next), tag(field));

  return (
    <div className="inspector">
      <div className="inspector-head">
        <span className={`type-badge ${item.type}`}>{item.type}</span>
        <span className="inspector-index">
          Click {index + 1} of {count}
        </span>
      </div>

      <label className="field">
        <span className="field-label">Id</span>
        <input
          type="text"
          value={item.id}
          onChange={(event) =>
            onChange((current) => ({ ...current, id: event.target.value }), tag("id"))
          }
        />
      </label>

      <div className="inspector-actions">
        <button type="button" disabled={index === 0} onClick={() => onMove(-1)}>
          ← Earlier
        </button>
        <button type="button" disabled={index === count - 1} onClick={() => onMove(1)}>
          Later →
        </button>
        <button type="button" onClick={onDuplicate}>
          Duplicate
        </button>
        <button type="button" className="danger" onClick={onDelete}>
          Delete
        </button>
      </div>

      <section className="inspector-section">
        <h3>Position</h3>
        <div className="layout-row">
          <Segmented value={v} options={["top", "bottom"]} onChange={(to) => onAnchor("v", to)} />
          <NumberInput
            value={percent(layout[v])}
            unit="%"
            onChange={(next) => onLayout({ [v]: formatPercent(next) }, tag(v))}
          />
        </div>
        <div className="layout-row">
          <Segmented value={h} options={["left", "right"]} onChange={(to) => onAnchor("h", to)} />
          <NumberInput
            value={percent(layout[h])}
            unit="%"
            onChange={(next) => onLayout({ [h]: formatPercent(next) }, tag(h))}
          />
        </div>
        <div className="layout-row">
          <span className="layout-label">width</span>
          <NumberInput
            value={percent(layout.width, NaN)}
            unit="%"
            onChange={(next) => onLayout({ width: formatPercent(next) }, tag("width"))}
          />
        </div>
        <div className="layout-row">
          <span className="layout-label" title="Saved with the item; the game does not draw rotation yet">
            rotate
          </span>
          <NumberInput
            value={percent(layout.rotate, 0)}
            step={0.1}
            unit="deg"
            onChange={(next) => onLayout({ rotate: formatDegrees(next) }, tag("rotate"))}
          />
        </div>
        <p className="hint">
          Drag on the preview to move, drag the blue handle to resize. Arrow keys nudge
          0.5% (shift: 2%).
        </p>
      </section>

      <section className="inspector-section">
        <h3>Content</h3>
        {item.type === "quote" ? (
          <MarkupField
            label="Quote"
            rows={10}
            initial={serializeParagraphs(item.paragraphs)}
            onChange={(text) =>
              onChange(
                (current) => ({ ...current, paragraphs: parseParagraphs(text) }),
                tag("paragraphs"),
              )
            }
          />
        ) : (
          <>
            {images.map((image, imageIndex) => (
              <div className="image-row" key={imageIndex}>
                {image.src ? (
                  <img className="image-thumb" src={resolveSequenceImage(image.src)} alt="" />
                ) : (
                  <span className="image-thumb empty" />
                )}
                <div className="image-fields">
                  <input
                    type="text"
                    list="sequence-image-options"
                    placeholder="vital-sequences/…"
                    value={image.src}
                    onChange={(event) =>
                      setImages(
                        images.map((other, i) =>
                          i === imageIndex ? { ...other, src: event.target.value } : other,
                        ),
                        `src-${imageIndex}`,
                      )
                    }
                  />
                  <input
                    type="text"
                    placeholder="Alt text"
                    value={image.alt ?? ""}
                    onChange={(event) =>
                      setImages(
                        images.map((other, i) =>
                          i === imageIndex ? { ...other, alt: event.target.value } : other,
                        ),
                        `alt-${imageIndex}`,
                      )
                    }
                  />
                </div>
                {images.length > 1 && (
                  <button
                    type="button"
                    className="icon-button"
                    title="Remove this image"
                    onClick={() =>
                      setImages(images.filter((_, i) => i !== imageIndex), "images")
                    }
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
            <button
              type="button"
              className="add-image"
              onClick={() => setImages([...images, { src: "", alt: "" }], "images")}
            >
              + Stack another image
            </button>
            <datalist id="sequence-image-options">
              {imageOptions.map((option) => (
                <option value={option} key={option} />
              ))}
            </datalist>
            <MarkupField
              label="Caption"
              rows={5}
              initial={serializeInline(item.caption)}
              onChange={(text) =>
                onChange(
                  (current) => ({ ...current, caption: parseInline(text.trim()) }),
                  tag("caption"),
                )
              }
            />
          </>
        )}
        <p className="hint">
          <code>[[link]]</code> <code>**bold**</code> <code>*italic*</code>
          {item.type === "quote" && " · blank line between paragraphs"}
        </p>
      </section>
    </div>
  );
}

export default Inspector;
