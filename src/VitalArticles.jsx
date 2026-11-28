import { useState } from "react";
import { createPortal } from "react-dom";

const VITAL_ARTICLES = [
  "Culture",
  "Earth",
  "Human",
  "Human history",
  "Life",
  "Mathematics",
  "Philosophy",
  "Science",
  "Society",
  "Technology",
];

const CENTER = { x: 400, y: 275 };
const RADIUS = 235;
const vertices = VITAL_ARTICLES.map((label, index) => {
  const angle = -Math.PI / 2 + (index * Math.PI * 2) / VITAL_ARTICLES.length;
  return {
    label,
    x: CENTER.x + RADIUS * Math.cos(angle),
    y: CENTER.y + RADIUS * Math.sin(angle),
  };
});

function VitalArticleTooltip({ tooltip }) {
  if (!tooltip) return null;
  return createPortal(
    <div
      className="topic-auto-tooltip vital-article-tooltip"
      role="tooltip"
      style={{ left: `${tooltip.x}px`, top: `${tooltip.y}px` }}
    >
      <div className="shop-card-title shop-text">Understand</div>
      <div className="shop-card-cost shop-text">Cost: 10 Wisdom</div>
    </div>,
    document.body,
  );
}

function VitalArticles({ onShowCategories }) {
  const [tooltip, setTooltip] = useState(null);
  const showTooltip = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const width = 200;
    setTooltip({
      x: Math.max(
        8,
        Math.min(
          rect.left + rect.width / 2 - width / 2,
          window.innerWidth - width - 8,
        ),
      ),
      y: Math.max(8, Math.min(rect.bottom + 8, window.innerHeight - 80)),
    });
  };

  return (
    <>
      <div className="vital-articles">
        <button
          className="leave-room vital-categories-link"
          type="button"
          onClick={onShowCategories}
        >
          <span aria-hidden="true">&lt;</span> Categories
        </button>
        <h1>Vital Articles</h1>
        <svg
          className="vital-articles-diagram"
          viewBox="0 0 800 660"
          role="img"
          aria-labelledby="vital-articles-title vital-articles-description"
        >
          <title id="vital-articles-title">Level 1 vital articles</title>
          <desc id="vital-articles-description">
            A ten-sided polygon with one Level 1 vital article at each point.
          </desc>
          <polygon
            className="vital-polygon"
            points={vertices.map(({ x, y }) => `${x},${y}`).join(" ")}
          />
          {vertices.map(({ label, x, y }) => (
            <g
              className="vital-node"
              key={label}
              tabIndex="0"
              aria-label={`${label}: Understand, cost 10 Wisdom`}
              onMouseEnter={showTooltip}
              onMouseLeave={() => setTooltip(null)}
              onFocus={showTooltip}
              onBlur={() => setTooltip(null)}
            >
              <circle cx={x} cy={y} r="34" />
              <text x={x} y={y + 53}>
                {label}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <VitalArticleTooltip tooltip={tooltip} />
    </>
  );
}

export default VitalArticles;
