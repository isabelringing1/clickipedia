import { useEffect, useRef } from "react";
import { articlesPerSecond } from "./game/automation.js";

function Progress(props) {
  const {
    knowledge,
    knowledgeLabel = "Knowledge",
    knowledgeOffset = 1,
  } = props;
  const displayedKnowledge = Math.max(0, knowledge - knowledgeOffset);

  const oldKnowledge = useRef(knowledge);
  const delta = knowledge - oldKnowledge.current;

  useEffect(() => {
    oldKnowledge.current = knowledge;
  }, [knowledge]);

  return (
    <div className="progress-container">
      <div
        key={knowledge}
        id="knowledge-tween"
        className={delta == 0 ? "" : delta > 0 ? "float-up" : "float-up negative"}
      >
        {delta > 0 ? `+${delta}` : delta}
      </div>
      <div className="progress-stat-row">
        <span>{knowledgeLabel}</span>
        <strong>{displayedKnowledge.toLocaleString()}</strong>
      </div>
      <div className="progress-stat-row">
        <span>Wisdom</span>
        <strong>0</strong>
      </div>
    </div>
  );
}

export function AutomationStatus({ autos, automationStatus, showZero = false }) {
  if (autos == 0 && !showZero) {
    return null;
  }
  const rate = new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 2,
  }).format(articlesPerSecond(autos));

  return (
    <div className="automation-status">
      <div className="progress-stat-row">
        <span
          className="hover-tooltip"
          data-tooltip={`${rate} pages/s`}
          tabIndex="0"
        >
          Autos
        </span>
        <strong>{autos.toLocaleString()}</strong>
      </div>
      {automationStatus == "offline" && (
        <div className="progress-text red">
          Link graph unreachable. Retrying...
        </div>
      )}
      {automationStatus == "idle" && (
        <div className="progress-text automation-blocked-message">
          Autos have run out of links. Open new articles to unblock them.
        </div>
      )}
    </div>
  );
}

export default Progress;
