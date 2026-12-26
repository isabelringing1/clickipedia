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
    const images = item.images ?? [
      { src: item.src, alt: item.alt ?? "" },
    ];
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

function VitalArticleSequence({ label, items, onComplete }) {
  const [visibleCount, setVisibleCount] = useState(0);
  const buttonRef = useRef(null);
  const article = VITAL_ARTICLES.find((entry) => entry.label === label);

  useEffect(() => {
    buttonRef.current?.focus();
  }, []);

  const advance = () => {
    if (visibleCount < items.length) {
      setVisibleCount((count) => count + 1);
      return;
    }
    onComplete();
  };

  return createPortal(
    <div
      className="vital-sequence-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`${label} understanding sequence`}
    >
      <div className="vital-sequence-collage" aria-live="polite">
        {items.slice(0, visibleCount).map((item, index) => (
          <SequenceItem item={item} index={index} key={item.id ?? index} />
        ))}
      </div>
      {/* The Epiphany's image and name, clustered in the middle above the
          Understand button. */}
      <div className="vital-sequence-center">
        {article?.icon && (
          <img
            className="vital-sequence-icon"
            src={article.icon}
            alt=""
          />
        )}
        <div className="vital-sequence-title">{label}</div>
        <button
          className="vital-sequence-understand"
          type="button"
          onClick={advance}
          ref={buttonRef}
        >
          Understand
        </button>
      </div>
    </div>,
    document.body,
  );
}

export default VitalArticleSequence;

