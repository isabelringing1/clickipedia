import { useEffect, useRef, useState } from "react";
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
    automationStatus,
    roomId,
    roomLabel,
    setKnowledge,
    setAutos,
    setInfo,
    purchasedItems,
    setPurchasedItems,
    anyBlocked,
    resurfaceArticle,
    leaveRoom,
  } = props;
  const [showAutos, setShowAutos] = useState(autos > 0);
  const previousAutos = useRef(autos);

  useEffect(() => {
    if (previousAutos.current === 0 && autos > 0) {
      setShowAutos(true);
    }
    previousAutos.current = autos;
  }, [autos]);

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
        setInfo={setInfo}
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
    visitedCount,
    articleCount,
    quests,
    hidden,
  } = props;

  return (
    <aside className={`shared-menu${hidden ? " room-closed" : ""}`}>
      <section
        className="menu-panel global-stats-panel"
        aria-label="Global game statistics"
      >
        <Progress
          visitedCount={visitedCount}
          articleCount={articleCount}
          knowledge={knowledge}
          hideBar
        />
      </section>
      <Quests
        quests={quests}
      />
    </aside>
  );
}

export default Menu;
