import { useState } from "react";
import { createPortal } from "react-dom";
import { VITAL_ARTICLES } from "./vitalArticleList.js";
import {
  VITAL_ARTICLE_BOOST_TEXT,
  understoodCount,
  vitalArticleCost,
} from "./game/vitalArticles.js";
import { formatNumber } from "./format.js";
import { CostPart } from "./ShopCard.jsx";

const CENTER = { x: 400, y: 330 };
const RADIUS = 235;
const ICON_SIZE = 76;
const NODE_RADIUS = 34;
const vertices = VITAL_ARTICLES.map(
  ({ label, color, icon, iconFillsNode }, index) => {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / VITAL_ARTICLES.length;
    return {
      label,
      color,
      icon,
      iconSize: iconFillsNode ? NODE_RADIUS * 2 : ICON_SIZE,
      x: CENTER.x + RADIUS * Math.cos(angle),
      y: CENTER.y + RADIUS * Math.sin(angle),
    };
  },
);

function VitalArticleTooltip({ tooltip }) {
  if (!tooltip) return null;
  return createPortal(
    <div
      className="topic-auto-tooltip vital-article-tooltip"
      role="tooltip"
      style={{ left: `${tooltip.x}px`, top: `${tooltip.y}px` }}
    >
      <div className="shop-card-title shop-text">
        {tooltip.understood ? "Understood" : "Understand"}
      </div>
      {!tooltip.understood && (
        <>
          <div className="shop-card-cost shop-text">
            Cost:{" "}
            <CostPart resource="wisdom" amount={tooltip.cost}>
              {formatNumber(tooltip.cost)} Wisdom
            </CostPart>
          </div>
          <div className="shop-card-desc shop-text">
            {VITAL_ARTICLE_BOOST_TEXT}
          </div>
        </>
      )}
    </div>,
    document.body,
  );
}

function VitalArticleLink({ label, x, y }) {
  const articlePath = encodeURIComponent(label.replaceAll(" ", "_"));
  const href = `https://en.wikipedia.org/wiki/${articlePath}`;
  const textHalfWidth = label.length * 4.25;
  const iconX = x + textHalfWidth + 6;
  const textY = y + 53;
  return (
    <a
      className="vital-article-link"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open ${label} on Wikipedia`}
    >
      <text x={x} y={textY}>
        {label}
      </text>
      <line
        className="vital-article-link-underline"
        x1={x - textHalfWidth}
        x2={x + textHalfWidth}
        y1={textY + 4}
        y2={textY + 4}
      />
      <g
        className="vital-external-link-icon"
        transform={`translate(${iconX} ${textY - 11}) scale(.55)`}
        aria-hidden="true"
      >
        <path d="M14 4h6v6m0-6L10 14m8-1v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6" />
      </g>
    </a>
  );
}

function VitalArticles({
  wisdom,
  understoodArticles,
  onUnderstand,
  pendingLabel,
  landingLabel,
  onLanded,
}) {
  const [tooltip, setTooltip] = useState(null);
  // Each one understood makes the next dearer, and multiplies Auto speed and Reasoning.
  const understood = understoodCount(understoodArticles);
  const cost = vitalArticleCost(understood);
  const showTooltip = (event, understood) => {
    if (understood) {
      setTooltip(null);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const width = 200;
    setTooltip({
      understood,
      cost,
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
        <svg
          className={`vital-articles-diagram${
            landingLabel ? " vital-slot-impact" : ""
          }`}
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
          {vertices.map(({ label, color, icon, iconSize, x, y }) => {
            // Until understood, an Epiphany is a gray circle named "???";
            // once the next is affordable, hovering one shows its image in
            // black and white. During its sequence it shows as empty.
            const pending = label === pendingLabel;
            const understood = understoodArticles[label] && !pending;
            return (
              <g
                className={`vital-node${understood ? " understood" : " hidden"}${
                  icon ? " has-icon" : ""
                }${wisdom >= cost && !pending ? " can-understand" : ""}${
                  label === landingLabel ? " slotting-in" : ""
                }`}
                key={label}
                data-vital-slot={label}
                onAnimationEnd={(event) => {
                  if (
                    label === landingLabel &&
                    event.animationName === "vital-node-slam"
                  ) {
                    onLanded?.();
                  }
                }}
                style={{ "--vital-color": color }}
                onMouseEnter={(event) =>
                  showTooltip(event, understoodArticles[label])
                }
                onMouseLeave={() => setTooltip(null)}
                onFocus={(event) =>
                  showTooltip(event, understoodArticles[label])
                }
                onBlur={() => setTooltip(null)}
              >
                <circle
                  cx={x}
                  cy={y}
                  r={NODE_RADIUS}
                  role="button"
                  tabIndex="0"
                  aria-label={
                    understoodArticles[label]
                      ? `${label} understood`
                      : `Understand an unknown Epiphany for ${cost} Wisdom`
                  }
                  aria-disabled={!understoodArticles[label] && wisdom < cost}
                  onClick={() => onUnderstand(label)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onUnderstand(label);
                    }
                  }}
                />
                {icon && (
                  <image
                    className="vital-node-icon"
                    href={icon}
                    x={x - iconSize / 2}
                    y={y - iconSize / 2}
                    width={iconSize}
                    height={iconSize}
                    aria-hidden="true"
                  />
                )}
                {understood ? (
                  <VitalArticleLink label={label} x={x} y={y} />
                ) : (
                  <text x={x} y={y + 53}>
                    ???
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <VitalArticleTooltip tooltip={tooltip} />
    </>
  );
}

export default VitalArticles;
