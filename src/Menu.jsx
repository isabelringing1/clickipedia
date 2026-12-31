import { Fragment, useState } from "react";
import Log from "./Log";
import Progress, { CurrencyStats } from "./Progress";
import { WISDOM_CARDS } from "./wisdomCards.js";
import Quests from "./Quests";
import Events from "./Events";
import { shopOffers } from "./Shop";
import ScrollRegion from "./ScrollRegion";
import { categoryCurrency } from "./game/categoryChoices.js";
import { categoryRoomName } from "./Rooms";
import { VITAL_ARTICLE_BOOSTED_TEXT } from "./game/vitalArticles.js";
import { historyLines } from "./game/geneses.js";
import { HARVESTS, defaultCivilizationName } from "./game/civilization.js";
import { formatNumber } from "./format.js";

function Menu(props) {
  const {
    history,
    historyDroppedCount,
    hasAutoActivity,
    rootEntry,
    showAutos,
    setShowAutos,
    resurfaceArticle,
  } = props;

  return (
    <div id="menu">
      <section className="menu-panel history-panel">
        <div className="history-heading">
          <h2>History</h2>
          {hasAutoActivity && (
            <label className="history-autos-toggle">
              <input
                type="checkbox"
                checked={showAutos}
                onChange={(event) => setShowAutos(event.target.checked)}
              />
              Show Autos
            </label>
          )}
        </div>
        <ScrollRegion className="history-scroll-region">
          <Log
            history={history}
            historyDroppedCount={historyDroppedCount}
            showAutos={showAutos}
            rootEntry={rootEntry}
            resurfaceArticle={resurfaceArticle}
          />
        </ScrollRegion>
      </section>
    </div>
  );
}

// "Room 2 (Architecture)" -> a link to Room 2, then " (Architecture)".
// Category rooms ("Architecture Room") link to their category's room.
// Older saves named the Starting Room "General".
function historyLabel(entry) {
  return entry.roomId === "general" && entry.label === "General"
    ? "Starting Room"
    : entry.label;
}

function RoomLabel({ label, roomId, onOpenRoom, onOpenCategoryRoom }) {
  const match = /^Room (\d+)(.*)$/.exec(label);
  if (match && onOpenRoom) {
    return (
      <>
        <a
          className="log-article category-log-room"
          onClick={() => onOpenRoom(Number(match[1]))}
        >
          Room {match[1]}
        </a>
        {match[2]}
      </>
    );
  }
  if (roomId && onOpenCategoryRoom) {
    return (
      <a
        className="log-article category-log-room"
        onClick={() => onOpenCategoryRoom(roomId)}
      >
        {label}
      </a>
    );
  }
  return label;
}

function CategoryHistoryMenu({ entries, onOpenRoom, onOpenCategoryRoom }) {
  return (
    <div id="menu">
      <section className="menu-panel history-panel">
        <div className="history-heading">
          <h2>History</h2>
        </div>
        <ScrollRegion className="history-scroll-region">
          <div id="log">
            {[...entries].reverse().map((entry) => (
              <Fragment key={"category-log-" + entry.seq}>
                <div
                  className={`log-entry${
                    entry.kind === "unlock" ? " category-unlock-entry" : ""
                  }${entry.kind === "capacity" ? " room-change-entry" : ""}`}
                >
                  {entry.kind === "capacity" ? (
                    <>Room Capacity Increased</>
                  ) : entry.kind === "unlock" ? (
                    <>
                      &gt; Created{" "}
                      <RoomLabel
                        label={categoryRoomName(entry.label)}
                        roomId={entry.roomId}
                        onOpenCategoryRoom={onOpenCategoryRoom}
                      />
                    </>
                  ) : entry.kind === "level" ? (
                    <>&gt; Reached {entry.label}</>
                  ) : entry.kind === "learn" ? (
                    <>&gt; Reconstructed {entry.label}</>
                  ) : entry.kind === "understand" ? (
                    <>&gt; Understood {entry.label}</>
                  ) : entry.kind === "leave" ? (
                    <>
                      &gt; Left{" "}
                      <RoomLabel
                        label={historyLabel(entry)}
                        roomId={entry.roomId}
                        onOpenRoom={onOpenRoom}
                        onOpenCategoryRoom={onOpenCategoryRoom}
                      />
                    </>
                  ) : (
                    <>
                      &gt; Entered{" "}
                      <RoomLabel
                        label={historyLabel(entry)}
                        roomId={entry.roomId}
                        onOpenRoom={onOpenRoom}
                        onOpenCategoryRoom={onOpenCategoryRoom}
                      />
                    </>
                  )}
                </div>
                {/* What understanding a Vital Article did, under it in the
                    style of a completed quest. */}
                {entry.kind === "understand" && (
                  <div className="log-entry quest-complete-entry purple">
                    {VITAL_ARTICLE_BOOSTED_TEXT}!
                  </div>
                )}
              </Fragment>
            ))}
          </div>
        </ScrollRegion>
      </section>
    </div>
  );
}

// A currency is shown once a category that generates it is unlocked, or once
// it has a balance or has been spent on a Wisdom entry, so spending back down
// to zero keeps it on display.
function earnedCurrencies(currencies = {}, purchasedItems = {}, categories = []) {
  const earned = {};
  for (const category of categories) {
    const currency = categoryCurrency(category);
    if (currency) earned[currency.id] = true;
  }
  for (const [id, amount] of Object.entries(currencies)) {
    if (amount > 0) earned[id] = true;
  }
  for (const card of WISDOM_CARDS) {
    if (!purchasedItems[card.id]) continue;
    for (const [id, amount] of Object.entries(card.cost)) {
      if (amount > 0) earned[id] = true;
    }
  }
  return earned;
}

export function GlobalMenu({
  articles,
  knowledge,
  wisdom,
  showWisdom,
  autos,
  setKnowledge,
  setAutos,
  autoCapacity,
  roomAutos,
  roomAutoLimit,
  purchasedItems,
  setPurchasedItems,
  currencies,
  currencyRates,
  unlockedCategories,
  // Vital Articles' multiplier on how fast Autos open articles.
  rateMultiplier = 1,
  activeView,
  // The Rooms-tab room the Article tab is showing; Autos bought there go
  // into it.
  currentAutoRoomId = null,
  // The starting room's id while it is the only room, else null.
  onlyAutoRoomId = null,
  // The current room's name, shown above the stats on the Article tab when
  // the player is in a room other than the Starting Room.
  roomTitle = null,
  showReasoningUpgrades = false,
  reasoning = null,
  // { thinker, expand }: whether the next of each Reasoning upgrade is
  // offered.
  revealedReasoning = { thinker: true, expand: true },
  // Called with a Reasoning upgrade's card once it is bought.
  onReasoningUpgrade,
  // The Think button's handler: one Reasoning.
  onThink,
  // The next Geneses upgrades (Training, Settlers), as shop offers, once the Geneses tab is
  // open; else null.
  genesisOffers = null,
  // Civilizations started since the Geneses upgrades unlocked, or null.
  civilizationCount = null,
}) {
  // The Articles tab shows the current room's Autos out of its limit, once it
  // has one; every other tab (Rooms, Reconstructions, Epiphanies, Geneses) shows every
  // Auto bought, with no limit.
  // Outside a room (the Rooms, Reconstructions, Epiphanies and Geneses tabs), Autos
  // bought go to the unassigned pool.
  const outsideRoom = activeView !== "articles";
  const showTotalAutos = activeView !== "articles";
  const showAutoCount = showTotalAutos ? autos > 0 : roomAutos > 0;
  // In a room (the Articles tab) at its limit, no Auto can be bought.
  const roomFull =
    !showTotalAutos && roomAutoLimit != null && roomAutos >= roomAutoLimit;
  const offers = shopOffers({
    articles,
    knowledge,
    setKnowledge,
    // Autos bought outside a room (the Rooms, Reconstructions, Epiphanies or Geneses
    // tab) wait unassigned for the player to put them in rooms, unless the
    // starting room is the only one, when they go straight into it; bought in
    // a room, they go into that room.
    setAutos: (update) =>
      outsideRoom
        ? onlyAutoRoomId !== null
          ? setAutos(update, { roomId: onlyAutoRoomId })
          : setAutos(update, { assign: false })
        : setAutos(update, { roomId: currentAutoRoomId }),
    autos,
    autoCapacity,
    roomFull,
    purchasedItems,
    setPurchasedItems,
    showReasoningUpgrades,
    revealedReasoning,
    onReasoningUpgrade,
  });
  return (
    <>
      {/* Outside the scrolling sidebar so it can sit above "Articles". */}
      {roomTitle && <div className="global-room-title">{roomTitle}</div>}
      <aside className="global-menu">
        <section className="menu-panel global-stats-panel">
          <Progress
            articles={articles}
            knowledge={knowledge}
            wisdom={wisdom}
            autos={autos}
            showWisdom={showWisdom}
            rateMultiplier={rateMultiplier}
          />
          <CurrencyStats
            rateMultiplier={rateMultiplier}
            currencies={currencies}
            currencyRates={currencyRates}
            earnedCurrencies={earnedCurrencies(
              currencies,
              purchasedItems,
              unlockedCategories,
            )}
            showAutoCount={showAutoCount}
            roomAutos={showTotalAutos ? autos : roomAutos}
            roomAutoLimit={showTotalAutos ? null : roomAutoLimit}
            reasoning={reasoning}
            autoOffer={offers.auto}
            reasoningOffers={offers.reasoning}
            onThink={onThink}
            genesisOffers={genesisOffers}
            civilizationCount={civilizationCount}
          />
        </section>
      </aside>
    </>
  );
}

const HARVEST_TEXT = {
  g: "The harvest was good.",
  p: "The harvest was poor.",
  j: "The harvest was just enough.",
};
// The last year, when every cell has died, or when a civilization won.
const COLLAPSE_TEXT = "The civilization collapsed.";
const WIN_TEXT = "The civilization endured.";

// A line summing up several years' harvests by what they did to the
// Population on the whole: each good harvest's gain and each poor one's
// loss (see HARVESTS) added up. More gained than lost reads as good, more
// lost as poor, and even as just enough.
const HARVEST_CHANGE = Object.fromEntries(
  HARVESTS.map(({ kind, change }) => [kind, change]),
);
function harvestSummary(harvests) {
  const net = Object.entries(harvests).reduce(
    (sum, [kind, count]) => sum + count * HARVEST_CHANGE[kind],
    0,
  );
  // Within rounding of even counts as even.
  if (Math.abs(net) < 1e-9) return "The harvests were just enough.";
  return net > 0 ? "The harvests were good." : "The harvests were poor.";
}

// One line of a civilization's history (see historyLines).
function historyLineText(line, won) {
  if (line.end) return won ? WIN_TEXT : COLLAPSE_TEXT;
  if (line.from === line.to) {
    const kind = Object.keys(line.harvests).find((key) => line.harvests[key]);
    return HARVEST_TEXT[kind];
  }
  return harvestSummary(line.harvests);
}

// The Geneses tab's history: a line for each civilization, newest first,
// that opens to its years, latest first: one line a year for the first 100, then one per
// 10 years, then one per 1,000 past year 1,000 (see historyLines). The
// newest is open unless closed; while a civilization plays (`live`), only
// the years it has reached are listed.
function GenesisHistoryMenu({ entries, live }) {
  // Civilizations opened or closed by hand, away from their default.
  const [toggled, setToggled] = useState(() => new Set());
  const newest = entries.at(-1)?.number;
  const toggle = (number) =>
    setToggled((current) => {
      const next = new Set(current);
      if (!next.delete(number)) next.add(number);
      return next;
    });
  return (
    <div id="menu">
      <section className="menu-panel history-panel">
        <div className="history-heading">
          <h2>History</h2>
        </div>
        <ScrollRegion className="history-scroll-region">
          <div id="log">
            {[...entries].reverse().map((entry) => {
              const open = (entry.number === newest) !== toggled.has(entry.number);
              const playing = live?.number === entry.number;
              // Latest year first, under the civilization's line.
              const lines = open
                ? (playing
                    ? historyLines(live.harvests, live.year, false)
                    : historyLines(entry.harvests)
                  ).reverse()
                : [];
              return (
                <Fragment key={"genesis-log-" + entry.number}>
                  <button
                    type="button"
                    className={`log-entry genesis-log-civ${open ? " open" : ""}`}
                    aria-expanded={open}
                    onClick={() => toggle(entry.number)}
                  >
                    <span className="genesis-log-marker" aria-hidden="true">
                      &gt;
                    </span>{" "}
                    Started {entry.name ?? defaultCivilizationName(entry.number)}
                  </button>
                  {lines.map((line) => (
                    <div key={line.from} className="log-entry genesis-log-year">
                      -{" "}
                      {line.from === line.to
                        ? `Year ${formatNumber(line.from)}`
                        : `Years ${formatNumber(line.from)}–${formatNumber(line.to)}`}
                      : {historyLineText(line, entry.won)}
                    </div>
                  ))}
                </Fragment>
              );
            })}
          </div>
        </ScrollRegion>
      </section>
    </div>
  );
}

export function SharedMenu(props) {
  const {
    history,
    historyDroppedCount,
    hasAutoActivity,
    rootEntry,
    showAutos,
    setShowAutos,
    resurfaceArticle,
    quests,
    questStart = null,
    onClaimQuest,
    runningEvent = null,
    eventStart = null,
    showHistory,
    categoryHistory = [],
    showCategoryHistory = false,
    genesisHistory = [],
    genesisLive = null,
    showGenesisHistory = false,
    onOpenRoom,
    onOpenCategoryRoom,
  } = props;

  return (
    <aside className="shared-menu">
      {showHistory && (
        <Menu
          history={history}
          historyDroppedCount={historyDroppedCount}
          hasAutoActivity={hasAutoActivity}
          rootEntry={rootEntry}
          showAutos={showAutos}
          setShowAutos={setShowAutos}
          resurfaceArticle={resurfaceArticle}
        />
      )}
      {showCategoryHistory && (
        <CategoryHistoryMenu
          entries={categoryHistory}
          onOpenRoom={onOpenRoom}
          onOpenCategoryRoom={onOpenCategoryRoom}
        />
      )}
      {showGenesisHistory && (
        <GenesisHistoryMenu entries={genesisHistory} live={genesisLive} />
      )}
      <Quests quests={quests} start={questStart} onClaim={onClaimQuest} />
      <Events running={runningEvent} start={eventStart} />
    </aside>
  );
}

export default Menu;
