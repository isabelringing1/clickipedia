import { useRef, useState } from "react";

import { resolveSequenceImage } from "../sequenceItems.js";
import { plainText } from "./markup.js";

function chipThumbnail(item) {
  const src = item.images?.[0]?.src ?? item.src;
  return src ? resolveSequenceImage(src) : null;
}

function chipText(item) {
  if (item.type === "image") {
    return plainText(item.caption) || item.alt || item.id;
  }
  return plainText(item.paragraphs?.[0]) || item.id;
}

function Timeline({
  items,
  step,
  selectedKey,
  playing,
  onStep,
  onTogglePlay,
  onSelectChip,
  onReorder,
  children,
}) {
  const trackRef = useRef(null);
  const dragFrom = useRef(null);
  const [dropIndex, setDropIndex] = useState(null);
  const count = items.length;
  const fraction = (value) => (count ? (value / count) * 100 : 0);

  const stepAt = (clientX) => {
    const rect = trackRef.current.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return Math.round(ratio * count);
  };

  const startScrub = (event) => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    onStep(stepAt(event.clientX));
    const move = (moveEvent) => onStep(stepAt(moveEvent.clientX));
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const dragOver = (event, index) => {
    if (dragFrom.current === null) {
      return;
    }
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    setDropIndex(event.clientX < rect.left + rect.width / 2 ? index : index + 1);
  };

  const drop = (event) => {
    event.preventDefault();
    const from = dragFrom.current;
    if (from !== null && dropIndex !== null) {
      onReorder(from, dropIndex > from ? dropIndex - 1 : dropIndex);
    }
    dragFrom.current = null;
    setDropIndex(null);
  };

  return (
    <div className="timeline">
      <div className="timeline-bar">
        <button type="button" onClick={() => onStep(0)} title="Back to the start">
          ⏮
        </button>
        <button type="button" onClick={() => onStep(step - 1)} title="Previous click ([)">
          ◀
        </button>
        <button
          type="button"
          className="timeline-play"
          onClick={onTogglePlay}
          title="Play through the clicks (space)"
        >
          {playing ? "❚❚ Pause" : "▶ Play"}
        </button>
        <button type="button" onClick={() => onStep(step + 1)} title="Next click (])">
          ▶
        </button>
        <button type="button" onClick={() => onStep(count)} title="Jump to the end">
          ⏭
        </button>
        <span className="timeline-step">
          Click {step} of {count}
        </span>
        <span className="timeline-spacer" />
        {children}
      </div>
      <div className="timeline-body">
        <div className="timeline-track" ref={trackRef}>
          <div className="timeline-ruler" onPointerDown={startScrub}>
            {Array.from({ length: count + 1 }, (_, value) => (
              <span
                key={value}
                className="timeline-tick"
                style={{ left: `${fraction(value)}%` }}
              >
                {value}
              </span>
            ))}
          </div>
          <div className="timeline-chips" onDragLeave={() => setDropIndex(null)}>
            {items.map((item, index) => {
              const thumbnail = item.type === "image" ? chipThumbnail(item) : null;
              return (
                <button
                  type="button"
                  key={item.__key}
                  className={[
                    "timeline-chip",
                    index < step ? "shown" : "hidden",
                    item.__key === selectedKey && "selected",
                    dropIndex === index && "drop-before",
                    dropIndex === index + 1 && index === count - 1 && "drop-after",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  draggable
                  onDragStart={(event) => {
                    dragFrom.current = index;
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData("text/plain", item.id);
                  }}
                  onDragOver={(event) => dragOver(event, index)}
                  onDrop={drop}
                  onDragEnd={() => {
                    dragFrom.current = null;
                    setDropIndex(null);
                  }}
                  onClick={() => onSelectChip(item.__key, index)}
                  title={`${index + 1}. ${item.id} (drag to reorder)`}
                >
                  <span className="chip-number">{index + 1}</span>
                  {thumbnail ? (
                    <img className="chip-thumb" src={thumbnail} alt="" draggable={false} />
                  ) : (
                    <span className="chip-thumb chip-quote">¶</span>
                  )}
                  <span className="chip-text">{chipText(item)}</span>
                </button>
              );
            })}
          </div>
          <div
            className="timeline-playhead"
            style={{ left: `${fraction(step)}%` }}
            onPointerDown={startScrub}
          />
        </div>
      </div>
    </div>
  );
}

export default Timeline;
