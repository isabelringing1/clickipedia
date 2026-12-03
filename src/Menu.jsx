import Log from "./Log";
import Progress from "./Progress";
import Quests from "./Quests";
import Shop from "./Shop";
import ScrollRegion from "./ScrollRegion";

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

function CategoryHistoryMenu({ entries, onEnterRoom }) {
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
                }`}
                key={"category-log-" + entry.seq}
              >
                {entry.kind === "unlock" ? (
                  <>
                    <strong>
                      <a
                        className="log-article category-log-room"
                        onClick={() => onEnterRoom(entry.roomId)}
                      >
                        {entry.label}
                      </a>
                    </strong>{" "}
                    was unlocked!
                  </>
                ) : (
                  <>
                    &gt; {entry.kind === "enter" ? "Entered" : "Left"}{" "}
                    <a
                      className="log-article category-log-room"
                      onClick={() => onEnterRoom(entry.roomId)}
                    >
                      {entry.label}
                    </a>{" "}
                    room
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

// A text link at the top of a side column. `link` is null when the column
// has nowhere to go, which keeps the space but hides the link.
function NavLink({ link, direction, className }) {
  const shown = link != null;
  return (
    <button
      className={`leave-room nav-link ${className}${shown ? "" : " is-hidden"}${
        link?.exit ? " exit-link" : " enter-link"
      }${link?.highlight ? " leave-room-attention" : ""}`}
      type="button"
      onClick={link?.onClick}
      tabIndex={shown ? 0 : -1}
      aria-hidden={!shown}
    >
      {direction === "back" && (
        <>
          <span aria-hidden="true">&lt;</span>{"\u00a0"}
        </>
      )}
      {link?.label ?? "\u00a0"}
      {link?.warning && <span className="room-warning"> !</span>}
      {direction === "forward" && (
        <>
          {"\u00a0"}
          <span aria-hidden="true">&gt;</span>
        </>
      )}
    </button>
  );
}

export function GlobalMenu({
  articles,
  knowledge,
  wisdom,
  showKnowledge,
  showWisdom,
  autos,
  setKnowledge,
  setAutos,
  purchasedItems,
  setPurchasedItems,
  exitAvailable,
  onBuyExit,
  currencies,
  showWisdomCards,
  onBuyWisdomCard,
  navLink,
}) {
  return (
    <aside className="global-menu">
      <NavLink link={navLink} direction="back" className="global-nav-link" />
      <section className="menu-panel global-stats-panel">
        <Progress
          articles={articles}
          knowledge={knowledge}
          wisdom={wisdom}
          autos={autos}
          showKnowledge={showKnowledge}
          showWisdom={showWisdom}
        />
      </section>
      <Shop
        knowledge={knowledge}
        setKnowledge={setKnowledge}
        setAutos={setAutos}
        purchasedItems={purchasedItems}
        setPurchasedItems={setPurchasedItems}
        exitAvailable={exitAvailable}
        onBuyExit={onBuyExit}
        currencies={currencies}
        showWisdomCards={showWisdomCards}
        onBuyWisdomCard={onBuyWisdomCard}
      />
    </aside>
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
    onEnterRoom,
    navLink,
  } = props;

  return (
    <aside className="shared-menu">
      <NavLink
        link={navLink}
        direction="forward"
        className="shared-navigation-link"
      />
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
          onEnterRoom={onEnterRoom}
        />
      )}
      <Quests quests={quests} />
    </aside>
  );
}

export default Menu;
