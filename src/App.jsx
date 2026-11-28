import { useState, useEffect, useRef, useCallback } from "react";
import { SpinnerCircularFixed } from "spinners-react";
import questsJson from "./quests.json";

import Article from "./Article";
import Menu, { SharedMenu } from "./Menu";
import TopicTaxonomy from "./TopicTaxonomy";
import VitalArticles from "./VitalArticles";
import Logo from "/Logo.png";
import Debug from "./Debug";
import Error from "./Error";
import Info from "./Info";

import { evictWikiPage } from "./util.js";
import { RoomAutomationRunner } from "./game/automation.js";
import { BootError, bootGame } from "./game/boot.js";
import { isPassageArticle } from "./game/passageQuest.js";
import { TitleFeed } from "./game/titleFeed.js";
import { Checkpointer } from "./save/checkpointer.js";
import { SaveError } from "./save/saveFormat.js";
import { GraphError } from "./wikiGraph/client.js";
import { nextAutoCard } from "./shopCards.js";

import "./style/App.css";
import "./style/Wikipedia.css";
import "./style/ReactResizable.css";

const questList = questsJson["quests"];
const regularQuestList = questList.filter((quest) => quest.id !== "door-quest");
const LEGACY_SAVE_KEY = "clickipedia";
// Article popups kept on screen; older ones remain in History. Dormant
// windows are deliberately few because every large Wikipedia article already
// gives the browser thousands of DOM nodes to manage.
const MAX_POPUPS = 16;
const MAX_PLAYER_TRAIL = 200;
const AUTOMATION_UI_INTERVAL_MS = 250;
// Title lookup is allowed one new metadata download per second, so matching
// the reveal cadence to it produces an even stream instead of a four-window
// burst followed by gaps.
const TITLE_WINDOW_INTERVAL_MS = 1000;

function lastPlayerOpenedArticle(room) {
  const availableArticles = new Set(
    room.history
      .filter((entry) => entry.kind === "article")
      .map((entry) => entry.seq),
  );
  availableArticles.add(0);

  for (let index = room.history.length - 1; index >= 0; index -= 1) {
    const entry = room.history[index];
    if (
      entry.kind === "reopen" &&
      availableArticles.has(entry.articleSeq)
    ) {
      return entry.articleSeq;
    }
    if (entry.kind === "article" && entry.source !== "auto") {
      return entry.seq;
    }
  }
  return 0;
}

const isAnything = () => true;
const hasTopic = (mask, index) =>
  typeof mask === "bigint"
    ? (mask & (1n << BigInt(index))) !== 0n
    : Boolean(mask?.[index]);

// Saved quests keep a copy of their definition; prefer the current one.
function refreshQuests(quests) {
  return Object.fromEntries(
    Object.entries(quests).map(([id, entry]) => {
      const latestQuest = questList.find((quest) => quest.id == id);
      return [id, latestQuest ? { ...entry, quest: latestQuest } : entry];
    }),
  );
}

function describeBootError(error) {
  if (error instanceof BootError || error instanceof SaveError) {
    return error.message;
  }
  if (error instanceof GraphError) {
    if (error.code === "network" || error.code === "http") {
      return "Could not load the Wikipedia link graph. Check your connection and try again.";
    }
    return error.message;
  }
  return "Something went wrong while starting the game.";
}

function App() {
  const [boot, setBoot] = useState({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    bootGame().then(
      (session) => {
        session.game.quests = refreshQuests(session.game.quests);
        if (!cancelled) {
          setBoot({ status: "ready", session });
        }
      },
      (error) => {
        console.error("Could not start the game:", error);
        if (!cancelled) {
          setBoot({ status: "error", error });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  if (boot.status === "ready") {
    return <Game session={boot.session} />;
  }

  const error = boot.status === "error" ? boot.error : null;
  // Only a save that cannot be read is worth erasing; a network problem is
  // not fixed by throwing progress away.
  const store = error instanceof SaveError ? error.store : null;

  return (
    <div id="content">
      <div className="boot-screen">
        <img src={Logo} className="boot-logo" alt="Clickipedia" />
        {error == null && (
          <SpinnerCircularFixed
            thickness={150}
            color={"#8d8d8dff"}
            secondaryColor={"#d5d5d5ff"}
          />
        )}
        {error != null && (
          <>
            <div className="boot-message">{describeBootError(error)}</div>
            <div className="info-actions">
              <button
                className="info-action"
                onClick={() => {
                  setBoot({ status: "loading" });
                  setAttempt(attempt + 1);
                }}
              >
                Try again
              </button>
              {store && (
                <button
                  className="reset-button"
                  onClick={async () => {
                    if (
                      window.confirm(
                        "Erase the saved game and start over? This cannot be undone.",
                      )
                    ) {
                      await store.clear();
                      location.reload();
                    }
                  }}
                >
                  Reset Game
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// Mirrors one field of the save's game state into React. The save object is
// the source of truth: updates apply to it synchronously, so rapid updates
// from automation and clicks never work from a stale value, and a checkpoint
// always sees current data.
function useGameField(session, checkpointer, field, isValid = isAnything) {
  const [value, setValue] = useState(session.game[field]);
  const set = useCallback(
    (update) => {
      const game = session.game;
      const next = typeof update === "function" ? update(game[field]) : update;
      if (Object.is(next, game[field])) {
        return;
      }
      if (!isValid(next)) {
        console.error(`Ignored invalid value for ${field}:`, next);
        return;
      }
      game[field] = next;
      setValue(next);
      checkpointer.markDirty();
    },
    [session, checkpointer, field, isValid],
  );
  // Automation mutates the live save immediately, then calls this at a
  // slower display cadence. Saves stay exact without making React repaint for
  // every crawler batch.
  const sync = useCallback(() => {
    setValue(session.game[field]);
  }, [session, field]);
  return [value, set, sync];
}

function Game({ session }) {
  const [checkpointer] = useState(
    () => new Checkpointer({ save: () => session.save() }),
  );
  const [knowledge, setKnowledge, syncKnowledge] = useGameField(
    session,
    checkpointer,
    "knowledge",
    Number.isFinite,
  );
  const [quests, setQuests] = useGameField(session, checkpointer, "quests");
  const [, setHasLeftGeneralRoom] = useGameField(
    session,
    checkpointer,
    "hasLeftGeneralRoom",
    (value) => typeof value === "boolean",
  );
  const [doorUnlocked, setDoorUnlocked] = useGameField(
    session,
    checkpointer,
    "doorUnlocked",
    (value) => typeof value === "boolean",
  );
  const [showAutos, setShowAutos] = useGameField(
    session,
    checkpointer,
    "showAutos",
    (value) => typeof value === "boolean",
  );
  const [activeRoomId, setActiveRoomId] = useState(() =>
    session.rooms[session.game.lastRoomId]
      ? session.game.lastRoomId
      : "general",
  );
  const [, setRoomRevision] = useState(0);
  const activeRoom = session.room(activeRoomId);
  const topicCounts = Object.fromEntries(
    (session.graph.manifest.topics?.catalog ?? []).map((topic) => [
      topic.id,
      topic.count,
    ]),
  );
  const rootEntry = {
    seq: 0,
    kind: "article",
    ordinal: activeRoom.root.ordinal,
    title: activeRoom.root.title,
    spawn: 0,
  };
  const [history, setHistory] = useState(activeRoom.history);
  const [visitedCount, setVisitedCount] = useState(session.visitedCount);
  const [automationStatuses, setAutomationStatuses] = useState({});
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [activeView, setActiveView] = useState(() =>
    session.game.doorUnlocked && session.game.lastView === "topics"
      ? "topics"
      : "articles",
  );
  const [roomOrigin, setRoomOrigin] = useState({ x: "50%", y: "50%" });

  // Articles are identified by their history sequence number; 0 is the
  // starting article, which is always present.
  const [currentArticle, setCurrentArticle] = useState(() =>
    lastPlayerOpenedArticle(activeRoom),
  );
  const [closedArticles, setClosedArticles] = useState(() => new Set());

  const currentArticleRef = useRef(currentArticle);
  const closedArticlesRef = useRef(closedArticles);
  const playerArticleHistory = useRef([0, currentArticle]);
  const articleScrollPositions = useRef(new Map());
  const automationUiTimer = useRef(null);
  const activeRoomIdRef = useRef(activeRoomId);

  const selectArticle = useCallback((seq) => {
    currentArticleRef.current = seq;
    setCurrentArticle(seq);
  }, []);

  // Adds entries to the bounded history, keeping the article being read.
  const pushHistory = useCallback(
    (items, keepSeq = currentArticleRef.current) => {
      const room = session.room(activeRoomIdRef.current);
      const added = session.addHistory(
        activeRoomIdRef.current,
        items,
        keepSeq,
      );
      const live = new Set(room.history.map((entry) => entry.seq));
      live.add(0);
      playerArticleHistory.current = playerArticleHistory.current
        .filter((seq) => live.has(seq))
        .slice(-MAX_PLAYER_TRAIL);
      setClosedArticles((closed) => {
        const kept = [...closed].filter((seq) => live.has(seq));
        const next = kept.length == closed.size ? closed : new Set(kept);
        closedArticlesRef.current = next;
        return next;
      });
      setHistory(room.history);
      checkpointer.markDirty();
      return added;
    },
    [session, checkpointer],
  );

  const updateActiveRoom = useCallback(
    (field, update) => {
      const room = session.room(activeRoomIdRef.current);
      const next = typeof update === "function" ? update(room[field]) : update;
      if (!Object.is(next, room[field])) {
        room[field] = next;
        setRoomRevision((value) => value + 1);
        checkpointer.markDirty();
      }
    },
    [session, checkpointer],
  );

  useEffect(() => {
    setQuests((current) => {
      const firstTwoComplete = regularQuestList
        .slice(0, 2)
        .every((quest) => current[quest.id]?.complete);
      for (const quest of questList) {
        const regularQuestIndex = regularQuestList.findIndex(
          (regularQuest) => regularQuest.id === quest.id,
        );
        const eligible = quest.triggerAutos !== undefined
          ? !doorUnlocked &&
            (session.rooms.general.autos >= quest.triggerAutos ||
              firstTwoComplete)
          : quest.trigger <= knowledge &&
            (regularQuestIndex < 2 || doorUnlocked);
        if (eligible && !current[quest.id]) {
          return { ...current, [quest.id]: { complete: false, quest: quest } };
        }
      }
      return current;
    });
  }, [
    knowledge,
    doorUnlocked,
    session,
    session.rooms.general.autos,
    setQuests,
  ]);

  // Automation: open articles by following links in the stored graph.
  useEffect(() => {
    const titleFeeds = new Map();
    const feedFor = (roomId) => {
      let feed = titleFeeds.get(roomId);
      if (!feed) {
        feed = new TitleFeed({
          lookup: (ordinal) => session.titleOf(ordinal),
          shardOf: (ordinal) => session.graph.metadataShardOf(ordinal),
          isShardCached: (shard) => session.graph.isMetadataShardCached(shard),
          deliveryIntervalMs: TITLE_WINDOW_INTERVAL_MS,
          onTitles: (found) => {
            session.addHistory(
              roomId,
              found.map((entry) => ({
                kind: "article",
                source: "auto",
                ...entry,
              })),
            );
            if (activeRoomIdRef.current === roomId) {
              setHistory([...session.room(roomId).history]);
            }
            checkpointer.markDirty();
          },
        });
        titleFeeds.set(roomId, feed);
      }
      return feed;
    };
    const flushUi = () => {
      automationUiTimer.current = null;
      syncKnowledge();
      setVisitedCount(session.visitedCount);
      setRoomRevision((value) => value + 1);
    };
    const scheduleUi = () => {
      if (automationUiTimer.current === null) {
        automationUiTimer.current = setTimeout(flushUi, AUTOMATION_UI_INTERVAL_MS);
      }
    };
    const runner = new RoomAutomationRunner({
      getRooms: () =>
        Object.values(session.rooms).map((room) => ({
          id: room.id,
          room,
          crawler: session.crawlers.get(room.id),
        })),
      onOpened: (roomId, ordinals) => {
        // The save is updated synchronously; only its React mirror is
        // throttled. Hiding or closing the page therefore cannot lose opens.
        for (const ordinal of ordinals) {
          session.recordAutomatedOpen(roomId, ordinal);
        }
        checkpointer.markDirty();
        scheduleUi();
        feedFor(roomId).push(ordinals);
      },
      onStatus: (roomId, status) => {
        const room = session.room(roomId);
        room.blocked = status === "idle" && room.autos > 0;
        setAutomationStatuses((current) => ({ ...current, [roomId]: status }));
        setRoomRevision((value) => value + 1);
        checkpointer.markDirty();
      },
    });
    runner.start();
    return () => {
      runner.stop();
      for (const feed of titleFeeds.values()) feed.stop();
      if (automationUiTimer.current !== null) {
        clearTimeout(automationUiTimer.current);
        automationUiTimer.current = null;
      }
    };
  }, [session, checkpointer, syncKnowledge]);

  // Save when the page is hidden or closed; other saves are debounced.
  useEffect(() => {
    const flush = () => {
      checkpointer.flush();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState == "hidden") {
        flush();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", flush);
    };
  }, [checkpointer]);

  const reset = async () => {
    if (
      !window.confirm("Erase all progress and start over? This cannot be undone.")
    ) {
      return;
    }
    await checkpointer.dispose();
    await session.store.clear();
    localStorage.removeItem(LEGACY_SAVE_KEY);
    location.reload();
  };

  const exportSave = () => {
    const text = session.exportText();
    const url = URL.createObjectURL(
      new Blob([text], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `clickipedia-save-${session.snapshotId}-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Resolves to a message when the file cannot be used.
  const importSave = async (file) => {
    let record;
    try {
      record = await session.prepareImport(await file.text());
    } catch (importError) {
      console.error("Could not import the save:", importError);
      if (importError instanceof SaveError) {
        return importError.message;
      }
      if (importError instanceof GraphError && !importError.transient) {
        return "That save uses a Wikipedia snapshot that is not available here.";
      }
      return "Could not check that save. Check your connection and try again.";
    }
    if (
      !window.confirm(
        "Replace your current game with the imported save? This cannot be undone.",
      )
    ) {
      return null;
    }
    await checkpointer.dispose();
    await session.store.write(record);
    location.reload();
    return null;
  };

  const resurfaceArticle = useCallback(
    (id) => {
      const room = session.room(activeRoomIdRef.current);
      const article =
        id === 0
          ? room.root
          : room.history.find(
              (entry) => entry.kind === "article" && entry.seq === id,
            );
      if (!article) return;

      pushHistory(
        [
          {
            kind: "reopen",
            articleSeq: id,
            ordinal: article.ordinal,
            title: article.title,
          },
        ],
        id,
      );
      setClosedArticles((closed) => {
        if (!closed.has(id)) {
          return closed;
        }
        const nextClosed = new Set(closed);
        nextClosed.delete(id);
        closedArticlesRef.current = nextClosed;
        return nextClosed;
      });
      playerArticleHistory.current.push(id);
      selectArticle(id);
    },
    [session, pushHistory, selectArticle],
  );

  const closeArticle = useCallback((id, topic) => {
    evictWikiPage(topic);
    const nextClosed = new Set(closedArticlesRef.current).add(id);
    closedArticlesRef.current = nextClosed;
    setClosedArticles(nextClosed);
    playerArticleHistory.current = playerArticleHistory.current.filter(
      (articleId) => articleId != id,
    );

    if (id == currentArticleRef.current) {
      const previousArticle = [...playerArticleHistory.current]
        .reverse()
        .find((articleId) => !nextClosed.has(articleId));
      selectArticle(previousArticle ?? 0);
    }
  }, [selectArticle]);

  const processSelfLink = useCallback(() => {
    setError("Link leads to current article.");
  }, []);
  const processInvalidArticle = useCallback(() => {
    setError("Non-article link clicked.");
  }, []);

  const enterTopicRoom = useCallback((roomId, target) => {
    const room = session.rooms[roomId];
    if (!room) return;
    const viewport = target.closest(".view-viewport");
    if (viewport) {
      const viewportRect = viewport.getBoundingClientRect();
      const topicRect = target.getBoundingClientRect();
      setRoomOrigin({
        x: `${topicRect.left + topicRect.width / 2 - viewportRect.left}px`,
        y: `${topicRect.top + topicRect.height / 2 - viewportRect.top}px`,
      });
    }
    if (room.newlyUnlocked) {
      room.newlyUnlocked = false;
      setRoomRevision((value) => value + 1);
      checkpointer.markDirty();
    }
    activeRoomIdRef.current = roomId;
    session.game.lastRoomId = roomId;
    session.game.lastView = "articles";
    checkpointer.markDirty();
    setActiveRoomId(roomId);
    setHistory(room.history);
    const nextCurrent = lastPlayerOpenedArticle(room);
    currentArticleRef.current = nextCurrent;
    setCurrentArticle(nextCurrent);
    closedArticlesRef.current = new Set();
    setClosedArticles(new Set());
    playerArticleHistory.current = [0, nextCurrent];
    setActiveView("articles");
  }, [session, checkpointer]);

  const leaveRoom = useCallback(() => {
    if (activeRoomId === "general") {
      setHasLeftGeneralRoom(true);
    }
    session.game.lastRoomId = activeRoomId;
    session.game.lastView = "topics";
    checkpointer.markDirty();
    setInfo("");
    setActiveView("topics");
  }, [activeRoomId, session, checkpointer, setHasLeftGeneralRoom]);

  const buyTopicAuto = useCallback(
    (roomId, card) => {
      setKnowledge((currentKnowledge) => {
        const room = session.rooms[roomId];
        const nextCard = room ? nextAutoCard(room.purchasedItems) : null;
        if (
          !room ||
          room.newlyUnlocked ||
          nextCard?.id !== card.id ||
          currentKnowledge < card.cost
        ) {
          return currentKnowledge;
        }
        room.autos += 1;
        room.purchasedItems = {
          ...room.purchasedItems,
          [card.id]: true,
        };
        setRoomRevision((value) => value + 1);
        checkpointer.markDirty();
        return currentKnowledge - card.cost;
      });
    },
    [session, setKnowledge, checkpointer],
  );

  // The player followed a link to `title` from the article `fromOrdinal`.
  const openLink = useCallback(async (title, fromOrdinal) => {
    let result;
    try {
      result = await session.openLink(
        activeRoomIdRef.current,
        title,
        fromOrdinal,
      );
    } catch (linkError) {
      if (!(linkError instanceof GraphError)) {
        throw linkError;
      }
      console.error("Could not resolve the link:", linkError);
      setError("Link graph unreachable. Try again.");
      return;
    }

    if (result.status == "missing") {
      setError("Article is not in this snapshot.");
    } else if (result.status == "self") {
      processSelfLink();
    } else if (result.status == "seen") {
      const unlockedRooms = result.unlocked.map((id) => session.room(id));
      if (unlockedRooms.length > 0) {
        setRoomRevision((value) => value + 1);
        checkpointer.markDirty();
      }
      const [entry] = pushHistory([
        {
          kind: "article",
          ordinal: result.ordinal,
          title: result.title,
          alreadyOpened: true,
          ...(unlockedRooms.length > 0
            ? {
                unlockedTopics: unlockedRooms.map((unlockedRoom) => ({
                  id: unlockedRoom.id,
                  label: unlockedRoom.label,
                })),
              }
            : {}),
          ...(result.unblockedAutos ? { unblockedAutos: true } : {}),
        },
      ]);
      playerArticleHistory.current.push(entry.seq);
      selectArticle(entry.seq);
    } else {
      const room = session.room(activeRoomIdRef.current);
      if (
        room.topicIndex !== null &&
        hasTopic(result.topicMask, room.topicIndex)
      ) {
        room.topicOpenedCount += 1;
      }
      if (result.globalNew) {
        room.knowledge += 1;
        setKnowledge((current) => current + 1);
      }
      setVisitedCount(session.visitedCount);
      setRoomRevision((value) => value + 1);
      checkpointer.markDirty();
      const unlockedRooms = result.unlocked.map((id) => session.room(id));
      const [entry] = pushHistory([
        {
          kind: "article",
          ordinal: result.ordinal,
          title: result.title,
          ...(!result.globalNew ? { alreadyOpened: true } : {}),
          ...(unlockedRooms.length > 0
            ? {
                unlockedTopics: unlockedRooms.map((unlockedRoom) => ({
                  id: unlockedRoom.id,
                  label: unlockedRoom.label,
                })),
              }
            : {}),
        },
      ]);
      playerArticleHistory.current.push(entry.seq);
      selectArticle(entry.seq);
    }
  }, [
    session,
    setKnowledge,
    pushHistory,
    selectArticle,
    processSelfLink,
    checkpointer,
  ]);

  const checkForQuest = useCallback(async (
    categories,
    articleSeq,
    articleTitle,
    articleOrdinal,
  ) => {
    const current = session.game.quests;
    const doorQuest = current["door-quest"];
    if (
      !session.game.doorUnlocked &&
      doorQuest &&
      await isPassageArticle(articleTitle, categories)
    ) {
      let nextQuests = current;
      if (!doorQuest.complete) {
        nextQuests = {
          ...current,
          "door-quest": { ...doorQuest, complete: true },
        };
      }
      const secondQuest = regularQuestList[1];
      const thirdQuest = regularQuestList[2];
      if (
        current[secondQuest?.id]?.complete &&
        thirdQuest &&
        !nextQuests[thirdQuest.id]
      ) {
        nextQuests = {
          ...nextQuests,
          [thirdQuest.id]: { complete: false, quest: thirdQuest },
        };
      }
      if (nextQuests !== current) {
        setQuests(nextQuests);
      }
      session.unlockArchitectureRoom({
        ordinal: articleOrdinal,
        title: articleTitle,
      });
      setDoorUnlocked(true);
      setRoomRevision((value) => value + 1);
      checkpointer.markDirty();
      pushHistory([
        { kind: "door", articleSeq, title: articleTitle },
      ]);
      setInfo("passageway");
      return true;
    }
    for (const id of Object.keys(current)) {
      const questEntry = current[id];
      if (questEntry.complete) {
        continue;
      }
      const latestQuest =
        questList.find((quest) => quest.id == questEntry.quest.id) ??
        questEntry.quest;

      if (categories.includes(latestQuest.category)) {
        const nextQuests = {
          ...current,
          [id]: { ...questEntry, complete: true },
        };
        const questIndex = regularQuestList.findIndex(
          (quest) => quest.id === latestQuest.id,
        );
        const nextQuest = regularQuestList[questIndex + 1];
        if (
          nextQuest &&
          !nextQuests[nextQuest.id] &&
          (questIndex < 1 || session.game.doorUnlocked)
        ) {
          nextQuests[nextQuest.id] = {
            complete: false,
            quest: nextQuest,
          };
        }
        setQuests(nextQuests);
        setKnowledge((value) => value + latestQuest.reward);
        session.room(activeRoomIdRef.current).knowledge += latestQuest.reward;
        setRoomRevision((value) => value + 1);
        console.log("Quest complete: " + questEntry.quest.id);
        pushHistory([{ kind: "quest", articleSeq, title: articleTitle }]);
        return true;
      }
    }
    return false;
  }, [
    session,
    setQuests,
    setKnowledge,
    setDoorUnlocked,
    pushHistory,
    checkpointer,
  ]);

  const articles = history.filter((entry) => entry.kind == "article");
  const recentArticles = new Set(
    articles.slice(-MAX_POPUPS).map((entry) => entry.seq),
  );
  return (
    <div id="content">
      <Debug
        autos={activeRoom.autos}
        setAutos={(update) => updateActiveRoom("autos", update)}
        activeView={activeView}
        onToggleVitalArticles={() =>
          setActiveView((view) => (view === "vital" ? "topics" : "vital"))
        }
      />
      <Info
        info={info}
        setInfo={setInfo}
        reset={reset}
        exportSave={exportSave}
        importSave={importSave}
        snapshot={session.graph.manifest}
        savesPersist={session.store.persistent}
        leaveRoom={leaveRoom}
      />
      <Error message={error} setMessage={setError} />

      <div className="game-shell">
        <div className="game-header">
          <div className="game-header-brand">
            <button
              className="info-button"
              onClick={() => {
                setInfo("info");
              }}
              aria-label="About Clickipedia"
            >
              ?
            </button>
            <img src={Logo} className="game-logo" alt="Clickipedia" />
          </div>
        </div>

        <div
          className={`view-viewport ${activeView}`}
          style={{
            "--room-origin-x": roomOrigin.x,
            "--room-origin-y": roomOrigin.y,
          }}
        >
          <div className={`view-track ${activeView}`}>
            <div
              className="articles-view"
              aria-hidden={activeView !== "articles"}
              inert={activeView !== "articles"}
            >
              <section className="article-left">
                <Menu
                  key={activeRoomId}
                  history={history}
                  historyDroppedCount={activeRoom.historyDroppedCount}
                  hasAutoActivity={activeRoom.hasAutoActivity}
                  doorUnlocked={doorUnlocked}
                  rootEntry={rootEntry}
                  knowledge={knowledge}
                  autos={activeRoom.autos}
                  showAutos={showAutos}
                  automationStatus={
                    automationStatuses[activeRoomId] ?? "running"
                  }
                  roomId={activeRoomId}
                  roomLabel={activeRoom.label}
                  setKnowledge={setKnowledge}
                  setAutos={(update) => updateActiveRoom("autos", update)}
                  setShowAutos={setShowAutos}
                  purchasedItems={activeRoom.purchasedItems}
                  setPurchasedItems={(update) =>
                    updateActiveRoom("purchasedItems", update)
                  }
                  anyBlocked={Object.values(session.rooms).some(
                    (room) => room.blocked,
                  )}
                  resurfaceArticle={resurfaceArticle}
                  leaveRoom={leaveRoom}
                />
              </section>
              <main className="game-stage" id="game-stage">
                {[rootEntry, ...articles].map((entry) => {
                  const id = entry.seq;
                  const scrollKey = `${activeRoomId}:${id}`;
                  let scrollPositionRef =
                    articleScrollPositions.current.get(scrollKey);
                  if (!scrollPositionRef) {
                    scrollPositionRef = { current: 0 };
                    articleScrollPositions.current.set(
                      scrollKey,
                      scrollPositionRef,
                    );
                  }
                  if (
                    closedArticles.has(id) ||
                    (id != 0 && id != currentArticle && !recentArticles.has(id))
                  ) {
                    //don't render more than 50
                    return null;
                  }
                  return (
                    <Article
                      isCurrent={id == currentArticle && id != 0}
                      topic={entry.title}
                      ordinal={entry.ordinal}
                      key={`${activeRoomId}-article-${id}`}
                      id={id}
                      scrollPositionRef={scrollPositionRef}
                      spawnIndex={entry.spawn}
                      stackIndex={id}
                      resurfaceArticle={resurfaceArticle}
                      closeArticle={closeArticle}
                      processInvalidArticle={processInvalidArticle}
                      openLink={openLink}
                      checkForQuest={checkForQuest}
                      processSelfLink={processSelfLink}
                    />
                  );
                })}
              </main>
            </div>
            <SharedMenu
              knowledge={knowledge}
              quests={quests}
              hidden={activeView !== "articles"}
              hideQuests={activeView === "vital"}
              showVitalArticlesLink={activeView === "topics"}
              onShowVitalArticles={() => setActiveView("vital")}
            />
            <section
              className="topics-view"
              aria-label="Topics"
              aria-hidden={activeView !== "topics"}
              inert={activeView !== "topics"}
            >
              <TopicTaxonomy
                onSelectTopic={enterTopicRoom}
                onBuyAuto={buyTopicAuto}
                knowledge={knowledge}
                rooms={session.rooms}
                topicCounts={topicCounts}
                globalVisitedCount={visitedCount}
                articleCount={session.articleCount}
              />
            </section>
            <section
              className="vital-view"
              aria-label="Vital Articles"
              aria-hidden={activeView !== "vital"}
              inert={activeView !== "vital"}
            >
              <VitalArticles onShowCategories={() => setActiveView("topics")} />
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
