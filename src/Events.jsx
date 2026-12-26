import { memo } from "react";
import { eventDescription } from "./game/events.js";
import { QuestTimer, StartButton } from "./Quests";
import SmoothNumber from "./SmoothNumber.jsx";

// Under the Quests: the running event, a purple card that counts down its
// two minutes, or else the Start Event button.
function Events({ running, start = null }) {
  if (!running && !start) return null;
  return (
    <section className="menu-panel events-panel">
      {start && (
        <StartButton
          kind="Event"
          readyAt={start.readyAt}
          cooldownMs={start.cooldownMs}
          onStart={start.onStart}
        />
      )}
      {running && (
        <div className="quest event">
          <div className="quest-text">
            <div className="quest-highlight event-highlight quest-text">
              New Event!
            </div>
            <div className="quest-text">
              {eventDescription(running.event, running.reward)}
            </div>
          </div>
          {running.earned > 0 && (
            <div className="quest-text">
              Earned: <SmoothNumber value={running.earned} /> Reasoning
            </div>
          )}
          <QuestTimer key={running.expiresAt} expiresAt={running.expiresAt} />
        </div>
      )}
    </section>
  );
}

export default memo(Events);
