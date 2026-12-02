/* eslint-disable react-refresh/only-export-components */
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import topicCatalog from "../topic-catalog.json";
import { articlesPerSecond } from "./game/automation.js";
import { TOPICS } from "./game/topics.js";
import { CURRENCY_BY_COLUMN } from "./game/currencies.js";
import CurrencyIcon from "./CurrencyIcon";

export { TOPICS };

export const TOPIC_ROOMS = topicCatalog.topics.map((topic, topicIndex) => ({
  ...topic,
  topicIndex,
}));

function topicStats(room, total) {
  const opened = Math.min(
    Math.max(0, (room?.visitedCount ?? room?.topicOpenedCount ?? 1) - 1),
    total || Infinity,
  );
  return {
    opened,
    percent: total > 0 ? (100 * opened) / total : 0,
    autos: room?.autos ?? 0,
  };
}

export function TopicProgress({ room, total, showTooltip = false }) {
  if (!room) return null;
  const { opened, percent: progress } = topicStats(room, total);
  const progressText = `${opened.toLocaleString()} / ${total.toLocaleString()}`;
  const tooltipText = `${progressText} (${new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 2,
  }).format(progress)}%)`;
  return (
    <div
      className={`topic-room-progress${showTooltip ? " hover-tooltip" : ""}`}
      aria-label={`${progressText} articles opened`}
      data-tooltip={showTooltip ? tooltipText : undefined}
      tabIndex={showTooltip ? 0 : undefined}
    >
      <div className="topic-progress-track" aria-hidden="true">
        <div style={{ width: `${Math.min(100, progress)}%` }} />
      </div>
    </div>
  );
}

function TopicTooltip({ tooltip }) {
  if (!tooltip) return null;
  const { room, total, x, y } = tooltip;
  const { opened, percent, autos } = topicStats(room, total);
  const rate = articlesPerSecond(autos);
  const numberFormat = new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 2,
  });
  return createPortal(
    <div
      className={`topic-tooltip${room ? "" : " locked"}`}
      role="tooltip"
      style={{ left: `${x}px`, top: `${y}px` }}
    >
      {room ? (
        <>
          <div className="topic-tooltip-row">
            <span>Articles</span>
            <strong>
              {opened.toLocaleString()} / {total.toLocaleString()} (
              {Math.floor(percent)}%)
            </strong>
          </div>
          <div className="topic-tooltip-row">
            <span>Openers</span>
            <strong>{autos.toLocaleString()}</strong>
          </div>
          <div className="topic-tooltip-row">
            <span>Rate</span>
            <strong>{numberFormat.format(rate)} pages/s</strong>
          </div>
          {room.blocked && (
            <div className="topic-tooltip-warning">Autos are Stuck</div>
          )}
        </>
      ) : (
        <strong>Locked</strong>
      )}
    </div>,
    document.body,
  );
}

function HoldActionButton({ disabled, label, onClick, onHold, children }) {
  const timer = useRef(null);
  const held = useRef(false);
  const stopTimer = () => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  };

  return (
    <button
      className="topic-auto-buy"
      type="button"
      disabled={disabled}
      aria-label={label}
      onPointerDown={(event) => {
        if (event.button !== 0 || disabled) return;
        held.current = false;
        stopTimer();
        timer.current = setTimeout(() => {
          timer.current = null;
          held.current = true;
          onHold();
        }, 500);
      }}
      onPointerUp={stopTimer}
      onPointerCancel={stopTimer}
      onPointerLeave={stopTimer}
      onClick={(event) => {
        if (held.current) {
          held.current = false;
          event.preventDefault();
          return;
        }
        onClick();
      }}
    >
      {children}
    </button>
  );
}

function TopicOpenerControl({
  room,
  tooltipRoom = room,
  total,
  onHover,
  onLeave,
  isGeneral = false,
  canIncrease,
  onIncrease,
  onDecrease,
}) {
  if (!room) return null;

  return (
    <span className="topic-auto-control">
      <span
        className="topic-auto-count"
        aria-label={`${room.autos.toLocaleString()} Autos`}
        tabIndex={onHover ? 0 : undefined}
        onMouseEnter={
          onHover ? (event) => onHover(event, tooltipRoom, total) : undefined
        }
        onMouseLeave={onLeave}
        onFocus={
          onHover ? (event) => onHover(event, tooltipRoom, total) : undefined
        }
        onBlur={onLeave}
      >
        {room.autos.toLocaleString()}
      </span>
      {!isGeneral && (
        <HoldActionButton
          disabled={room.autos === 0}
          label={`Assign one fewer opener to ${room.label}`}
          onClick={() => onDecrease(room.id)}
          onHold={() => onDecrease(room.id, true)}
        >
          −
        </HoldActionButton>
      )}
      {!isGeneral && (
        <HoldActionButton
          disabled={!canIncrease}
          label={`Assign one more opener to ${room.label}`}
          onClick={() => onIncrease(room.id)}
          onHold={() => onIncrease(room.id, true)}
        >
          +
        </HoldActionButton>
      )}
    </span>
  );
}

function TopicBranch({
  topic,
  depth = 0,
  onSelectTopic,
  onIncreaseOpener,
  onDecreaseOpener,
  onHoverTopic,
  onLeaveTopic,
  roomByLabel,
  topicCounts,
}) {
  const branch = typeof topic === "string" ? { label: topic } : topic;
  const [expanded, setExpanded] = useState(true);
  const hasChildren = branch.children?.length > 0;
  const definition = !hasChildren
    ? TOPIC_ROOMS.find((room) => room.label === branch.label)
    : null;
  const room = definition ? roomByLabel[branch.label] : null;

  return (
    <li className="topic-item">
      <div className="topic-row" style={{ "--topic-depth": depth }}>
        {hasChildren ? (
          <button
            className="topic-collapse"
            type="button"
            aria-label={`${expanded ? "Collapse" : "Expand"} ${branch.label}`}
            aria-expanded={expanded}
            onClick={() => setExpanded((open) => !open)}
          >
            {expanded ? "▾" : "▸"}
          </button>
        ) : (
          <span className="topic-leaf-marker" aria-hidden="true">
            •
          </span>
        )}
        {hasChildren ? (
          <span className="topic-container-label">{branch.label}</span>
        ) : (
          <>
            <button
              className={`topic-link${room ? "" : " locked"}`}
              type="button"
              aria-disabled={!room}
              onClick={(event) => {
                if (room) {
                  onSelectTopic(definition.id, event.currentTarget);
                }
              }}
              onMouseEnter={(event) =>
                onHoverTopic(event, room, topicCounts?.[definition.id] ?? 0)
              }
              onMouseLeave={onLeaveTopic}
              onFocus={(event) =>
                onHoverTopic(event, room, topicCounts?.[definition.id] ?? 0)
              }
              onBlur={onLeaveTopic}
            >
              {branch.label}
              {room?.newlyUnlocked && <span className="topic-new"> New!</span>}
              {room?.blocked && <span className="room-warning"> !</span>}
              {!room && (
                <span className="topic-lock-icon" aria-hidden="true">
                  <svg viewBox="0 0 16 16" focusable="false">
                    <path
                      d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2M3 7.5h10v7H3z"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    />
                  </svg>
                </span>
              )}
            </button>
            <TopicOpenerControl
              room={room}
              total={topicCounts?.[definition.id] ?? 0}
              onHover={onHoverTopic}
              onLeave={onLeaveTopic}
              canIncrease={roomByLabel.General?.autos > 0}
              onIncrease={onIncreaseOpener}
              onDecrease={onDecreaseOpener}
            />
            <TopicProgress
              room={room}
              total={topicCounts?.[definition.id] ?? 0}
            />
          </>
        )}
      </div>
      {hasChildren && expanded && (
        <ul className="topic-list">
          {branch.children.map((child) => {
            const label = typeof child === "string" ? child : child.label;
            return (
              <TopicBranch
                key={label}
                topic={child}
                depth={depth + 1}
                onSelectTopic={onSelectTopic}
                onIncreaseOpener={onIncreaseOpener}
                onDecreaseOpener={onDecreaseOpener}
                onHoverTopic={onHoverTopic}
                onLeaveTopic={onLeaveTopic}
                roomByLabel={roomByLabel}
                topicCounts={topicCounts}
              />
            );
          })}
        </ul>
      )}
    </li>
  );
}

function CurrencyCount({ currency, amount }) {
  const label = `${amount.toLocaleString()} ${
    amount === 1 ? currency.singular : currency.plural
  }`;
  return (
    <span
      className="topic-currency hover-tooltip"
      aria-label={label}
      data-tooltip={currency.plural}
      tabIndex="0"
    >
      <CurrencyIcon currency={currency.id} />
      <strong>{amount.toLocaleString()}</strong>
    </span>
  );
}

function TopicColumn({
  topic,
  currencies,
  onSelectTopic,
  onIncreaseOpener,
  onDecreaseOpener,
  onHoverTopic,
  onLeaveTopic,
  roomByLabel,
  topicCounts,
}) {
  const [expanded, setExpanded] = useState(true);

  return (
    <section className="topic-column">
      <div className="topic-heading">
        <button
          className="topic-collapse topic-heading-collapse"
          type="button"
          aria-label={`${expanded ? "Collapse" : "Expand"} ${topic.label}`}
          aria-expanded={expanded}
          onClick={() => setExpanded((open) => !open)}
        >
          {expanded ? "▾" : "▸"}
        </button>
        <h2 className="topic-container-label">{topic.label}</h2>
        {CURRENCY_BY_COLUMN[topic.label] && (
          <CurrencyCount
            currency={CURRENCY_BY_COLUMN[topic.label]}
            amount={currencies?.[CURRENCY_BY_COLUMN[topic.label].id] ?? 0}
          />
        )}
      </div>
      {expanded && (
        <ul className="topic-list topic-root-list">
          {topic.children.map((child) => {
            const label = typeof child === "string" ? child : child.label;
            return (
              <TopicBranch
                key={label}
                topic={child}
                onSelectTopic={onSelectTopic}
                onIncreaseOpener={onIncreaseOpener}
                onDecreaseOpener={onDecreaseOpener}
                onHoverTopic={onHoverTopic}
                onLeaveTopic={onLeaveTopic}
                roomByLabel={roomByLabel}
                topicCounts={topicCounts}
              />
            );
          })}
        </ul>
      )}
    </section>
  );
}

function TopicTaxonomy({
  onSelectTopic,
  onIncreaseOpener,
  onDecreaseOpener,
  rooms,
  topicCounts,
  currencies,
  globalVisitedCount,
  articleCount,
}) {
  const [tooltip, setTooltip] = useState(null);
  const roomByLabel = Object.fromEntries(
    Object.values(rooms).map((room) => [room.label, room]),
  );
  const showTooltip = (event, room, total) => {
    const link =
      event.currentTarget.querySelector(".topic-link") ?? event.currentTarget;
    const rect = link.getBoundingClientRect();
    const x = rect.left;
    const y = rect.bottom;
    setTooltip({ room, total, x, y });
  };
  return (
    <>
      <aside className="topic-taxonomy" aria-label="Article topic controls">
        <div className="general-topic-heading">
          <div className="general-topic-content">
            <h2>
              <button
                className="topic-link topic-heading-link"
                type="button"
                onClick={(event) =>
                  onSelectTopic("general", event.currentTarget)
                }
                onMouseEnter={(event) =>
                  showTooltip(
                    event,
                    { ...rooms.general, visitedCount: globalVisitedCount },
                    articleCount,
                  )
                }
                onMouseLeave={() => setTooltip(null)}
                onFocus={(event) =>
                  showTooltip(
                    event,
                    { ...rooms.general, visitedCount: globalVisitedCount },
                    articleCount,
                  )
                }
                onBlur={() => setTooltip(null)}
              >
                General
                {rooms.general?.blocked && (
                  <span className="room-warning"> !</span>
                )}
              </button>
            </h2>
            <TopicProgress
              room={{ visitedCount: globalVisitedCount }}
              total={articleCount}
            />
            <TopicOpenerControl
              room={rooms.general}
              tooltipRoom={{
                ...rooms.general,
                visitedCount: globalVisitedCount,
              }}
              total={articleCount}
              onHover={showTooltip}
              onLeave={() => setTooltip(null)}
              isGeneral
            />
          </div>
        </div>
        <div className="topic-columns">
          <div className="topic-table">
            {TOPICS.map((topic) => (
              <TopicColumn
                key={topic.label}
                topic={topic}
                currencies={currencies}
                onSelectTopic={onSelectTopic}
                onIncreaseOpener={onIncreaseOpener}
                onDecreaseOpener={onDecreaseOpener}
                onHoverTopic={showTooltip}
                onLeaveTopic={() => setTooltip(null)}
                roomByLabel={roomByLabel}
                topicCounts={topicCounts}
              />
            ))}
          </div>
        </div>
      </aside>
      <TopicTooltip tooltip={tooltip} />
    </>
  );
}

export default TopicTaxonomy;
