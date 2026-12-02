import { articlesPerSecond } from "./game/automation.js";

function formatResourceRate(rate) {
  const normalized = Math.abs(rate) < 0.005 ? 0 : rate;
  const formatted = new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 2,
  }).format(normalized);
  return `${normalized >= 0 ? "+" : ""}${formatted}/s`;
}

function Progress(props) {
  const {
    articles,
    knowledge,
    wisdom,
    autos = 0,
    showKnowledge,
    showWisdom,
    knowledgeLabel = "Knowledge",
    knowledgeOffset = 1,
  } = props;
  const displayedKnowledge = Math.max(0, knowledge - knowledgeOffset);
  // Every opened article also grants one Knowledge, so both grow at the
  // Autos' opening rate (an upper bound: re-opened articles grant nothing).
  const articleRate = articlesPerSecond(autos);
  const knowledgeRate = articleRate;

  return (
    <div className="progress-container">
      <div
        className="progress-stat-row hover-tooltip resource-rate-tooltip"
        data-tooltip={formatResourceRate(articleRate)}
        tabIndex="0"
      >
        <span>Articles</span>
        <strong>{articles.toLocaleString()}</strong>
      </div>
      {showKnowledge && (
        <div
          className="progress-stat-row hover-tooltip resource-rate-tooltip"
          data-tooltip={formatResourceRate(knowledgeRate)}
          tabIndex="0"
        >
          <span>{knowledgeLabel}</span>
          <strong>{displayedKnowledge.toLocaleString()}</strong>
        </div>
      )}
      {showWisdom && (
        <div className="progress-stat-row">
          <span>Wisdom</span>
          <strong>
            {wisdom.toLocaleString(undefined, { maximumFractionDigits: 2 })}
          </strong>
        </div>
      )}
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
