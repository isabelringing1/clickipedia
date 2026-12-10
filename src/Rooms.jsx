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
import { categoryLevel, nextLevelCard } from "./game/categoryLevels.js";
import ShopCard from "./ShopCard";
import { TopicProgress, topicStats } from "./TopicTaxonomy";
import { formatTopic } from "./util.js";
import { formatNumber } from "./format.js";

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

// Every category a room can be assigned to (the leaves of the tree).
const CATEGORY_LEAVES = TOPICS.flatMap(leafLabels)
  .map((label) => TOPIC_BY_LABEL.get(label))
  .filter(Boolean);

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

// A small buy button whose card shows on hover, like a shop tooltip.
// The card hangs from the button's right edge, or its left with `alignLeft`.
function UpgradeButton({
  card,
  canBuy,
  label,
  onBuy,
  className = "",
  alignLeft = false,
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
            <ShopCard card={card} canBuy={canBuy} onBuy={() => {}} />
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
  rateMultiplier = 1,
}) {
  const limit = roomAutoLimit(room);
  const state = categoryStates[room.category];
  const name = roomDisplayName(room, state);
  const enterable = room.category !== null;
  const opening = useOpeningTitle(state, room.autos, sameCategoryIndex);
  // Each new article earns 1 Knowledge; a category room also earns its
  // currency's level once per ARTICLES_PER_CURRENCY articles.
  const pagesPerSecond = articlesPerSecond(room.autos, rateMultiplier);
  const currency = room.category ? categoryCurrency(room.category) : null;
  const level = currency ? categoryLevel(currency.id, purchasedItems) : 1;
  // Articles of the room's category opened so far, out of all of them.
  const stats = progress && topicStats(progress.room, progress.total);
  // An element rather than a data-tooltip, so the currency can be
  // underlined in its column's color.
  const tooltip = (
    <span className="room-card-tooltip" role="tooltip">
      {stats && (
        <span>
          {formatNumber(stats.opened)}/{formatNumber(progress.total)} (
          {formatNumber(stats.percent, 2)}%)
        </span>
      )}
      <span>{formatNumber(pagesPerSecond, 2)} Knowledge/s</span>
      {currency && (
        <span>
          {formatNumber((pagesPerSecond * level) / ARTICLES_PER_CURRENCY, 3)}{" "}
          <span
            className="currency-underline"
            style={{ "--currency-color": currency.color }}
          >
            {currency.name}
          </span>
          /s
        </span>
      )}
    </span>
  );
  return (
    <div
      className={`room-card${stacked ? " room-card-stacked" : ""}${
        enterable ? " room-card-enterable" : ""
      }`}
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
        <button
          className="topic-auto-buy room-auto-button"
          type="button"
          disabled={room.autos <= 0}
          aria-label={`Remove an Auto from ${name}`}
          onClick={() => onUnassignAuto(room.id)}
        >
          −
        </button>
        <button
          className="topic-auto-buy room-auto-button"
          type="button"
          disabled={room.autos >= limit || unassignedAutos <= 0}
          aria-label={`Add an unassigned Auto to ${name}`}
          onClick={() => onAssignAuto(room.id)}
        >
          +
        </button>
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
// buys the next level in Effort (once Effort is unlocked).
function BranchLevel({ currency, purchasedItems, effort, showUpgrade, onBuy }) {
  if (!currency) return null;
  const card = nextLevelCard(currency, purchasedItems);
  return (
    <span className="rooms-branch-level">
      Lvl {formatNumber(categoryLevel(currency.id, purchasedItems))}
      {showUpgrade && (
        <UpgradeButton
          card={card}
          canBuy={effort >= card.effort}
          label={card.title}
          onBuy={() => onBuy(currency.id)}
          className="rooms-branch-level-button"
          alignLeft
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
  effort = 0,
  showLevelUpgrades = false,
  onBuyLevel,
  onEnterRoom,
  onPickRoomCategory,
  unassignedAutos = 0,
  onAssignAuto,
  onUnassignAuto,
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
        knowledge={knowledge}
        purchasedItems={purchasedItems}
        rateMultiplier={rateMultiplier}
        onBuyCapacity={onBuyCapacity}
        onEnter={onEnterRoom}
        onPickCategory={onPickRoomCategory}
        onAssignAuto={onAssignAuto}
        onUnassignAuto={onUnassignAuto}
      />
    );
  };
  // Rooms on a category hang from the tree under their branch; the rest
  // (Everything, or still picking) stay in the trunk with Room 1.
  const branchOf = (room) =>
    room.category === null ? null : BRANCH_BY_CATEGORY.get(room.category);
  const trunkRooms = autoRooms.filter((room) => !branchOf(room));
  const branches = TOPICS.map((branch) => {
    const leaves = CATEGORY_LEAVES.filter(
      (topic) => BRANCH_BY_CATEGORY.get(topic.id) === branch.label,
    );
    return {
      label: branch.label,
      unlocked: leaves.filter((topic) => categoryStates[topic.id]).length,
      total: leaves.length,
      rooms: autoRooms.filter((room) => branchOf(room) === branch.label),
    };
  });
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
        <div className="rooms-trunk">{trunkRooms.map(renderRoom)}</div>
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
                  <h3
                    className="rooms-branch-title"
                    style={{ background: CURRENCY_BY_COLUMN[branch.label]?.color }}
                  >
                    {branch.label}{" "}
                    <span
                      className="rooms-branch-count"
                      aria-label={`${branch.unlocked} of ${branch.total} categories unlocked`}
                    >
                      ({formatNumber(branch.unlocked)}/{formatNumber(branch.total)})
                    </span>
                    <BranchLevel
                      currency={CURRENCY_BY_COLUMN[branch.label]}
                      purchasedItems={purchasedItems}
                      effort={effort}
                      showUpgrade={showLevelUpgrades}
                      onBuy={onBuyLevel}
                    />
                  </h3>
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
    </div>
  );
}

export default Rooms;
