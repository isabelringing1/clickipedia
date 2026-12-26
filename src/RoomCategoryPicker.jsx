import { useState } from "react";
import { createPortal } from "react-dom";
import topicCatalog from "../topic-catalog.json";
import {
  ARTICLES_PER_CURRENCY,
  categoryCurrency,
} from "./game/categoryChoices.js";
import { categoryOutput } from "./game/categoryLevels.js";
import { formatTopic } from "./util.js";

const LABEL_BY_ID = new Map(
  topicCatalog.topics.map((topic) => [topic.id, topic.label.replace(/\*$/, "")]),
);

function LockIcon() {
  return (
    <span className="topic-lock-icon" aria-hidden="true">
      <svg viewBox="0 0 16 16" focusable="false">
        <path
          d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2M3 7.5h10v7H3z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        />
      </svg>
    </span>
  );
}

// Full-screen choice of which locked category a new room unlocks. It cannot
// be dismissed: the room has no category until one is picked.
function RoomCategoryPicker({ room, purchasedItems, onPick }) {
  const [picking, setPicking] = useState(null);
  if (!room?.choices) return null;
  const pick = async (category) => {
    if (picking) return;
    setPicking(category);
    try {
      await onPick(room.id, category);
    } finally {
      setPicking(null);
    }
  };
  return createPortal(
    <div className="info-container passageway-overlay room-picker-overlay">
      <div
        className="info-div passageway-info room-picker"
        role="dialog"
        aria-modal="true"
        aria-labelledby="room-picker-title"
      >
        <h2 id="room-picker-title">Pick a room to unlock</h2>
        <div className="room-picker-options">
          {room.choices.map(({ category, title }) => {
            const currency = categoryCurrency(category);
            return (
              <button
                key={category}
                className="room-picker-option"
                type="button"
                disabled={picking !== null}
                onClick={() => pick(category)}
              >
                <span className="room-picker-name">
                  <LockIcon />
                  {LABEL_BY_ID.get(category) ?? category} room
                </span>
                <span className="room-picker-detail">
                  Starting article: <em>{formatTopic(title)}</em>
                </span>
                {currency && (
                  <span
                    className="room-picker-currency"
                    style={{ background: currency.color }}
                  >
                    +{categoryOutput(currency.id, purchasedItems)} {currency.name} every {ARTICLES_PER_CURRENCY} articles
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default RoomCategoryPicker;
