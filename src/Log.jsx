import { Fragment, memo, useState } from "react";
import { createPortal } from "react-dom";
import { formatTopic } from "./util.js";

// Shows the recent history, newest first. The history is bounded, so this
// lists the latest articles rather than everything ever opened; the starting
// article is always available at the bottom.
function Log(props) {
  const [reopenedTooltip, setReopenedTooltip] = useState(null);
  const {
    history,
    historyDroppedCount,
    showAutos,
    rootEntry,
    resurfaceArticle,
  } = props;
  const alertsByArticle = new Map();
  let precedingArticleSeq = rootEntry.seq;
  for (const entry of history) {
    if (entry.kind === "article") {
      precedingArticleSeq = entry.seq;
    } else if (entry.kind === "quest" || entry.kind === "door") {
      const articleSeq = entry.articleSeq ?? precedingArticleSeq;
      const alerts = alertsByArticle.get(articleSeq) ?? [];
      alerts.push(entry);
      alertsByArticle.set(articleSeq, alerts);
    }
  }
  const visibleHistory = history.filter(
    (entry) =>
      entry.kind === "reopen" ||
      (entry.kind === "article" &&
        (showAutos ||
          entry.source !== "auto" ||
          alertsByArticle.has(entry.seq))),
  );
  const showReopenedTooltip = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setReopenedTooltip({
      x: Math.max(8, Math.min(rect.left, window.innerWidth - 210)),
      y: rect.bottom + 5,
    });
  };
  return (
    <>
      <div id="log">
      {[rootEntry, ...visibleHistory].reverse().map((entry) => {
        const isAuto = entry.source === "auto";
        const articleSeq =
          entry.kind === "reopen" ? entry.articleSeq : entry.seq;
        const alerts =
          entry.kind === "article"
            ? (alertsByArticle.get(entry.seq) ?? [])
            : [];
        const isReopened = entry.alreadyOpened || entry.kind === "reopen";
        const unlockedTopics =
          entry.unlockedTopics ??
          (entry.unlockedTopic ? [entry.unlockedTopic] : []);
        const hasDetails =
          unlockedTopics.length > 0 ||
          entry.unblockedAutos === true ||
          alerts.length > 0;
        return (
          <Fragment key={"log-" + entry.seq}>
            <div
              className={`log-entry${hasDetails ? " has-details" : ""}${isAuto ? " auto" : ""}`}
            >
              {isReopened ? (
                <span
                  className="history-reopened-marker"
                  tabIndex="0"
                  onMouseEnter={showReopenedTooltip}
                  onMouseLeave={() => setReopenedTooltip(null)}
                  onFocus={showReopenedTooltip}
                  onBlur={() => setReopenedTooltip(null)}
                >
                  &gt;&gt;
                </span>
              ) : (
                ">"
              )}{" "}
              Opened{" "}
              <a
                className="log-article"
                onClick={() => resurfaceArticle(articleSeq)}
              >
                {formatTopic(entry.title)}
              </a>
            </div>
            {unlockedTopics.length > 0 && (
              <div className="log-entry topic-unlock-entry">
                <strong>{formatTopic(entry.title)}</strong> unlocked{" "}
                {unlockedTopics.map((topic, index) => (
                  <Fragment key={topic.id}>
                    {index > 0 && (index === unlockedTopics.length - 1 ? " and " : ", ")}
                    <strong>{topic.label}</strong>
                  </Fragment>
                ))}
                !
              </div>
            )}
            {entry.unblockedAutos && (
              <div className="log-entry autos-unblocked-entry">
                <strong>{formatTopic(entry.title)}</strong> unblocked autos.
              </div>
            )}
            {alerts.map((alert) => (
              <div
                className={`log-entry quest-complete-entry${alert.kind === "door" ? " door-unlock-entry" : " purple"}`}
                key={"log-" + alert.seq}
              >
                {alert.kind === "door" ? (
                  <>
                    <strong>Door</strong> is unlocked.
                  </>
                ) : (
                  <>
                    <strong>{formatTopic(entry.title)}</strong> completed a
                    quest!
                  </>
                )}
              </div>
            ))}
          </Fragment>
        );
      })}
      {historyDroppedCount > 0 && (
        <div className="log-entry history-more">
          And {historyDroppedCount.toLocaleString()} more...
        </div>
      )}
      </div>
      {reopenedTooltip &&
        createPortal(
          <div
            className="topic-auto-tooltip history-reopened-tooltip"
            role="tooltip"
            style={{
              left: `${reopenedTooltip.x}px`,
              top: `${reopenedTooltip.y}px`,
            }}
          >
            You've opened this before.
          </div>,
          document.body,
        )}
    </>
  );
}

export default memo(Log);
