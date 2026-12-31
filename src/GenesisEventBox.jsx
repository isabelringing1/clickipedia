// An event's box on the Geneses tab: a Reconstruction's, a catastrophe's or
// a new era's (see eventView in Geneses.jsx), as shown over the board and in
// the event text editor's preview (GenesisEventEditor.jsx).
import { useLayoutEffect, useRef, useState } from "react";
import { imageLayout } from "./genesisImageLayout.js";

// A button's label, with each [text] in it (a Reconstruction's name, as in
// "Start a fire [Fire]") set apart so it shows unbolded.
function labelParts(label) {
  return label.split(/(\[[^\]]*\])/).map((part, index) =>
    /^\[[^\]]*\]$/.test(part) ? (
      <span key={index} className="genesis-event-button-tag">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

// A button's label. When it is too long for one line, its [text] starts a
// line of its own rather than wrapping wherever it falls: it is measured on
// one line each time the box's width changes, with the break taken away.
function ButtonLabel({ label }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const tag = el?.querySelector(".genesis-event-button-tag");
    if (!tag) return undefined;
    const measure = () => {
      el.classList.remove("genesis-event-button-label-split");
      const wrapped =
        tag.getClientRects().length > 1 ||
        tag.getBoundingClientRect().top > el.getBoundingClientRect().top + 2;
      el.classList.toggle("genesis-event-button-label-split", wrapped);
    };
    measure();
    // The game's font can load after the box shows, changing its widths.
    document.fonts?.ready.then(measure);
    const area = el.closest(".genesis-event-buttons") ?? el;
    let width = area.clientWidth;
    const observer = new ResizeObserver(() => {
      if (area.clientWidth === width) return;
      width = area.clientWidth;
      measure();
    });
    observer.observe(area);
    return () => observer.disconnect();
  }, [label]);
  return (
    <span ref={ref} className="genesis-event-button-label">
      {labelParts(label)}
    </span>
  );
}

// A caption's text, with each [text](url) in it made a link.
function captionParts(caption) {
  return caption.split(/(\[[^\]]+\]\([^)]+\))/).map((part, index) => {
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (!link) return part;
    return (
      <a key={index} href={link[2]} target="_blank" rel="noreferrer">
        {link[1]}
      </a>
    );
  });
}

// An event's box over the board: its title, description, image and
// buttons (see eventView). `onAnswer` is given the button's answer.
// How far up an event box over the board must sit so its bottom stays above
// the Population and skill counts under the board: a box taller than the
// board would otherwise hang over them. It never rises past the top of the
// Geneses view.
const EVENT_BOX_MARGIN = 8;

function useLiftOffStatus(boxRef) {
  const [lift, setLift] = useState(0);
  useLayoutEffect(() => {
    const box = boxRef.current;
    const area = box?.parentElement;
    if (!box || !area) return undefined;
    const measure = () => {
      const view = box.closest(".geneses");
      const areaRect = area.getBoundingClientRect();
      const boxHeight = box.offsetHeight;
      const centeredTop = areaRect.top + (areaRect.height - boxHeight) / 2;
      const bottomTop = areaRect.bottom - boxHeight;
      const lowestTop = view
        ? view.getBoundingClientRect().top + EVENT_BOX_MARGIN
        : -Infinity;
      const top = Math.max(Math.min(centeredTop, bottomTop), lowestTop);
      setLift(Math.max(0, centeredTop - top));
    };
    measure();
    // Its image loads after it shows, and makes it taller.
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(area);
    return () => observer.disconnect();
  }, [boxRef]);
  return lift;
}

export default function EventBox({ event, onAnswer }) {
  const boxRef = useRef(null);
  const lift = useLiftOffStatus(boxRef);
  const image = event.image ?? null;
  const layout = image && imageLayout(image);
  const side = layout?.side ?? false;
  const imageWidth = layout?.width;
  const figure = image && (
    // Wikipedia's thumbnail markup, so it is styled as an article's
    // image, but without the link (and its mw-file-description class)
    // that draws the enlarge icon.
    <div className="mw-parser-output genesis-event-image">
      <figure typeof="mw:File/Thumb">
        <span className="genesis-event-image-frame">
          <img
            className="mw-file-element"
            src={layout.src}
            srcSet={layout.src === image.src ? image.srcSet : undefined}
            width={imageWidth}
            height={Math.round((image.height * imageWidth) / image.width)}
            alt=""
            decoding="async"
          />
        </span>
        {image.caption && (
          <figcaption>{captionParts(image.caption)}</figcaption>
        )}
      </figure>
    </div>
  );
  const desc = (
    <div className="genesis-result genesis-event-desc">
      {/* A blank line in the description starts a new paragraph. */}
      {String(event.desc)
        .split("\n\n")
        .map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
    </div>
  );
  const buttons = (
    <div
      className={`genesis-event-buttons${
        event.gifts ? " genesis-gift-buttons" : ""
      }${event.reconstruction ? " genesis-reconstruction-buttons" : ""}`}
    >
      {event.buttons.map((button) => (
        <button
          key={button.key}
          className={`topic-auto-buy think-button genesis-event-button${
            button.tone ? ` genesis-event-button-${button.tone}` : ""
          }`}
          type="button"
          disabled={button.disabled}
          onClick={() => onAnswer(button.answer)}
        >
          <ButtonLabel label={button.label} />
          {button.detail && (
            <span className="genesis-event-button-detail">
              {button.detail}
            </span>
          )}
        </button>
      ))}
    </div>
  );
  return (
    <div
      ref={boxRef}
      className={`genesis-box genesis-result-box genesis-event-box${
        side ? " side-image" : ""
      }${event.gifts ? " genesis-gift-event" : ""}`}
      style={{
        ...(lift > 0
          ? { transform: `translate(-50%, calc(-50% - ${lift}px))` }
          : {}),
        ...(imageWidth ? { "--genesis-image-width": `${imageWidth}px` } : {}),
      }}
    >
      <h2 className="genesis-title">
        {event.title}
        {event.newEra && <span className="genesis-new"> New!</span>}
      </h2>
      {/* An image stands in a column right of the description, as in an
          article; a strip goes under it. */}
      <div className="genesis-event-body">
        {side && figure}
        {/* With an image beside it, the buttons stand under the
            description, in its column, rather than under both. */}
        {side ? (
          <div className="genesis-event-main">
            {desc}
            {buttons}
          </div>
        ) : (
          desc
        )}
        {!side && figure}
      </div>
      {!side && buttons}
    </div>
  );
}
