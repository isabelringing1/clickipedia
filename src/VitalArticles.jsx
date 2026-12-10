import { useState } from "react";
import { createPortal } from "react-dom";
import HumanIcon from "./assets/vital-human.png";
import LifeIcon from "./assets/vital-life.png";
import HumanHistoryIcon from "./assets/vital-human-history.png";
import MathematicsIcon from "./assets/vital-mathematics.png";
import SocietyIcon from "./assets/vital-society.png";
import EarthIcon from "./assets/vital-earth.png";
import TechnologyIcon from "./assets/vital-technology.png";
import PhilosophyIcon from "./assets/vital-philosophy.png";
import CultureIcon from "./assets/vital-culture.png";
import ScienceIcon from "./assets/vital-science.png";
import {
  VITAL_BOOST_PER_ARTICLE,
  productionMultiplier,
  understoodCount,
  vitalArticleCost,
} from "./game/vitalArticles.js";
import { formatNumber } from "./format.js";

const VITAL_ARTICLES = [
  { label: "Human", color: "#ff4f5c", icon: HumanIcon, iconFillsNode: true },
  {
    label: "Human History",
    color: "#ff6900",
    icon: HumanHistoryIcon,
    iconFillsNode: true,
  },
  {
    label: "Philosophy",
    color: "#aaa500",
    icon: PhilosophyIcon,
    iconFillsNode: true,
  },
  { label: "Life", color: "#00b800", icon: LifeIcon, iconFillsNode: true },
  {
    label: "Science",
    color: "#09aa96",
    icon: ScienceIcon,
    iconFillsNode: true,
  },
  { label: "Earth", color: "#129bea", icon: EarthIcon, iconFillsNode: true },
  {
    label: "Technology",
    color: "#7385f2",
    icon: TechnologyIcon,
    iconFillsNode: true,
  },
  {
    label: "Culture",
    color: "#ea5fea",
    icon: CultureIcon,
    iconFillsNode: true,
  },
  {
    label: "Society",
    color: "#ae6aeb",
    icon: SocietyIcon,
    iconFillsNode: true,
  },
  {
    label: "Mathematics",
    color: "#fc388c",
    icon: MathematicsIcon,
    iconFillsNode: true,
  },
];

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
            Cost: {formatNumber(tooltip.cost)} Wisdom
          </div>
          <div className="shop-card-desc shop-text">
            +{Math.round(VITAL_BOOST_PER_ARTICLE * 100)}% to all production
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

function VitalArticles({ wisdom, understoodArticles, onUnderstand }) {
  const [tooltip, setTooltip] = useState(null);
  // Each one understood makes the next dearer, and every rate faster.
  const understood = understoodCount(understoodArticles);
  const cost = vitalArticleCost(understood);
  const multiplier = productionMultiplier(understoodArticles);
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
          {vertices.map(({ label, color, icon, iconSize, x, y }) => (
            <g
              className={`vital-node${
                understoodArticles[label] ? " understood" : ""
              }${icon ? " has-icon" : ""}${wisdom >= cost ? " can-understand" : ""}`}
              key={label}
              style={{ "--vital-color": color }}
              onMouseEnter={(event) =>
                showTooltip(event, understoodArticles[label])
              }
              onMouseLeave={() => setTooltip(null)}
              onFocus={(event) => showTooltip(event, understoodArticles[label])}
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
                    : `Understand ${label} for ${cost} Wisdom`
                }
                aria-disabled={
                  !understoodArticles[label] && wisdom < cost
                }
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
              {understoodArticles[label] ? (
                <VitalArticleLink label={label} x={x} y={y} />
              ) : (
                <text x={x} y={y + 53}>
                  {label}
                </text>
              )}
            </g>
          ))}
        </svg>
        {understood > 0 && (
          <p className="vital-articles-boost">
            All production ×{formatNumber(multiplier, 2)}
          </p>
        )}
      </div>
      <VitalArticleTooltip tooltip={tooltip} />
    </>
  );
}

export default VitalArticles;
