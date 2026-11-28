import Log from "./Log";
import Progress, { AutomationStatus } from "./Progress";
import Quests from "./Quests";
import Shop from "./Shop";
import ScrollRegion from "./ScrollRegion";

function Menu(props) {
  const {
    history,
    historyDroppedCount,
    hasAutoActivity,
    doorUnlocked,
    rootEntry,
    knowledge,
    autos,
    showAutos,
    automationStatus,
    roomId,
    roomLabel,
    setKnowledge,
    setAutos,
    setShowAutos,
    purchasedItems,
    setPurchasedItems,
    anyBlocked,
    resurfaceArticle,
    leaveRoom,
  } = props;

  return (
    <div id="menu">
      {doorUnlocked && (
        <button className="leave-room" type="button" onClick={leaveRoom}>
          <span aria-hidden="true">&lt;</span>{" "}
          {roomId === "general" ? "Leave Room" : `Leave ${roomLabel} Room`}
          {anyBlocked && <span className="room-warning"> !</span>}
        </button>
      )}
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

      {(roomId !== "general" || autos > 0) && (
        <section className="menu-panel auto-panel">
          <AutomationStatus
            autos={autos}
            automationStatus={automationStatus}
            showZero={roomId !== "general"}
          />
        </section>
      )}
      <Shop
        knowledge={knowledge}
        setKnowledge={setKnowledge}
        setAutos={setAutos}
        purchasedItems={purchasedItems}
        setPurchasedItems={setPurchasedItems}
        roomId={roomId}
        roomLabel={roomLabel}
      />
    </div>
  );
}

export function SharedMenu(props) {
  const {
    knowledge,
    quests,
    hidden,
    hideQuests = false,
    showVitalArticlesLink = true,
    onShowVitalArticles,
  } = props;

  return (
    <aside className={`shared-menu${hidden ? " room-closed" : ""}`}>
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
      <section
        className="menu-panel global-stats-panel"
        aria-label="Global game statistics"
      >
        <Progress
          knowledge={knowledge}
        />
      </section>
      {!hideQuests && <Quests quests={quests} />}
    </aside>
  );
}

export default Menu;
