import { useState, useEffect, useRef, useCallback } from "react";
import { SpinnerCircularFixed } from "spinners-react";
import questsJson from "./quests.json";

import Article from "./Article";
import { GlobalMenu, SharedMenu } from "./Menu";
import TopicTaxonomy from "./TopicTaxonomy";
import VitalArticles from "./VitalArticles";
import VitalArticleSequence from "./VitalArticleSequence";
import { getVitalArticleSequence } from "./vitalArticleSequences.js";
import { WISDOM_PER_CARD, canAffordCurrencies } from "./wisdomCards.js";
import Logo from "/Logo.png";
import Debug from "./Debug";
import Error from "./Error";
import Info from "./Info";

import { evictWikiPage } from "./util.js";
import { RoomAutomationRunner } from "./game/automation.js";
import { BootError, bootGame } from "./game/boot.js";
import { TitleFeed } from "./game/titleFeed.js";
import { Checkpointer } from "./save/checkpointer.js";
import { SaveError } from "./save/saveFormat.js";
import { GraphError } from "./wikiGraph/client.js";
import "./style/App.css";
import "./style/Wikipedia.css";
import "./style/ReactResizable.css";

const questList = questsJson["quests"];
const regularQuestList = questList;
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
// Moving between a room and the categories. Leaving: the room steps back and
// dims, then slides off to the left while the categories slide in from the
// right. Entering plays the same thing backwards. Keep in step with the
// leave-* and enter-* timings in App.css.
const ROOM_STEP_MS = 240;
const ROOM_SLIDE_MS = 560;

function prefersReducedMotion() {
  return (
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
}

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
  const [articles, , syncArticles] = useGameField(
    session,
    checkpointer,
    "articles",
    (value) => Number.isInteger(value) && value >= 0,
  );
  // Category currencies are one object that opens update in place, so the
  // React copy is refreshed from it rather than set directly.
  const [currencies, setCurrencies] = useState(() => ({
    ...session.game.currencies,
  }));
  const syncCurrencies = useCallback(() => {
    setCurrencies({ ...session.game.currencies });
  }, [session]);
  const [wisdom, setWisdom] = useGameField(
    session,
    checkpointer,
    "wisdom",
    (value) => Number.isFinite(value) && value >= 0,
  );
  const [understoodVitalArticles, setUnderstoodVitalArticles] = useGameField(
    session,
    checkpointer,
    "understoodVitalArticles",
    (value) => value !== null && typeof value === "object",
  );
  const [viewedVitalArticleSequences, setViewedVitalArticleSequences] =
    useGameField(
      session,
      checkpointer,
      "viewedVitalArticleSequences",
      (value) => value !== null && typeof value === "object",
    );
  const [debugWisdomUnlocked, setDebugWisdomUnlocked] = useState(false);
  const setDebugWisdom = useCallback(
    (value) => {
      setWisdom(value);
      setDebugWisdomUnlocked(true);
    },
    [setWisdom],
  );
  const [autos, setAutos] = useGameField(
    session,
    checkpointer,
    "autos",
    (value) => Number.isInteger(value) && value >= 0,
  );
  const [quests, setQuests] = useGameField(session, checkpointer, "quests");
  const [hasLeftGeneralRoom, setHasLeftGeneralRoom] = useGameField(
    session,
    checkpointer,
    "hasLeftGeneralRoom",
    (value) => typeof value === "boolean",
  );
  const [hasOpenedVitalArticles, setHasOpenedVitalArticles] = useGameField(
    session,
    checkpointer,
    "hasOpenedVitalArticles",
    (value) => typeof value === "boolean",
  );
  const [doorUnlocked, , syncDoorUnlocked] = useGameField(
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
  // Entering and leaving rooms happen here; unlocks are recorded by the
  // session and shown on the next render (unlocks bump the room revision).
  const categoryHistory = [...(session.game.categoryHistory ?? [])];
  const recordCategoryEvent = useCallback(
    (kind, room) => {
      session.addCategoryHistory(kind, room);
      setRoomRevision((value) => value + 1);
      checkpointer.markDirty();
    },
    [session, checkpointer],
  );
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
  const [, setAutomationStatuses] = useState({});
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [activeVitalSequence, setActiveVitalSequence] = useState(null);
  const [activeView, setActiveView] = useState(() =>
    session.game.doorUnlocked && session.game.lastView === "topics"
      ? "topics"
      : "articles",
  );
  // null, or the current step of a room <-> categories animation (see
  // ROOM_STEP_MS). Each step is also a class on the view viewport.
  const [navPhase, setNavPhase] = useState(null);
  const navPhaseRef = useRef(null);
  const navTimers = useRef([]);
  const setNavStep = useCallback((phase) => {
    navPhaseRef.current = phase;
    setNavPhase(phase);
  }, []);
  const cancelNavAnimation = useCallback(() => {
    navTimers.current.forEach(clearTimeout);
    navTimers.current = [];
    setNavStep(null);
  }, [setNavStep]);
  // Starts at `first`, then runs each [delay, phase] in turn. `settleAfter`
  // ms after the last one comes a quiet "nav-settle" frame, so the hidden
  // view can return to its resting state without animating.
  const playNavSteps = useCallback(
    (first, steps, settleAfter) => {
      navTimers.current.forEach(clearTimeout);
      navTimers.current = [];
      setNavStep(first);
      let elapsed = 0;
      for (const [delay, step] of [
        ...steps,
        [settleAfter, () => setNavStep("nav-settle")],
        [60, () => setNavStep(null)],
      ]) {
        elapsed += delay;
        navTimers.current.push(setTimeout(step, elapsed));
      }
    },
    [setNavStep],
  );
  useEffect(() => () => navTimers.current.forEach(clearTimeout), []);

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

  const updateGlobalPurchases = useCallback(
    (update) => {
      const general = session.rooms.general;
      const next =
        typeof update === "function" ? update(general.purchasedItems) : update;
      if (!Object.is(next, general.purchasedItems)) {
        general.purchasedItems = next;
        setRoomRevision((value) => value + 1);
        checkpointer.markDirty();
      }
    },
    [session, checkpointer],
  );

  const understandVitalArticle = useCallback(
    (label, cost) => {
      const items = getVitalArticleSequence(label);
      const startSequence = () => {
        if (!items) return;
        if (!viewedVitalArticleSequences[label]) {
          setViewedVitalArticleSequences((current) => ({
            ...current,
            [label]: true,
          }));
        }
        setActiveVitalSequence({ label, items });
      };

      if (session.game.understoodVitalArticles[label]) {
        startSequence();
        return;
      }
      if (session.game.wisdom < cost) {
        return;
      }
      setWisdom((current) => Math.round((current - cost) * 100) / 100);
      setUnderstoodVitalArticles((current) => ({
        ...current,
        [label]: true,
      }));
      startSequence();
    },
    [
      session,
      setWisdom,
      setUnderstoodVitalArticles,
      viewedVitalArticleSequences,
      setViewedVitalArticleSequences,
    ],
  );

  const completeVitalArticleSequence = useCallback(() => {
    setActiveVitalSequence(null);
  }, []);

  useEffect(() => {
    setQuests((current) => {
      // Older saves may hold unfinished quests that no longer exist (the
      // "find a way out" quest and the "Unlock N categories" quests).
      const retired = Object.keys(current).filter(
        (id) =>
          !current[id].complete && !questList.some((quest) => quest.id === id),
      );
      if (retired.length > 0) {
        return Object.fromEntries(
          Object.entries(current).filter(([id]) => !retired.includes(id)),
        );
      }
      for (const quest of regularQuestList) {
        const eligible = quest.trigger <= Math.max(0, visitedCount - 1);
        if (eligible && !current[quest.id]) {
          return { ...current, [quest.id]: { complete: false, quest: quest } };
        }
      }
      return current;
    });
  }, [
    visitedCount,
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
      syncArticles();
      syncKnowledge();
      syncCurrencies();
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
  }, [session, checkpointer, syncArticles, syncKnowledge, syncCurrencies]);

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
      if (id === 0) {
        const [popup] = pushHistory([
          {
            kind: "article",
            ordinal: room.root.ordinal,
            title: room.root.title,
            alreadyOpened: true,
          },
        ]);
        playerArticleHistory.current.push(popup.seq);
        selectArticle(popup.seq);
        return;
      }
      const article =
        room.history.find(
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

  const enterTopicRoom = useCallback((roomId) => {
    const room = session.rooms[roomId];
    if (!room) return;
    if (room.newlyUnlocked) {
      room.newlyUnlocked = false;
      setRoomRevision((value) => value + 1);
      checkpointer.markDirty();
    }
    activeRoomIdRef.current = roomId;
    session.game.lastRoomId = roomId;
    session.game.lastView = "articles";
    recordCategoryEvent("enter", room);
    setActiveRoomId(roomId);
    setHistory(room.history);
    const nextCurrent = lastPlayerOpenedArticle(room);
    currentArticleRef.current = nextCurrent;
    setCurrentArticle(nextCurrent);
    closedArticlesRef.current = new Set();
    setClosedArticles(new Set());
    playerArticleHistory.current = [0, nextCurrent];
    // The slide is choreographed from the categories; from Vital Articles
    // (via its History panel) the room simply grows into place.
    if (prefersReducedMotion() || activeView !== "topics") {
      cancelNavAnimation();
      setActiveView("articles");
      return;
    }
    // Park the room off to the left first, so the slide starts from there.
    playNavSteps(
      "enter-stage",
      [
        [30, () => {
          setNavStep("enter-slide");
          setActiveView("articles");
        }],
        [ROOM_SLIDE_MS, () => setNavStep("enter-step")],
      ],
      ROOM_STEP_MS,
    );
  }, [
    session,
    checkpointer,
    activeView,
    recordCategoryEvent,
    cancelNavAnimation,
    setNavStep,
    playNavSteps,
  ]);

  const leaveRoom = useCallback(() => {
    if (navPhaseRef.current?.startsWith("leave-")) return;
    if (activeRoomId === "general") {
      setHasLeftGeneralRoom(true);
    }
    session.game.lastRoomId = activeRoomId;
    session.game.lastView = "topics";
    recordCategoryEvent("leave", session.room(activeRoomId));
    setInfo("");
    if (prefersReducedMotion()) {
      cancelNavAnimation();
      setActiveView("topics");
      return;
    }
    playNavSteps(
      "leave-step",
      [
        [ROOM_STEP_MS, () => {
          setNavStep("leave-slide");
          setActiveView("topics");
        }],
      ],
      ROOM_SLIDE_MS,
    );
  }, [
    activeRoomId,
    session,
    setHasLeftGeneralRoom,
    recordCategoryEvent,
    cancelNavAnimation,
    setNavStep,
    playNavSteps,
  ]);

  const backToRoom = useCallback(() => {
    enterTopicRoom(activeRoomId);
  }, [activeRoomId, enterTopicRoom]);

  const updateGlobalAutos = useCallback(
    (update) => {
      setAutos((current) => {
        const next = typeof update === "function" ? update(current) : update;
        if (!Number.isInteger(next) || next < 0 || next === current) {
          return current;
        }
        const delta = next - current;
        if (delta > 0) {
          session.rooms.general.autos += delta;
        } else {
          // This path is used by the local debug control. Resetting the
          // assignments keeps its arbitrary value changes internally valid.
          for (const room of Object.values(session.rooms)) room.autos = 0;
          session.rooms.general.autos = next;
        }
        setRoomRevision((value) => value + 1);
        checkpointer.markDirty();
        return next;
      });
    },
    [session, setAutos, checkpointer],
  );

  const assignTopicOpener = useCallback(
    (roomId, direction, all = false) => {
      const room = session.rooms[roomId];
      const general = session.rooms.general;
      if (!room || roomId === "general") return;
      if (direction > 0) {
        if (general.autos === 0) return;
        const amount = all ? general.autos : 1;
        general.autos -= amount;
        room.autos += amount;
      } else {
        if (room.autos === 0) return;
        const amount = all ? room.autos : 1;
        room.autos -= amount;
        general.autos += amount;
      }
      setRoomRevision((value) => value + 1);
      checkpointer.markDirty();
    },
    [session, checkpointer],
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
        syncArticles();
        syncKnowledge();
        syncCurrencies();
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
    syncArticles,
    syncKnowledge,
    syncCurrencies,
    pushHistory,
    selectArticle,
    processSelfLink,
    checkpointer,
  ]);

  const checkForQuest = useCallback(async (
    categories,
    articleSeq,
    articleTitle,
  ) => {
    const current = session.game.quests;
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
        if (nextQuest && !nextQuests[nextQuest.id]) {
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
    pushHistory,
  ]);

  // The Exit is in the Shop until it is bought (the Shop also waits for the
  // third Auto before showing it).
  const exitAvailable = !doorUnlocked;

  // Buying the Exit does what finding a way out used to: it unlocks the
  // Architecture room and topic rooms, and shows the passageway popup.
  const buyExit = useCallback(async () => {
    if (session.game.doorUnlocked) return;
    await session.unlockExit();
    // unlockExit already updated the save; show it (and Leave Room) now.
    syncDoorUnlocked();
    setRoomRevision((value) => value + 1);
    checkpointer.markDirty();
    pushHistory([{ kind: "door", title: "Exit" }]);
    setInfo("passageway");
  }, [session, syncDoorUnlocked, pushHistory, checkpointer]);

  // Spends a Wisdom entry's currencies from the live save. Returns false,
  // buying nothing, when the balances no longer cover it.
  const buyWisdomCard = useCallback(
    (card) => {
      const balances = session.game.currencies;
      if (!canAffordCurrencies(card.cost, balances)) return false;
      for (const [currency, amount] of Object.entries(card.cost)) {
        balances[currency] -= amount;
      }
      syncCurrencies();
      setWisdom(
        (current) => Math.round((current + WISDOM_PER_CARD) * 100) / 100,
      );
      checkpointer.markDirty();
      return true;
    },
    [session, syncCurrencies, setWisdom, checkpointer],
  );

  const openedArticles = history.filter((entry) => entry.kind == "article");
  const knowledgeUnlocked = Object.keys(quests).length > 0;
  // Wisdom used to be unlocked by the first "Unlock 8 categories" quest;
  // saves that finished it keep it.
  const wisdomUnlocked =
    quests["category-quest-8"]?.complete === true ||
    wisdom > 0 ||
    debugWisdomUnlocked;
  let globalNavLink = null;
  if (activeView === "vital") {
    globalNavLink = {
      label: "Categories",
      onClick: () => setActiveView("topics"),
      exit: true,
    };
  } else if (activeView === "topics") {
    globalNavLink = { label: `Back to ${activeRoom.label}`, onClick: backToRoom };
  }
  let sharedNavLink = null;
  if (activeView === "articles" && doorUnlocked) {
    sharedNavLink = {
      label:
        activeRoomId === "general" ? "Leave Room" : `Leave ${activeRoom.label} Room`,
      onClick: leaveRoom,
      exit: true,
      highlight: !hasLeftGeneralRoom && info !== "passageway",
      warning: Object.values(session.rooms).some((room) => room.blocked),
    };
  } else if (activeView === "topics" && wisdomUnlocked) {
    sharedNavLink = {
      label: "Vital Articles",
      onClick: () => {
        setHasOpenedVitalArticles(true);
        setActiveView("vital");
      },
      highlight: !hasOpenedVitalArticles,
    };
  }
  const recentArticles = new Set(
    openedArticles.slice(-MAX_POPUPS).map((entry) => entry.seq),
  );
  return (
    <div id="content">
      <Debug
        autos={autos}
        setAutos={updateGlobalAutos}
        setKnowledge={(value) => setKnowledge(value + 1)}
        wisdom={wisdom}
        setWisdom={setDebugWisdom}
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
      />
      <Error message={error} setMessage={setError} />
      {activeVitalSequence && (
        <VitalArticleSequence
          label={activeVitalSequence.label}
          items={activeVitalSequence.items}
          onComplete={completeVitalArticleSequence}
        />
      )}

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
          className={`view-viewport ${activeView}${
            navPhase ? ` ${navPhase}` : ""
          }`}
        >
          <div className={`view-track ${activeView}`}>
            <GlobalMenu
              articles={articles}
              knowledge={knowledge}
              wisdom={wisdom}
              showKnowledge={knowledgeUnlocked}
              showWisdom={wisdomUnlocked}
              autos={autos}
              setKnowledge={setKnowledge}
              setAutos={updateGlobalAutos}
              purchasedItems={session.game.purchasedItems}
              setPurchasedItems={updateGlobalPurchases}
              exitAvailable={exitAvailable}
              onBuyExit={buyExit}
              currencies={currencies}
              showWisdomCards={doorUnlocked}
              onBuyWisdomCard={buyWisdomCard}
              navLink={globalNavLink}
            />
            <div
              className="articles-view"
              aria-hidden={activeView !== "articles"}
              inert={activeView !== "articles"}
            >
              <main className="game-stage" id="game-stage">
                {[rootEntry, ...openedArticles].map((entry) => {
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
              history={history}
              historyDroppedCount={activeRoom.historyDroppedCount}
              hasAutoActivity={activeRoom.hasAutoActivity}
              rootEntry={rootEntry}
              showAutos={showAutos}
              setShowAutos={setShowAutos}
              resurfaceArticle={resurfaceArticle}
              quests={quests}
              showHistory={activeView === "articles"}
              categoryHistory={categoryHistory}
              onEnterRoom={enterTopicRoom}
              showCategoryHistory={
                activeView === "topics" || activeView === "vital"
              }
              navLink={sharedNavLink}
            />
            <section
              className="topics-view"
              aria-label="Topics"
              aria-hidden={activeView !== "topics"}
              inert={activeView !== "topics"}
            >
              <TopicTaxonomy
                onSelectTopic={enterTopicRoom}
                onIncreaseOpener={(roomId, all) =>
                  assignTopicOpener(roomId, 1, all)
                }
                onDecreaseOpener={(roomId, all) =>
                  assignTopicOpener(roomId, -1, all)
                }
                rooms={session.rooms}
                topicCounts={topicCounts}
                currencies={currencies}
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
              <VitalArticles
                wisdom={wisdom}
                understoodArticles={understoodVitalArticles}
                onUnderstand={understandVitalArticle}
              />
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
