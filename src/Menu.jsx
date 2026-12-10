import Log from "./Log";
import Progress, { CurrencyStats } from "./Progress";
import { WISDOM_CARDS } from "./wisdomCards.js";
import Quests from "./Quests";
import { shopOffers } from "./Shop";
import ScrollRegion from "./ScrollRegion";
import { categoryCurrency } from "./game/categoryChoices.js";
import { categoryRoomName } from "./Rooms";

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
              <div
                className={`log-entry${
                  entry.kind === "unlock" ? " category-unlock-entry" : ""
                }${
                  entry.kind === "capacity" || entry.kind === "level"
                    ? " room-change-entry"
                    : ""
                }`}
                key={"category-log-" + entry.seq}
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
                  <>{entry.label} Reached</>
                ) : entry.kind === "learn" ? (
                  <>&gt; Learned {entry.label}</>
                ) : (
                  <>
                    &gt; Entered{" "}
                    <RoomLabel
                      label={entry.label}
                      roomId={entry.roomId}
                      onOpenRoom={onOpenRoom}
                      onOpenCategoryRoom={onOpenCategoryRoom}
                    />
                  </>
                )}
              </div>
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
  activeView,
  // The Rooms-tab room the Article tab is showing; Autos bought there go
  // into it.
  currentAutoRoomId = null,
  // The starting room's id while it is the only room, else null.
  onlyAutoRoomId = null,
  // The current room's name, shown above the stats on the Article tab when
  // the player is in a room other than the Starting Room.
  roomTitle = null,
  showEffortUpgrades = false,
  effort = null,
  // Vital Articles' multiplier on every production rate.
  rateMultiplier = 1,
}) {
  // The Articles tab shows the current room's Autos out of its limit, once it
  // has one; every other tab (Rooms, Reconstructions, Epiphanies) shows every
  // Auto bought, with no limit.
  const onRooms = activeView === "topics";
  const showTotalAutos = activeView !== "articles";
  const showAutoCount = showTotalAutos ? autos > 0 : roomAutos > 0;
  const offers = shopOffers({
    knowledge,
    setKnowledge,
    // Autos bought on the Rooms page wait unassigned for the player to put
    // them in rooms, unless the starting room is the only one, when they go
    // straight into it; bought in a room, they go into that room.
    setAutos: (update) =>
      onRooms
        ? onlyAutoRoomId !== null
          ? setAutos(update, { roomId: onlyAutoRoomId })
          : setAutos(update, { assign: false })
        : setAutos(update, { roomId: currentAutoRoomId }),
    autos,
    autoCapacity,
    purchasedItems,
    setPurchasedItems,
    showEffortUpgrades,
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
            effort={effort}
            autoOffer={offers.auto}
            effortOffers={offers.effort}
            rateMultiplier={rateMultiplier}
          />
        </section>
      </aside>
    </>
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
    showHistory,
    categoryHistory = [],
    showCategoryHistory = false,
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
      <Quests quests={quests} />
    </aside>
  );
}

export default Menu;
