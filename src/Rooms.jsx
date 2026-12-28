/* eslint-disable react-refresh/only-export-components */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import topicCatalog from "../topic-catalog.json";
import { articlesPerSecond } from "./game/automation.js";
import {
  EVERYTHING,
  autoRoomName,
  nextRoomCapacityCard,
  roomAutoLimit,
} from "./game/autoRooms.js";
import { TOPICS } from "./game/topics.js";
import {
  ARTICLES_PER_CURRENCY,
  categoryCurrency,
} from "./game/categoryChoices.js";
import { CURRENCY_BY_COLUMN } from "./game/currencies.js";
import { categoryLevel, categoryOutput, nextLevelCard } from "./game/categoryLevels.js";
import HoldButton from "./HoldButton";
import ShopCard from "./ShopCard";
import { TopicProgress, topicStats } from "./TopicTaxonomy";
import { formatTopic } from "./util.js";
import { formatNumber } from "./format.js";
import SmoothNumber from "./SmoothNumber.jsx";
import MouseTooltip from "./MouseTooltip.jsx";

function formatPercent(value) {
  return formatNumber(value, 2);
}

const TOPIC_BY_LABEL = new Map(
  topicCatalog.topics.map((topic) => [topic.label, topic]),
);

// "Biography*" is the general Biography topic inside the Biography branch.
export function categoryName(label) {
  return label.replace(/\*$/, "");
}

function leafLabels(topic) {
  if (typeof topic === "string") return [topic];
  return topic.children.flatMap(leafLabels);
}

// The top-level branch (Culture, Geography, ...) each category belongs to.
const BRANCH_BY_CATEGORY = new Map(
  TOPICS.flatMap((branch) =>
    leafLabels(branch)
      .map((label) => TOPIC_BY_LABEL.get(label))
      .filter(Boolean)
      .map((topic) => [topic.id, branch.label]),
  ),
);

const MINOR_WORDS = new Set(["and", "of", "the", "in", "on", "for"]);

function titleCase(text) {
  return text
    .split(" ")
    .map((word, index) =>
      index > 0 && MINOR_WORDS.has(word)
        ? word
        : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(" ");
}

// Category rooms are named after their category ("Video Games Room");
// Everything and not-yet-chosen rooms keep their number ("Room 2"), except
// Room 1 is the Starting Room.
export function roomDisplayName(room, state) {
  if (room.id === 1) return "Starting Room";
  if (room.category === null || room.category === EVERYTHING || !state) {
    return autoRoomName(room);
  }
  return categoryRoomName(state.label);
}

// "Video games" -> "Video Games Room".
export function categoryRoomName(label) {
  return `${titleCase(categoryName(label))} Room`;
}

const OPENING_INTERVAL_MS = 2000;

// The article a room's Autos most recently opened, sampled every couple of
// seconds so it reads as a ticker rather than a blur. Rooms sharing a
// category share one crawl, so each later room looks a little further back.
// Before any Auto has opened an article it shows the room's starting article,
// and once the Autos stop it keeps the last title it showed.
function useOpeningTitle(state, autos, offset) {
  const [title, setTitle] = useState(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  useEffect(() => {
    const sample = () => {
      const history = stateRef.current?.history ?? [];
      let skip = offset;
      for (let i = history.length - 1; i >= 0; i -= 1) {
        const entry = history[i];
        if (entry.kind !== "article" || entry.source !== "auto") continue;
        if (skip > 0) {
          skip -= 1;
          continue;
        }
        setTitle(entry.title);
        return;
      }
    };
    if (autos === 0) {
      // Idle: keep whatever was last shown, or the latest Auto article.
      if (title === null) sample();
      return undefined;
    }
    sample();
    const timer = setInterval(sample, OPENING_INTERVAL_MS);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autos, offset]);
  return title ?? state?.root?.title ?? null;
}

// How much of its currency a room earns per second: each article its Autos
// open counts toward one payout of its level's output per
// ARTICLES_PER_CURRENCY articles.
function roomCurrencyRate(room, purchasedItems, rateMultiplier) {
  const currency = room.category ? categoryCurrency(room.category) : null;
  if (!currency) return 0;
  const pagesPerSecond = articlesPerSecond(room.autos) * rateMultiplier;
  return (
    (pagesPerSecond * categoryOutput(currency.id, purchasedItems)) /
    ARTICLES_PER_CURRENCY
  );
}

// A branch's title. Hovering it shows, under the mouse, how much of the
// branch's currency its rooms earn per second together (but not over its
// level upgrade button, which shows its own card).
function BranchTitle({ currency, rate, children }) {
  return (
    <MouseTooltip
      as="h3"
      className="rooms-branch-title"
      style={{ background: currency?.color }}
      ignore=".room-upgrade-button"
      text={`${formatNumber(rate, 2)}/s`}
    >
      {children}
    </MouseTooltip>
  );
}

// A small buy button whose card shows on hover, like a shop tooltip.
// The card hangs from the button's right edge, or its left with `alignLeft`.
function UpgradeButton({
  card,
  canBuy,
  label,
  onBuy,
  className = "",
  alignLeft = false,
  bold = true,
  children,
}) {
  const [anchor, setAnchor] = useState(null);
  const show = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setAnchor({ x: alignLeft ? rect.left : rect.right, y: rect.bottom + 6 });
  };
  return (
    <>
      <button
        className={`room-upgrade-button ${className}${
          canBuy ? "" : " room-upgrade-unaffordable"
        }`}
        type="button"
        aria-disabled={canBuy ? undefined : true}
        aria-label={label}
        onMouseEnter={show}
        onMouseLeave={() => setAnchor(null)}
        onFocus={show}
        onBlur={() => setAnchor(null)}
        onClick={() => {
          if (canBuy) onBuy();
        }}
      >
        {children}
      </button>
      {anchor &&
        createPortal(
          <div
            className={`room-upgrade-tooltip${
              alignLeft ? " room-upgrade-tooltip-left" : ""
            }`}
            role="tooltip"
            style={{ left: `${anchor.x}px`, top: `${anchor.y}px` }}
          >
            <ShopCard card={card} canBuy={canBuy} bold={bold} onBuy={() => {}} />
          </div>,
          document.body,
        )}
    </>
  );
}

// A room's upgrade button, in its lower right corner: buys the room's next
// +1 Room Capacity, shown as a card on hover.
function RoomUpgradeButton({ card, canBuy, roomName, onBuy }) {
  return (
    <UpgradeButton
      card={card}
      canBuy={canBuy}
      label={`${card.title} for ${roomName}`}
      onBuy={onBuy}
    >
      <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
        <path
          d="M6 10.5V2M2.5 5.5 6 2l3.5 3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </UpgradeButton>
  );
}

function RoomCard({
  room,
  stacked,
  progress,
  sameCategoryIndex,
  categoryStates,
  unassignedAutos,
  capacityCard,
  knowledge,
  purchasedItems,
  onBuyCapacity,
  onEnter,
  onPickCategory,
  onAssignAuto,
  onUnassignAuto,
  // Vital Articles' multiplier on how fast Autos open articles.
  rateMultiplier = 1,
}) {
  const limit = roomAutoLimit(room);
  const canUnassign = room.autos > 0;
  const canAssign = room.autos < limit && unassignedAutos > 0;
  const state = categoryStates[room.category];
  const name = roomDisplayName(room, state);
  const enterable = room.category !== null;
  const opening = useOpeningTitle(state, room.autos, sameCategoryIndex);
  // Autos open articles faster with each Vital Article. Each new article
  // earns 1 Knowledge; a category room also earns its level's output once
  // per ARTICLES_PER_CURRENCY articles.
  const pagesPerSecond = articlesPerSecond(room.autos) * rateMultiplier;
  const currency = room.category ? categoryCurrency(room.category) : null;
  const output = currency ? categoryOutput(currency.id, purchasedItems) : 1;
  // Articles of the room's category opened so far, out of all of them.
  const stats = progress && topicStats(progress.room, progress.total);
  // Every article of the room's category has been opened.
  const full = Boolean(
    stats && progress.total > 0 && stats.opened >= progress.total,
  );
  // Where the tooltip hangs (under the card's lower left corner) while the
  // card is hovered; null when it isn't. It is portaled to the body so the
  // scrolling rooms page can't clip it and it shows over the right column.
  const [tooltipAnchor, setTooltipAnchor] = useState(null);
  // Over the - and + or the upgrade button, their own tooltips show instead.
  const [tooltipSuppressed, setTooltipSuppressed] = useState(false);
  const trackTooltip = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setTooltipAnchor({ x: rect.left, y: rect.bottom + 6 });
    setTooltipSuppressed(
      Boolean(
        event.target.closest?.(".room-auto-button, .room-upgrade-button"),
      ),
    );
  };
  // An element rather than a data-tooltip, so the currency can be
  // underlined in its column's color.
  const tooltip = createPortal(
    <span
      className={`room-card-tooltip${
        tooltipAnchor && !tooltipSuppressed ? " room-card-tooltip-visible" : ""
      }`}
      role="tooltip"
      style={
        tooltipAnchor
          ? { left: `${tooltipAnchor.x}px`, top: `${tooltipAnchor.y}px` }
          : undefined
      }
    >
      {stats && (
        <span>
          <SmoothNumber value={stats.opened} />/{formatNumber(progress.total)} (
          <SmoothNumber value={stats.percent} format={formatPercent} />%)
        </span>
      )}
      <span>{formatNumber(pagesPerSecond, 2)} Knowledge/s</span>
      {currency && (
        <span>
          {formatNumber((pagesPerSecond * output) / ARTICLES_PER_CURRENCY, 3)}{" "}
          <span
            className="currency-underline"
            style={{ "--currency-color": currency.color }}
          >
            {currency.name}
          </span>
          /s
        </span>
      )}
      {full && state && (
        <span>
          All {titleCase(categoryName(state.label))} articles have been opened.
        </span>
      )}
      {full && room.autos > 0 && <span>Autos are ineffective.</span>}
    </span>,
    document.body,
  );
  return (
    <div
      className={`room-card${stacked ? " room-card-stacked" : ""}${
        enterable ? " room-card-enterable" : ""
      }${full ? " room-card-full" : ""}`}
      // Clicking anywhere on the card enters the room, except its - and +
      // buttons, its upgrade button (and the category picker of a room still
      // choosing).
      onClick={(event) => {
        if (
          !enterable ||
          event.target.closest(".room-auto-controls, .room-upgrade-button")
        ) {
          return;
        }
        onEnter(room);
      }}
      style={{ "--room-fill": `${Math.min(100, (100 * room.autos) / limit)}%` }}
      onMouseEnter={trackTooltip}
      onMouseMove={trackTooltip}
      onMouseLeave={() => setTooltipAnchor(null)}
    >
      {tooltip}
      <div className="room-card-main">
        <button
          className="room-card-title topic-link"
          type="button"
          data-room-id={room.id}
          data-room-category={room.category ?? undefined}
          disabled={!enterable}
        >
          {name}
        </button>
        {progress && (
          <TopicProgress room={progress.room} total={progress.total} />
        )}
        {room.category === null ? (
          <button
            className="info-action room-pick-category"
            type="button"
            onClick={() => onPickCategory(room.id)}
          >
            Pick a category...
          </button>
        ) : (
          room.id !== 1 &&
          (room.category === EVERYTHING || !state) && (
            <span className="room-card-category">Everything</span>
          )
        )}
        {/* Always shown: the latest article, or the starting article. */}
        <span
          className="room-card-opening"
          title={opening ? formatTopic(opening) : undefined}
          aria-hidden={opening ? undefined : true}
        >
          {opening ? formatTopic(opening) : " "}
        </span>
      </div>
      <div className="room-card-autos room-auto-controls">
        {/* - empties an Auto into the unassigned pool; + takes one from it. */}
        <span
          className="room-card-count"
          aria-label={`${formatNumber(room.autos)} of ${formatNumber(limit)} Autos`}
        >
          {formatNumber(room.autos)}/{formatNumber(limit)}
        </span>
        {/* Held down, - empties the room and + fills it as far as the
            unassigned Autos go. */}
        <HoldButton
          className="topic-auto-buy room-auto-button hover-tooltip"
          disabled={!canUnassign}
          data-tooltip={canUnassign ? "Unassign Auto" : undefined}
          aria-label={`Remove an Auto from ${name}`}
          onStep={() => onUnassignAuto(room.id)}
          onHold={() => onUnassignAuto(room.id, Infinity)}
        >
          −
        </HoldButton>
        <HoldButton
          className="topic-auto-buy room-auto-button hover-tooltip"
          disabled={!canAssign}
          data-tooltip={canAssign ? "Assign Auto" : undefined}
          aria-label={`Add an unassigned Auto to ${name}`}
          onStep={() => onAssignAuto(room.id)}
          onHold={() => onAssignAuto(room.id, Infinity)}
        >
          +
        </HoldButton>
      </div>
      {capacityCard && (
        <RoomUpgradeButton
          card={capacityCard}
          canBuy={knowledge >= capacityCard.cost}
          roomName={name}
          onBuy={() => onBuyCapacity(room.id)}
        />
      )}
    </div>
  );
}

// A branch's level, on its own line under the branch's name, with a + that
// buys the next level in Reasoning (once Reasoning is unlocked).
function BranchLevel({ currency, purchasedItems, reasoning, showUpgrade, onBuy }) {
  if (!currency) return null;
  const levelCard = nextLevelCard(currency, purchasedItems);
  // The currency's name in the description is underlined in its color.
  const [before, ...after] = levelCard.desc.split(currency.name);
  const card = {
    ...levelCard,
    desc: after.length ? (
      <>
        {before}
        <span
          className="currency-underline"
          style={{ "--currency-color": currency.color }}
        >
          {currency.name}
        </span>
        {after.join(currency.name)}
      </>
    ) : (
      levelCard.desc
    ),
  };
  return (
    <span className="rooms-branch-level">
      Lvl {formatNumber(categoryLevel(currency.id, purchasedItems))}
      {showUpgrade && (
        <UpgradeButton
          card={card}
          canBuy={reasoning >= card.reasoning}
          label={card.title}
          onBuy={() => onBuy(currency.id)}
          className="rooms-branch-level-button"
          alignLeft
          bold={false}
        >
          +
        </UpgradeButton>
      )}
    </span>
  );
}

function Rooms({
  autoRooms,
  categoryStates,
  topicCounts = {},
  articleCount = 0,
  visitedCount = 0,
  knowledge,
  nextRoomCost,
  onAddRoom,
  showCapacityUpgrades = false,
  onBuyCapacity,
  purchasedItems = {},
  reasoning = 0,
  showLevelUpgrades = false,
  onBuyLevel,
  onEnterRoom,
  onPickRoomCategory,
  unassignedAutos = 0,
  onAssignAuto,
  onUnassignAuto,
  // Vital Articles' multiplier on what every article earns.
  rateMultiplier = 1,
}) {
  const canAffordRoom = knowledge >= nextRoomCost;
  // Articles opened out of the room's category, or out of all of Wikipedia
  // for Everything rooms. Rooms still choosing have no bar.
  const progressFor = (room) => {
    if (room.category === null) return null;
    const state = categoryStates[room.category];
    if (room.category === EVERYTHING || !state) {
      return { room: { visitedCount }, total: articleCount };
    }
    return { room: state, total: topicCounts[room.category] ?? 0 };
  };
  const renderRoom = (room) => {
    const index = autoRooms.indexOf(room);
    return (
      <RoomCard
        key={room.id}
        room={room}
        progress={progressFor(room)}
        // Branch rooms and the Starting Room show their Auto count under
        // their name.
        stacked={room.id === 1 || Boolean(branchOf(room))}
        sameCategoryIndex={
          autoRooms
            .slice(0, index)
            .filter((other) => other.category === room.category).length
        }
        categoryStates={categoryStates}
        unassignedAutos={unassignedAutos}
        capacityCard={showCapacityUpgrades ? nextRoomCapacityCard(room) : null}
        rateMultiplier={rateMultiplier}
        knowledge={knowledge}
        purchasedItems={purchasedItems}
        onBuyCapacity={onBuyCapacity}
        onEnter={onEnterRoom}
        onPickCategory={onPickRoomCategory}
        onAssignAuto={onAssignAuto}
        onUnassignAuto={onUnassignAuto}
      />
    );
  };
  // Rooms on a category hang from the tree under their branch; Everything
  // rooms stay in the trunk with Room 1. A room still picking its category
  // is not shown until it has one.
  const branchOf = (room) =>
    room.category === null ? null : BRANCH_BY_CATEGORY.get(room.category);
  const trunkRooms = autoRooms.filter(
    (room) => room.category !== null && !branchOf(room),
  );
  const branches = TOPICS.map((branch) => ({
    label: branch.label,
    rooms: autoRooms.filter((room) => branchOf(room) === branch.label),
  }));
  // Every branch keeps its own column, in the tree's order, so a room shows
  // where it would sit with all branches open: a STEM room is in the
  // right-most column even while it is the only branch. Columns without
  // rooms are blank spacers; the bar runs out to the last one with rooms.
  const lastBranch = branches.findLastIndex(
    (branch) => branch.rooms.length > 0,
  );
  return (
    <div className="rooms-page">
      <div className="rooms-tree">
        {/* Always takes its line, so the tree stays put as the pool empties. */}
        <p
          className="rooms-unassigned"
          aria-hidden={unassignedAutos > 0 ? undefined : true}
        >
          {unassignedAutos > 0
            ? `Unassigned Autos: ${formatNumber(unassignedAutos)}`
            : "\u00a0"}
        </p>
        {/* The trunk, with +1 Room at the right of its first row. */}
        <div className="rooms-top">
          <div className="rooms-trunk">{trunkRooms.map(renderRoom)}</div>
          <div className="rooms-actions">
            <ShopCard
              card={{
                id: "add-room",
                title: "+1 Room",
                cost: nextRoomCost,
              }}
              canBuy={canAffordRoom}
              onBuy={onAddRoom}
            />
          </div>
        </div>
        {lastBranch >= 0 && (
          <div className="rooms-branches">
            {branches.map((branch, index) =>
              branch.rooms.length === 0 ? (
                <div
                  className={
                    "rooms-branch rooms-branch-empty" +
                    (index > lastBranch ? " rooms-branch-after" : "")
                  }
                  key={branch.label}
                  aria-hidden="true"
                />
              ) : (
                <div
                  className={
                    "rooms-branch" +
                    (index === lastBranch ? " rooms-branch-last" : "")
                  }
                  key={branch.label}
                >
                  <BranchTitle
                    currency={CURRENCY_BY_COLUMN[branch.label]}
                    rate={branch.rooms.reduce(
                      (sum, room) =>
                        sum +
                        roomCurrencyRate(room, purchasedItems, rateMultiplier),
                      0,
                    )}
                  >
                    {branch.label}
                    <BranchLevel
                      currency={CURRENCY_BY_COLUMN[branch.label]}
                      purchasedItems={purchasedItems}
                      reasoning={reasoning}
                      showUpgrade={showLevelUpgrades}
                      onBuy={onBuyLevel}
                    />
                  </BranchTitle>
                  <div className="rooms-branch-rooms">
                    {branch.rooms.map((room) => (
                      <div className="rooms-branch-node" key={room.id}>
                        {renderRoom(room)}
                      </div>
                    ))}
                  </div>
                </div>
              ),
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default Rooms;
