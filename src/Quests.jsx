import { memo, useEffect, useMemo, useState } from "react";
import { cooldownText, formatNumber } from "./format.js";
import {
  isUnclaimedQuest,
  MAX_QUEST_DIFFICULTY,
} from "./game/quests.js";

// A quest whose card is done: completed and claimed.
function isFinished(entry) {
  return entry.complete && !isUnclaimedQuest(entry);
}

// Time left on a timed quest, ticking down each second.
export function QuestTimer({ expiresAt }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const minutes = Math.floor(seconds / 60);
  return (
    <div className={`quest-text quest-timer${seconds <= 15 ? " urgent" : ""}`}>
      Time left: {minutes}:{String(seconds % 60).padStart(2, "0")}
    </div>
  );
}

// The gray bar behind a cooling-down Start button: it starts at the share of
// the cooldown still to go and shrinks to nothing by `readyAt`, as one CSS
// animation. Its start is fixed when it mounts, so ticks don't disturb it.
function CooldownBar({ readyAt, cooldownMs }) {
  const [style] = useState(() => {
    const left = Math.max(0, readyAt - Date.now());
    const share = cooldownMs > 0 ? Math.min(1, left / cooldownMs) : 1;
    return { "--cooldown-from": `${share * 100}%`, animationDuration: `${left}ms` };
  });
  return <span className="quest-start-cooldown" aria-hidden="true" style={style} />;
}

// "Quest Ready" / "Event Ready" (click to start). Until `readyAt` it counts
// down, with a gray bar behind the text draining away over the `cooldownMs`
// cooldown; dimmed with `lockedText` while `locked`.
export function StartButton({
  kind,
  readyAt,
  cooldownMs = 0,
  onStart,
  locked = false,
  lockedText,
}) {
  const [now, setNow] = useState(() => Date.now());
  const waiting = readyAt > now;
  useEffect(() => {
    if (!(readyAt > Date.now())) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [readyAt]);
  const label = waiting
    ? `Next ${kind} in ${cooldownText(readyAt - now)}`
    : locked
      ? lockedText
      : `${kind} Ready`;
  const ready = !waiting && !locked;
  const bar = waiting && (
    <CooldownBar key={readyAt} readyAt={readyAt} cooldownMs={cooldownMs} />
  );
  return (
    <button
      type="button"
      className={`quest-start ${kind.toLowerCase()}-start${waiting ? " cooling-down" : ""}`}
      disabled={waiting || locked}
      onClick={onStart}
    >
      {bar}
      <span className="quest-start-title">{label}</span>
      {ready && <span className="quest-start-subtitle">Click to start</span>}
    </button>
  );
}

const DIFFICULTY_NAMES = { 1: "Easy", 2: "Medium", 3: "Hard" };

// A quest's difficulty as filled stars in the card's top right corner: none
// for an easy quest, one for medium, two for hard.
export function QuestDifficulty({ difficulty }) {
  const level = Math.max(1, Math.min(MAX_QUEST_DIFFICULTY, difficulty));
  const stars = level - 1;
  if (stars === 0) return null;
  const label = `Difficulty: ${DIFFICULTY_NAMES[level] ?? level}`;
  return (
    <div
      className="quest-difficulty"
      role="img"
      aria-label={label}
      title={label}
    >
      {"★".repeat(stars)}
    </div>
  );
}

function Quests({ start = null, onClaim, ...props }) {
  // An intro quest that lapsed stays in the save (so it is not offered again)
  // but is gone from the panel, like any other lapsed quest.
  const quests = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(props.quests).filter(([, entry]) => !entry.expired),
      ),
    [props.quests],
  );

  // A claimed quest's card is gone at once.
  const renderedQuests = Object.keys(quests).filter(
    (id) => !isFinished(quests[id]),
  );
  const displayedQuests = renderedQuests.slice(0, 2);
  // The button takes the quest card's place once the last card is gone.
  const showStart = start && renderedQuests.length === 0;
  if (renderedQuests.length === 0 && !showStart) {
    return null;
  }

  return (
    <section className="menu-panel quests-panel">
      <div className="quests">
        {displayedQuests.map((id) => {
          const entry = quests[id];
          const reward =
            entry.quest.rewardLabel ??
            `${formatNumber(entry.reward ?? entry.quest.reward)} Knowledge`;
          return (
            <div
              className={`quest${entry.complete ? " claimable" : ""}`}
              key={id}
            >
              <div className="quest-text">
                <div className="quest-highlight quest-text">
                  {entry.complete ? "Quest Complete!" : "New Quest!"}
                </div>{" "}
                <div
                  className={`quest-text${entry.complete ? " quest-done-desc" : ""}`}
                >
                  {entry.quest.desc}
                </div>
                {entry.quest.difficulty && (
                  <QuestDifficulty difficulty={entry.quest.difficulty} />
                )}
              </div>
              {entry.complete ? (
                <button
                  type="button"
                  className="timeline-buy quest-claim"
                  onClick={() => onClaim?.(id)}
                >
                  Claim ({reward})
                </button>
              ) : (
                <>
                  <div className="quest-text">Reward: {reward}</div>
                  {typeof entry.expiresAt === "number" && (
                    <QuestTimer expiresAt={entry.expiresAt} />
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
      {showStart && (
        <StartButton
          kind="Quest"
          readyAt={start.readyAt}
          cooldownMs={start.cooldownMs}
          onStart={start.onStart}
          locked={start.locked}
          lockedText="Open more articles for new quests"
        />
      )}
    </section>
  );
}

export default memo(Quests);
