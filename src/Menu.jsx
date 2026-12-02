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
  showLeaveRoom,
  showCategoriesLink,
  highlightLeaveRoom,
  roomId,
  roomLabel,
  anyBlocked,
  leaveRoom,
  onShowCategories,
}) {
  const showNavigation = showLeaveRoom || showCategoriesLink;
  return (
    <aside className="global-menu">
      <button
        className={`leave-room global-leave-room${
          showNavigation ? "" : " is-hidden"
        }${highlightLeaveRoom ? " leave-room-attention" : ""}`}
        type="button"
        onClick={showCategoriesLink ? onShowCategories : leaveRoom}
        tabIndex={showNavigation ? 0 : -1}
        aria-hidden={!showNavigation}
      >
        <span aria-hidden="true">&lt;</span>{" "}
        {showCategoriesLink
          ? "Categories"
          : roomId === "general"
            ? "Leave Room"
            : `Leave ${roomLabel} Room`}
        {!showCategoriesLink && anyBlocked && (
          <span className="room-warning"> !</span>
        )}
      </button>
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
    hideQuests = false,
    showVitalArticlesLink = true,
    onShowVitalArticles,
  } = props;

  return (
    <aside className="shared-menu">
      <button
        className={`leave-room shared-navigation-link${
          showVitalArticlesLink ? "" : " is-hidden"
        }`}
        type="button"
        onClick={onShowVitalArticles}
        tabIndex={showVitalArticlesLink ? 0 : -1}
        aria-hidden={!showVitalArticlesLink}
      >
        Vital Articles <span aria-hidden="true">&gt;</span>
      </button>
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
      {!hideQuests && (
        <Quests
          quests={quests}
        />
      )}
    </aside>
  );
}

export default Menu;
