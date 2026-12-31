import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { QUOTE_WIDTH_SCALE } from "./sequenceItems.js";
import { VITAL_ARTICLES } from "./vitalArticleList.js";

function SequenceInline({ content }) {
  const parts = typeof content === "string" ? [{ text: content }] : content;
  return parts?.map((part, index) => {
    const className =
      part.style === "link"
        ? "vital-sequence-link"
        : part.style === "emphasis"
          ? "vital-sequence-emphasis"
          : part.style === "strong"
            ? "vital-sequence-strong"
            : undefined;
    return (
      <span className={className} key={`${index}-${part.text}`}>
        {part.text}
      </span>
    );
  });
}

export function SequenceItem({
  item,
  index,
  className,
  style: styleOverride,
  ...domProps
}) {
  const style = {
    ...item.layout,
    "--sequence-rotation": item.layout?.rotate ?? "0deg",
    zIndex: index + 1,
    ...styleOverride,
  };
  const extraClass = className ? ` ${className}` : "";
  delete style.rotate;

  if (item.type === "image") {
    const images = item.images ?? [{ src: item.src, alt: item.alt ?? "" }];
    return (
      <figure
        className={`vital-sequence-item vital-sequence-figure${extraClass}`}
        style={style}
        {...domProps}
      >
        <div
          className={`vital-sequence-image-frame${
            images.length > 1 ? " multiple" : ""
          }`}
        >
          {images.map((image) => (
            <img src={image.src} alt={image.alt ?? ""} key={image.src} />
          ))}
        </div>
        <figcaption>
          <SequenceInline content={item.caption} />
        </figcaption>
      </figure>
    );
  }

  const quoteStyle = style.width
    ? { ...style, width: `calc(${style.width} * ${QUOTE_WIDTH_SCALE})` }
    : style;

  return (
    <blockquote
      className={`vital-sequence-item vital-sequence-quote${extraClass}`}
      style={quoteStyle}
      {...domProps}
    >
      {(item.paragraphs ?? []).map((paragraph, paragraphIndex) => (
        <p key={paragraphIndex}>
          <SequenceInline content={paragraph} />
        </p>
      ))}
    </blockquote>
  );
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function VitalArticleSequence({ label, items, onComplete }) {
  const [visibleCount, setVisibleCount] = useState(0);
  // Where the player has dragged each panel, keyed by item index, and the
  // panels' stacking order from bottom to top: a panel goes on top when it
  // appears and again when the player grabs it.
  const [offsets, setOffsets] = useState({});
  const [stack, setStack] = useState([]);
  // "playing" while panels appear, then the ending: "absorbing" (panels
  // pulled into the icon, which glows brighter with each) and "leaving"
  // (the screen fades back to the game as the icon heads for its slot).
  const [phase, setPhase] = useState("playing");
  const dragRef = useRef(null);
  const buttonRef = useRef(null);
  const collageRef = useRef(null);
  const centerRef = useRef(null);
  const iconRef = useRef(null);
  const unmountedRef = useRef(false);
  const article = VITAL_ARTICLES.find((entry) => entry.label === label);

  useEffect(() => {
    buttonRef.current?.focus();
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
    };
  }, []);

  const playEnding = async () => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      onComplete({ landed: false });
      return;
    }
    const alive = () => !unmountedRef.current;

    // Every panel shrinks into the middle of the icon, a few at a time, and
    // the icon glows a little brighter as each one lands in it.
    setPhase("absorbing");
    let absorbed = 0;
    const powerUp = () => {
      absorbed += 1;
      iconRef.current?.style.setProperty(
        "--glow",
        String(absorbed / panels.length),
      );
    };
    const target = (
      iconRef.current ?? centerRef.current
    ).getBoundingClientRect();
    const targetX = target.left + target.width / 2;
    const targetY = target.top + target.height / 2;
    const panels = [...(collageRef.current?.children ?? [])];
    const stagger = Math.min(45, 400 / Math.max(1, panels.length));
    await Promise.all(
      panels.map((panel, index) => {
        const rect = panel.getBoundingClientRect();
        const computed = getComputedStyle(panel);
        const [x = 0, y = 0] =
          computed.translate === "none"
            ? []
            : computed.translate.split(" ").map(parseFloat);
        const dx = targetX - (rect.left + rect.width / 2);
        const dy = targetY - (rect.top + rect.height / 2);
        return panel
          .animate(
            [
              { translate: `${x}px ${y}px`, scale: computed.scale, opacity: 1 },
              { opacity: 1, offset: 0.8 },
              {
                translate: `${x + dx}px ${y + dy}px`,
                scale: "0.04",
                opacity: 0,
              },
            ],
            {
              duration: 550,
              delay: index * stagger,
              easing: "cubic-bezier(0.55, 0, 0.85, 0.35)",
              fill: "forwards",
            },
          )
          .finished.then(powerUp);
      }),
    );
    if (!alive()) return;

    // A beat at full glow.
    await wait(300);
    if (!alive()) return;

    // Then at once the name, button and white screen fade, the glow dies
    // down, and the icon drops into its slot on the diagram, if the diagram is on
    // screen; App fills the slot as it lands.
    setPhase("leaving");
    iconRef.current?.style.setProperty("--glow", "0");
    const icon = iconRef.current;
    const slot = document
      .querySelector(`[data-vital-slot="${CSS.escape(label)}"] circle`)
      ?.getBoundingClientRect();
    const onScreen =
      slot &&
      slot.width > 0 &&
      slot.bottom > 0 &&
      slot.right > 0 &&
      slot.top < window.innerHeight &&
      slot.left < window.innerWidth;
    if (!icon || !onScreen) {
      await wait(450);
      if (alive()) onComplete({ landed: false });
      return;
    }
    const from = icon.getBoundingClientRect();
    const dx = slot.left + slot.width / 2 - (from.left + from.width / 2);
    const dy = slot.top + slot.height / 2 - (from.top + from.height / 2);
    // It draws back and swells a little, then dives, gathering speed all
    // the way into the slot.
    const end = slot.width / from.width;
    await icon.animate(
      [
        { transform: "translate(0, 0) scale(1)", easing: "ease-out" },
        {
          transform: `translate(${-dx * 0.06}px, ${-dy * 0.06}px) scale(1.08)`,
          offset: 0.25,
          easing: "cubic-bezier(0.75, 0, 1, 0.6)",
        },
        { transform: `translate(${dx}px, ${dy}px) scale(${end})` },
      ],
      { duration: 560, fill: "forwards" },
    ).finished;
    if (!alive()) return;
    onComplete({ landed: true });
  };

  const advance = () => {
    if (phase !== "playing") {
      return;
    }
    if (visibleCount < items.length) {
      setStack((order) => [...order, visibleCount]);
      setVisibleCount((count) => count + 1);
      return;
    }
    playEnding();
  };

  const startDrag = (event, index) => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const start = offsets[index] ?? { x: 0, y: 0 };
    dragRef.current = {
      index,
      pointerId: event.pointerId,
      startX: event.clientX - start.x,
      startY: event.clientY - start.y,
    };
    setStack((order) => [...order.filter((i) => i !== index), index]);
  };

  const moveDrag = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    setOffsets((current) => ({
      ...current,
      [drag.index]: {
        x: event.clientX - drag.startX,
        y: event.clientY - drag.startY,
      },
    }));
  };

  const endDrag = (event) => {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
    }
  };

  return createPortal(
    <div
      className={`vital-sequence-overlay vital-sequence-${phase}`}
      role="dialog"
      aria-modal="true"
      aria-label={`${label} understanding sequence`}
    >
      <div
        className="vital-sequence-collage"
        aria-live="polite"
        ref={collageRef}
      >
        {items.slice(0, visibleCount).map((item, index) => {
          const offset = offsets[index];
          const stackAt = stack.indexOf(index);
          return (
            <SequenceItem
              item={item}
              index={index}
              key={item.id ?? index}
              className={
                phase === "playing" ? "vital-sequence-draggable" : undefined
              }
              style={{
                ...(offset && { translate: `${offset.x}px ${offset.y}px` }),
                ...(stackAt >= 0 && { zIndex: stackAt + 1 }),
              }}
              onPointerDown={(event) => startDrag(event, index)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onDragStart={(event) => event.preventDefault()}
            />
          );
        })}
      </div>
      {/* The Epiphany's image and name, clustered in the middle above the
          Understand button. */}
      <div className="vital-sequence-center" ref={centerRef}>
        {article?.icon && (
          <span className="vital-sequence-icon-wrap" ref={iconRef}>
            <img className="vital-sequence-icon" src={article.icon} alt="" />
          </span>
        )}
        <div className="vital-sequence-title">{label}</div>
        <button
          className="vital-sequence-understand"
          type="button"
          onClick={advance}
          ref={buttonRef}
          tabIndex={phase === "playing" ? undefined : -1}
        >
          Understand
        </button>
      </div>
    </div>,
    document.body,
  );
}

export default VitalArticleSequence;
