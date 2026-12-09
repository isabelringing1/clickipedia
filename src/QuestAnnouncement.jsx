import { useEffect } from "react";
import { createPortal } from "react-dom";
import { formatNumber } from "./format.js";
import { RANDOM_QUEST_TIME_LIMIT_MS } from "./game/quests.js";

// Full-screen announcement of a new quest. Clicking anywhere (or pressing
// Escape or Enter) dismisses it, which starts the quest's clock.
function QuestAnnouncement({ id, entry, onDismiss }) {
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape" || event.key === "Enter") {
        event.preventDefault();
        onDismiss(id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [id, onDismiss]);

  const minutes = Math.round(RANDOM_QUEST_TIME_LIMIT_MS / 60000);
  return createPortal(
    <div
      className="quest-announcement-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quest-announcement-title"
      onClick={() => onDismiss(id)}
    >
      <div className="quest quest-announcement">
        <div className="quest-highlight" id="quest-announcement-title">
          New Quest!
        </div>
        <div className="quest-announcement-desc">{entry.quest.desc}</div>
        <div className="quest-text">
          Reward: {formatNumber(entry.reward ?? entry.quest.reward)} Knowledge
        </div>
        <div className="quest-text quest-timer">
          Time limit: {minutes} minutes
        </div>
      </div>
      <div className="quest-announcement-hint">Click anywhere to begin</div>
    </div>,
    document.body,
  );
}

export default QuestAnnouncement;
