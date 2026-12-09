import { memo, useEffect, useRef, useState } from "react";
import { formatNumber } from "./format.js";

// Time left on a timed quest, ticking down each second.
function QuestTimer({ expiresAt }) {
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

function Quests(props) {
  const { quests } = props;

  const openQuests = Object.keys(quests).filter((id) => !quests[id].complete);
  const [visibleQuests, setVisibleQuests] = useState(openQuests);
  const previousCompletion = useRef(
    Object.fromEntries(
      Object.entries(quests).map(([id, entry]) => [id, entry.complete]),
    ),
  );
  const removalTimers = useRef(new Map());

  useEffect(() => {
    const newlyCompleted = Object.entries(quests)
      .filter(
        ([id, entry]) =>
          entry.complete && previousCompletion.current[id] === false,
      )
      .map(([id]) => id);
    previousCompletion.current = Object.fromEntries(
      Object.entries(quests).map(([id, entry]) => [id, entry.complete]),
    );
    setVisibleQuests((current) => {
      const next = current.filter((id) => quests[id]);
      const currentlyOpen = Object.keys(quests).filter(
        (id) => !quests[id].complete,
      );
      for (const id of [...currentlyOpen, ...newlyCompleted]) {
        if (!next.includes(id)) next.push(id);
      }
      return next;
    });
    for (const id of newlyCompleted) {
      if (removalTimers.current.has(id)) continue;
      const timer = setTimeout(() => {
        removalTimers.current.delete(id);
        setVisibleQuests((current) =>
          current.filter((questId) => questId !== id),
        );
      }, 1000);
      removalTimers.current.set(id, timer);
    }
  }, [quests]);

  useEffect(
    () => () => {
      for (const timer of removalTimers.current.values()) {
        clearTimeout(timer);
      }
    },
    [],
  );

  // visibleQuests is pruned in an effect, which runs after render, so it can
  // still hold ids of quests that were just removed (e.g. expired timed quests).
  const renderedQuests = visibleQuests.filter((id) => quests[id]);
  for (const id of openQuests) {
    if (!renderedQuests.includes(id)) renderedQuests.push(id);
  }
  const displayedQuests = renderedQuests.slice(0, 2);
  if (renderedQuests.length === 0) {
    return null;
  }

  return (
    <section className="menu-panel quests-panel">
      <h2>Quests</h2>
      <div className="quests">
        {displayedQuests.map((id) => {
          const entry = quests[id];
          return (
            <div
              className={`quest${entry.complete ? " completing" : ""}`}
              key={id}
            >
              <div className="quest-text">
                <div className="quest-highlight quest-text">New Quest!</div>{" "}
                <div className="quest-text">
                  {entry.quest.desc}
                </div>
              </div>
              <div className="quest-text">
                Reward:{" "}
                {entry.quest.rewardLabel ??
                  `${formatNumber(entry.reward ?? entry.quest.reward)} Knowledge`}
              </div>
              {typeof entry.expiresAt === "number" && !entry.complete && (
                <QuestTimer expiresAt={entry.expiresAt} />
              )}
              {entry.complete && (
                <div className="quest-complete-check" aria-hidden="true">
                  <span className="quest-complete-mark"></span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default memo(Quests);
