import { useState, useEffect, useRef, useCallback } from "react";
import { SpinnerCircularFixed } from "spinners-react";
import questsJson from "./quests.json";

import Article from "./Article";
import { GlobalMenu, SharedMenu } from "./Menu";
import Rooms from "./Rooms";
import RoomCategoryPicker from "./RoomCategoryPicker";
import { categoryRoomName, roomDisplayName } from "./Rooms";
import VitalArticles from "./VitalArticles";
import VitalArticleSequence from "./VitalArticleSequence";
import { getVitalArticleSequence } from "./vitalArticleSequences.js";
import {
  productionMultiplier,
  understoodCount,
  vitalArticleCost,
} from "./game/vitalArticles.js";
import {
  canAffordCurrencies,
} from "./wisdomCards.js";
import Reconstructions from "./Reconstructions";
import Logo from "/Logo.png";
import Debug from "./Debug";
import Error from "./Error";
import Info from "./Info";
import DonationBanner from "./DonationBanner";

import { evictWikiPage } from "./util.js";
import {
  activeQuest,
  canCompleteQuest,
  drawRandomQuest,
  introQuestsComplete,
  questMatches,
  offerRandomQuest,
  randomQuestDelayMs,
  startQuestTimer,
} from "./game/quests.js";
import QuestAnnouncement from "./QuestAnnouncement";
import { RoomAutomationRunner, articlesPerSecond } from "./game/automation.js";
import { currencyRates } from "./game/categoryChoices.js";
import { categoryLevel, nextLevelCard } from "./game/categoryLevels.js";
import {
  ROOMS_REVEAL_AUTOS,
  nextRoomCapacityCard,
  nextRoomCost,
  roomUpgrades,
} from "./game/autoRooms.js";
import { BootError, bootGame } from "./game/boot.js";
import { CURRENCIES, roundCurrency } from "./game/currencies.js";
import {
  advanceEffort,
  effortMax,
  effortRate,
} from "./game/effort.js";
import { TitleFeed } from "./game/titleFeed.js";
import { Checkpointer } from "./save/checkpointer.js";
import { SaveError } from "./save/saveFormat.js";
import { GraphError } from "./wikiGraph/client.js";
import "./style/App.css";
import "./style/Wikipedia.css";
import "./style/ReactResizable.css";

// The intro quests come in order, untimed; after them quests are drawn at
// random from the pool (see src/game/quests.js).
const introQuestList = questsJson["intro"];
const randomQuestList = questsJson["random"];
const questList = [...introQuestList, ...randomQuestList];
const LEGACY_SAVE_KEY = "clickipedia";
// Article popups kept on screen; older ones remain in History. Dormant
// windows are deliberately few because every large Wikipedia article already
// gives the browser thousands of DOM nodes to manage.
const MAX_POPUPS = 16;
// localStorage key of the debug flag that shows the Reconstructions tab.
const RECONSTRUCTIONS_FLAG = "clickipedia.debug.reconstructions";
// Space kept between the progress bar and the tabs (see .wiki-progress), and
// the narrowest the bar may be beside the tabs before it moves above them.
const PROGRESS_TABS_GAP_PX = 24;
const MIN_INLINE_PROGRESS_PX = 300;
// How much of each currency the debug menu's Give Currency button adds.
const DEBUG_CURRENCY_GIFT = 10000;
// How often Effort's growth is added and shown.
const EFFORT_TICK_MS = 250;
const MAX_PLAYER_TRAIL = 200;
const AUTOMATION_UI_INTERVAL_MS = 250;
// Title lookup is allowed one new metadata download per second, so matching
// the reveal cadence to it produces an even stream instead of a four-window
// burst followed by gaps.
const TITLE_WINDOW_INTERVAL_MS = 1000;
// The article to focus on entering a room: the last one the player opened or
// clicked on, even if Autos have opened others since; failing that, the last
// one the Autos opened; failing that, the room's root article.
function articleToFocus(room) {
  const availableArticles = new Set(
    room.history
      .filter((entry) => entry.kind === "article")
      .map((entry) => entry.seq),
  );
  availableArticles.add(0);

  for (let index = room.history.length - 1; index >= 0; index -= 1) {
    const entry = room.history[index];
    if (entry.kind === "reopen" && availableArticles.has(entry.articleSeq)) {
      return entry.articleSeq;
    }
    if (entry.kind === "article" && entry.source !== "auto") {
      return entry.seq;
    }
  }
  const lastAuto = room.history.findLast(
    (entry) => entry.kind === "article" && entry.source === "auto",
  );
  return lastAuto?.seq ?? 0;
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
  // One load per attempt. Hot reloads in development re-run this effect;
  // loading the save again would swap in its older copy of the game, while
  // the running Game kept saving the session it started with.
  const bootRequest = useRef(null);

  useEffect(() => {
    let cancelled = false;
    if (bootRequest.current?.attempt !== attempt) {
      bootRequest.current = { attempt, promise: bootGame() };
    }
    bootRequest.current.promise.then(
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
  // Effort fills by itself while the game is open, once unlocked (see
  // effortUnlocked). The save is updated on each tick; the shown value
  // follows it.
  const [effort, , syncEffort] = useGameField(
    session,
    checkpointer,
    "effort",
  );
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
  // Off by default for now; the debug menu toggles it.
  const [showDonationBanner, setShowDonationBanner] = useState(false);
  // The Reconstructions tab unlocks when the player buys their first room
  // (every save starts with Room 1). The debug menu can force it open; that
  // flag is kept in localStorage so it survives reloads while developing.
  const [forceReconstructions, setForceReconstructions] = useState(() => {
    try {
      return localStorage.getItem(RECONSTRUCTIONS_FLAG) === "1";
    } catch {
      return false;
    }
  });
  // Every production rate's multiplier from the Vital Articles understood.
  const rateMultiplier = productionMultiplier(understoodVitalArticles);
  const roomBought = session.autoRooms.length > 1;
  const reconstructionsUnlocked = roomBought || forceReconstructions;
  // Effort unlocks with the Reconstructions tab, where it is spent.
  const effortUnlocked = reconstructionsUnlocked;
  useEffect(() => {
    if (!effortUnlocked) return undefined;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      // Read on every tick, so an upgrade bought takes effect at once.
      const purchased = session.game.purchasedItems;
      const changed = advanceEffort(session.game, (now - last) / 1000, {
        rate:
          effortRate(purchased) *
          productionMultiplier(session.game.understoodVitalArticles),
        max: effortMax(purchased),
      });
      last = now;
      if (changed) {
        syncEffort();
        checkpointer.markDirty();
      }
    }, EFFORT_TICK_MS);
    return () => clearInterval(timer);
  }, [effortUnlocked, session, checkpointer, syncEffort]);
  const toggleReconstructions = useCallback(() => {
    setForceReconstructions((forced) => {
      try {
        if (forced) localStorage.removeItem(RECONSTRUCTIONS_FLAG);
        else localStorage.setItem(RECONSTRUCTIONS_FLAG, "1");
      } catch {
        // Storage may be unavailable; the flag then lasts this page only.
      }
      return !forced;
    });
  }, []);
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
  const [hasEarnedWisdom, setHasEarnedWisdom] = useGameField(
    session,
    checkpointer,
    "hasEarnedWisdom",
    (value) => typeof value === "boolean",
  );
  // Once the player has had any Wisdom, Epiphanies stays open even after
  // spending it all.
  useEffect(() => {
    if (wisdom > 0 && !hasEarnedWisdom) setHasEarnedWisdom(true);
  }, [wisdom, hasEarnedWisdom, setHasEarnedWisdom]);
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
      // Re-entering the room last entered (e.g. back from the Rooms tab)
      // adds nothing to the History.
      if (kind === "enter") {
        const lastEnter = [...(session.game.categoryHistory ?? [])]
          .reverse()
          .find((entry) => entry.kind === "enter");
        if (lastEnter?.roomId === room.id) return;
      }
      session.addCategoryHistory(kind, room);
      setRoomRevision((value) => value + 1);
      checkpointer.markDirty();
    },
    [session, checkpointer],
  );
  const activeRoom = session.room(activeRoomId);
  // Articles in each category, for the rooms' progress bars.
  const topicCounts = Object.fromEntries(
    session.graph.topicCatalog.map((topic) => [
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
  // Articles are identified by their history sequence number; 0 is the
  // starting article, which is always present.
  const [currentArticle, setCurrentArticle] = useState(() =>
    articleToFocus(activeRoom),
  );
  const [closedArticles, setClosedArticles] = useState(() => new Set());

  const currentArticleRef = useRef(currentArticle);
  const closedArticlesRef = useRef(closedArticles);
  const playerArticleHistory = useRef([0, currentArticle]);
  const articleScrollPositions = useRef(new Map());
  const automationUiTimer = useRef(null);
  const activeRoomIdRef = useRef(activeRoomId);
  const articlesViewRef = useRef(null);
  const gameHeaderRef = useRef(null);
  const pageTabsRef = useRef(null);
  // The Rooms-tab room last entered, to tell apart rooms of one category.
  const enteredAutoRoomIdRef = useRef(null);
  const [enteredAutoRoomId, setEnteredAutoRoomId] = useState(null);

  // Points the Article tab's collapse (and expand) at the title of the
  // category's room in the Rooms tab, as an offset from the tab's center.
  const anchorArticlesOnRoom = useCallback((category) => {
    const view = articlesViewRef.current;
    if (!view) return;
    const titles = [
      ...document.querySelectorAll(".topics-view .room-card-title"),
    ].filter((title) => title.dataset.roomCategory === category);
    const title =
      titles.find(
        (entry) =>
          entry.dataset.roomId === String(enteredAutoRoomIdRef.current),
      ) ?? titles[0];
    // Moves the collapsed point at once, so the tab switch that follows
    // animates from (or to) the new title rather than the old one.
    const setAnchor = (x, y) => {
      view.style.transition = "none";
      view.style.setProperty("--collapse-x", x);
      view.style.setProperty("--collapse-y", y);
      getComputedStyle(view).transform;
      view.style.transition = "";
    };
    if (!title) {
      setAnchor("-50%", "0px");
      return;
    }
    const stage = view.parentElement.getBoundingClientRect();
    const rect = title.getBoundingClientRect();
    // The Rooms tab may be mid-transition: undo its transform (about the
    // same center) to find where the title will come to rest.
    const transform = getComputedStyle(title.closest(".topics-view")).transform;
    const matrix =
      transform && transform !== "none"
        ? new DOMMatrix(transform).inverse()
        : new DOMMatrix();
    const offset = matrix.transformPoint(
      new DOMPoint(
        rect.left + rect.width / 2 - (stage.left + stage.width / 2),
        rect.top + rect.height / 2 - (stage.top + stage.height / 2),
      ),
    );
    setAnchor(`${offset.x}px`, `${offset.y}px`);
  }, []);

  const selectArticle = useCallback((seq) => {
    currentArticleRef.current = seq;
    setCurrentArticle(seq);
  }, []);

  // Adds entries to the bounded history, keeping the article being read.
  const pushHistory = useCallback(
    (items, keepSeq = currentArticleRef.current) => {
      const room = session.room(activeRoomIdRef.current);
      const added = session.addHistory(activeRoomIdRef.current, items, keepSeq);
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
    (label) => {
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
      // Each one understood makes the next dearer.
      const cost = vitalArticleCost(
        understoodCount(session.game.understoodVitalArticles),
      );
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
      // "find a way out" quest and the "Unlock N categories" quests), or
      // random quests offered before they had a time limit.
      const retired = Object.keys(current).filter(
        (id) =>
          !current[id].complete &&
          (!questList.some((quest) => quest.id === id) ||
            (randomQuestList.some((quest) => quest.id === id) &&
              typeof current[id].expiresAt !== "number" &&
              current[id].awaitingStart !== true)),
      );
      // They may also hold several open intro quests at once; only one
      // quest is open at a time, so keep the earliest and let the rest
      // follow in turn.
      const openIntro = introQuestList.filter(
        (quest) => current[quest.id] && !current[quest.id].complete,
      );
      for (const quest of openIntro.slice(1)) retired.push(quest.id);
      if (retired.length > 0) {
        return Object.fromEntries(
          Object.entries(current).filter(([id]) => !retired.includes(id)),
        );
      }
      if (activeQuest(current)) return current;
      for (const quest of introQuestList) {
        const eligible = quest.trigger <= Math.max(0, visitedCount - 1);
        if (eligible && !current[quest.id]) {
          return { ...current, [quest.id]: { complete: false, quest: quest } };
        }
      }
      return current;
    });
  }, [visitedCount, setQuests]);

  // Random quests: once the intro quests are done, one is offered after a
  // random pause, and it lapses if not completed in time. Only one quest is
  // open at a time.
  const nextRandomQuestAt = useRef(null);
  const lastRandomQuestId = useRef(null);
  useEffect(() => {
    const open = activeQuest(quests);
    if (open) {
      nextRandomQuestAt.current = null;
      const [id, entry] = open;
      if (typeof entry.expiresAt !== "number") return undefined;
      const timer = setTimeout(
        () => {
          setQuests((current) => {
            if (!current[id] || current[id].complete) return current;
            const { [id]: _expired, ...rest } = current;
            return rest;
          });
        },
        Math.max(0, entry.expiresAt - Date.now()),
      );
      return () => clearTimeout(timer);
    }
    if (!introQuestsComplete(quests, introQuestList)) return undefined;
    nextRandomQuestAt.current ??=
      Date.now() + randomQuestDelayMs(Math.random, doorUnlocked);
    const timer = setTimeout(
      () => {
        nextRandomQuestAt.current = null;
        const quest = drawRandomQuest(randomQuestList, lastRandomQuestId.current);
        if (!quest) return;
        lastRandomQuestId.current = quest.id;
        setQuests((current) =>
          activeQuest(current)
            ? current
            : {
                ...current,
                [quest.id]: offerRandomQuest(quest, session.visitedCount),
              },
        );
      },
      Math.max(0, nextRandomQuestAt.current - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [quests, session, setQuests, doorUnlocked]);

  // A new random quest is announced full screen; its clock starts when the
  // player dismisses the announcement.
  const announcedQuest = Object.entries(quests).find(
    ([, entry]) => !entry.complete && entry.awaitingStart,
  );
  const startAnnouncedQuest = useCallback(
    (id) => {
      setQuests((current) =>
        current[id]?.awaitingStart
          ? { ...current, [id]: startQuestTimer(current[id]) }
          : current,
      );
    },
    [setQuests],
  );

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
              // Keep the article being read, even one the Autos opened.
              activeRoomIdRef.current === roomId
                ? currentArticleRef.current
                : undefined,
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
        automationUiTimer.current = setTimeout(
          flushUi,
          AUTOMATION_UI_INTERVAL_MS,
        );
      }
    };
    const runner = new RoomAutomationRunner({
      // Read each turn, so a Vital Article understood takes effect at once.
      getMultiplier: () =>
        productionMultiplier(session.game.understoodVitalArticles),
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
        setAutomationStatuses((current) => ({ ...current, [roomId]: status }));
        setRoomRevision((value) => value + 1);
        checkpointer.markDirty();
      },
    });
    // Automation only runs while the page is visible; hidden time is not
    // credited when it resumes.
    const onVisibilityChange = () => {
      if (document.visibilityState == "hidden") {
        runner.stop();
      } else {
        runner.start();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    if (document.visibilityState != "hidden") {
      runner.start();
    }
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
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
    // beforeunload comes first on a refresh or close, giving the write the
    // most time to finish; pagehide also covers pages the browser discards.
    window.addEventListener("beforeunload", flush);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("beforeunload", flush);
      window.removeEventListener("pagehide", flush);
    };
  }, [checkpointer]);

  const reset = async () => {
    if (
      !window.confirm(
        "Erase all progress and start over? This cannot be undone.",
      )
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
      const article = room.history.find(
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

  const closeArticle = useCallback(
    (id, topic) => {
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
    },
    [selectArticle],
  );

  const processSelfLink = useCallback(() => {
    setError("Link leads to current article.");
  }, []);
  const processInvalidArticle = useCallback(() => {
    setError("Non-article link clicked.");
  }, []);

  // Shows a category's articles in the Article tab. `label` names the room
  // that was entered, for the History.
  const enterTopicRoom = useCallback(
    (roomId, label) => {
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
      anchorArticlesOnRoom(roomId);
      recordCategoryEvent("enter", { id: room.id, label: label ?? room.label });
      setActiveRoomId(roomId);
      setHistory(room.history);
      const nextCurrent = articleToFocus(room);
      currentArticleRef.current = nextCurrent;
      setCurrentArticle(nextCurrent);
      closedArticlesRef.current = new Set();
      setClosedArticles(new Set());
      playerArticleHistory.current = [0, nextCurrent];
      setActiveView("articles");
    },
    [session, checkpointer, recordCategoryEvent, anchorArticlesOnRoom],
  );

  const showView = useCallback(
    (view) => {
      // Switching from the Rooms tab back to the Article tab re-enters the
      // current room, under the label it was last entered with.
      if (activeView === "topics" && view === "articles") {
        const room = session.room(activeRoomIdRef.current);
        const lastEnter = [...(session.game.categoryHistory ?? [])]
          .reverse()
          .find((entry) => entry.kind === "enter" && entry.roomId === room.id);
        recordCategoryEvent("enter", {
          id: room.id,
          label: lastEnter?.label ?? room.label,
        });
      }
      if (
        view === "topics" ||
        (activeView === "topics" && view === "articles")
      ) {
        anchorArticlesOnRoom(activeRoomIdRef.current);
      }
      if (view === "topics") {
        setHasLeftGeneralRoom(true);
      } else if (view === "vital") {
        setHasOpenedVitalArticles(true);
      }
      if (view === "articles" || view === "topics") {
        session.game.lastView = view;
        checkpointer.markDirty();
      }
      if (view !== "articles") {
        setInfo("");
      }
      setActiveView(view);
    },
    [
      activeView,
      session,
      checkpointer,
      recordCategoryEvent,
      setHasLeftGeneralRoom,
      setHasOpenedVitalArticles,
      anchorArticlesOnRoom,
    ],
  );

  const updateGlobalAutos = useCallback(
    (update, { assign = true, roomId = null } = {}) => {
      const current = session.game.autos;
      // Every Auto must fit in a room, so the count never exceeds capacity.
      const next = Math.min(
        typeof update === "function" ? update(current) : update,
        session.autoCapacity,
      );
      if (!Number.isInteger(next) || next < 0 || next === current) {
        return;
      }
      // Update React first: session.setAutos also writes the save's count,
      // after which setAutos would see no change and skip the render.
      setAutos(next);
      // New Autos go into the room they were bought in (`roomId`), into
      // rooms with space (the debug control), or, bought on the Rooms page,
      // into the unassigned pool. The debug control may also lower the
      // count, which empties the pool and then the last rooms.
      session.setAutos(next, { assign, roomId, previous: current });
      setRoomRevision((value) => value + 1);
      checkpointer.markDirty();
    },
    [session, setAutos, checkpointer],
  );

  // Rooms. Each change is made to the save and shown on the next render.
  const changeRooms = useCallback(
    (change) => {
      change();
      setRoomRevision((value) => value + 1);
      checkpointer.markDirty();
    },
    [checkpointer],
  );
  // The room whose category the player is picking, shown full screen.
  const [pickingRoomId, setPickingRoomId] = useState(null);
  const addRoom = useCallback(() => {
    const cost = nextRoomCost(session.autoRooms.length);
    if (session.game.knowledge < cost) return;
    setKnowledge((current) => current - cost);
    let room;
    changeRooms(() => {
      room = session.addAutoRoom();
    });
    // A new room asks which category it unlocks straight away.
    if (room.choices) setPickingRoomId(room.id);
  }, [session, setKnowledge, changeRooms]);
  const showRoomCategoryPicker = useCallback(
    (roomId) => {
      changeRooms(() => session.ensureRoomChoices(roomId));
      const room = session.autoRooms.find((entry) => entry.id === roomId);
      if (room?.choices) setPickingRoomId(roomId);
    },
    [session, changeRooms],
  );
  const pickRoomCategory = useCallback(
    async (roomId, category) => {
      let unlocked;
      try {
        unlocked = await session.chooseRoomCategory(roomId, category);
      } catch (pickError) {
        if (!(pickError instanceof GraphError)) throw pickError;
        console.error("Could not unlock the category:", pickError);
        setError("Link graph unreachable. Try again.");
        return;
      }
      if (unlocked) {
        changeRooms(() => {});
      }
      setPickingRoomId(null);
    },
    [session, changeRooms],
  );
  // Room Capacity upgrades, bought one at a time from each room's upgrade
  // button.
  const buyRoomCapacity = useCallback(
    (roomId) => {
      const room = session.autoRooms.find((entry) => entry.id === roomId);
      const card = room && nextRoomCapacityCard(room);
      if (!card || session.game.knowledge < card.cost) return;
      setKnowledge((current) => current - card.cost);
      changeRooms(() => {
        session.upgradeRoomCapacity(roomId);
        session.addCategoryHistory("capacity", { id: "general", label: card.title });
      });
    },
    [session, setKnowledge, changeRooms],
  );
  // Category levels, bought in Effort from the + beside each branch's level.
  const buyCategoryLevel = useCallback(
    (currencyId) => {
      const currency = CURRENCIES.find((entry) => entry.id === currencyId);
      if (!currency) return;
      const card = nextLevelCard(currency, session.game.purchasedItems);
      if (session.game.effort < card.effort) return;
      session.game.effort -= card.effort;
      syncEffort();
      updateGlobalPurchases((current) => ({ ...current, [card.id]: true }));
      session.addCategoryHistory("level", {
        id: "general",
        label: `${currency.name} Lvl ${categoryLevel(currencyId, session.game.purchasedItems)}`,
      });
    },
    [session, syncEffort, updateGlobalPurchases],
  );
  // + on a room moves an unassigned Auto into it; - moves one back out.
  const assignRoomAuto = useCallback(
    (roomId) => changeRooms(() => session.addRoomAuto(roomId)),
    [session, changeRooms],
  );
  const unassignRoomAuto = useCallback(
    (roomId) => changeRooms(() => session.removeRoomAuto(roomId)),
    [session, changeRooms],
  );
  const enterAutoRoom = useCallback(
    (room) => {
      enteredAutoRoomIdRef.current = room.id;
      setEnteredAutoRoomId(room.id);
      enterTopicRoom(
        room.category,
        roomDisplayName(room, session.rooms[room.category]),
      );
    },
    [session, enterTopicRoom],
  );

  // Owning enough Autos reveals the Rooms tab; from then on, articles opened
  // by hand can unlock categories.
  useEffect(() => {
    if (autos >= ROOMS_REVEAL_AUTOS && !session.game.doorUnlocked) {
      session.game.doorUnlocked = true;
      syncDoorUnlocked();
      checkpointer.markDirty();
    }
  }, [autos, session, syncDoorUnlocked, checkpointer]);

  // The player followed a link to `title` from the article `fromOrdinal`.
  const openLink = useCallback(
    async (title, fromOrdinal) => {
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
    },
    [
      session,
      syncArticles,
      syncKnowledge,
      syncCurrencies,
      pushHistory,
      selectArticle,
      processSelfLink,
      checkpointer,
    ],
  );

  const checkForQuest = useCallback(
    async (categories, articleSeq, articleTitle) => {
      if (!canCompleteQuest(articleTitle)) return false;
      const current = session.game.quests;
      for (const id of Object.keys(current)) {
        const questEntry = current[id];
        if (
          questEntry.complete ||
          questEntry.awaitingStart ||
          questEntry.expiresAt <= Date.now()
        ) {
          continue;
        }
        const latestQuest =
          questList.find((quest) => quest.id == questEntry.quest.id) ??
          questEntry.quest;

        if (questMatches(latestQuest, categories, articleTitle)) {
          const nextQuests = {
            ...current,
            [id]: { ...questEntry, complete: true },
          };
          // The intro quests lead straight into one another.
          const questIndex = introQuestList.findIndex(
            (quest) => quest.id === latestQuest.id,
          );
          const nextQuest =
            questIndex === -1 ? null : introQuestList[questIndex + 1];
          if (nextQuest && !nextQuests[nextQuest.id]) {
            nextQuests[nextQuest.id] = {
              complete: false,
              quest: nextQuest,
            };
          }
          const reward = questEntry.reward ?? latestQuest.reward ?? 0;
          setQuests(nextQuests);
          setKnowledge((value) => value + reward);
          session.room(activeRoomIdRef.current).knowledge += reward;
          setRoomRevision((value) => value + 1);
          console.log("Quest complete: " + questEntry.quest.id);
          pushHistory([{ kind: "quest", articleSeq, title: articleTitle }]);
          return true;
        }
      }
      return false;
    },
    [session, setQuests, setKnowledge, pushHistory],
  );

  // Spends a Wisdom entry's currencies from the live save. Returns false,
  // buying nothing, when the balances no longer cover it.
  const buyWisdomCard = useCallback(
    (card) => {
      const game = session.game;
      const balances = game.currencies;
      if (!canAffordCurrencies(card.cost, balances)) return false;
      if (game.effort < (card.effort ?? 0)) return false;
      for (const [currency, amount] of Object.entries(card.cost)) {
        balances[currency] = roundCurrency(balances[currency] - amount);
      }
      game.effort -= card.effort ?? 0;
      syncCurrencies();
      syncEffort();
      recordCategoryEvent("learn", { id: "", label: card.skill });
      setWisdom(
        (current) => Math.round((current + card.wisdom) * 100) / 100,
      );
      checkpointer.markDirty();
      return true;
    },
    [
      session,
      syncCurrencies,
      syncEffort,
      setWisdom,
      checkpointer,
      recordCategoryEvent,
    ],
  );

  // Debug: adds the given amount of every currency.
  const giveDebugCurrency = useCallback(
    (amount) => {
      const balances = session.game.currencies;
      for (const { id } of CURRENCIES) {
        balances[id] = roundCurrency((balances[id] ?? 0) + amount);
      }
      syncCurrencies();
      checkpointer.markDirty();
    },
    [session, syncCurrencies, checkpointer],
  );

  // Buys a Wisdom entry on the Reconstructions timeline. Spends the live
  // currency balances, which may have moved on since the last render;
  // nothing is bought if they no longer cover the cost.
  const buyReconstruction = useCallback(
    (card) => {
      if (session.game.purchasedItems[card.id]) return;
      if (!buyWisdomCard(card)) return;
      updateGlobalPurchases((current) => ({ ...current, [card.id]: true }));
    },
    [session, buyWisdomCard, updateGlobalPurchases],
  );

  const openedArticles = history.filter((entry) => entry.kind == "article");
  // Wisdom used to be unlocked by the first "Unlock 8 categories" quest;
  // saves that finished it keep it.
  const wisdomUnlocked =
    quests["category-quest-8"]?.complete === true ||
    wisdom > 0 ||
    hasEarnedWisdom ||
    debugWisdomUnlocked;
  const roomsRevealed = doorUnlocked;
  const openedFraction =
    session.articleCount > 0 ? Math.min(1, articles / session.articleCount) : 0;
  const openedPercent = Math.floor(openedFraction * 100);
  const tabs = [
    { view: "articles", label: "Articles" },
    ...(roomsRevealed
      ? [
          {
            view: "topics",
            label: "Rooms",
            highlight: !hasLeftGeneralRoom,
          },
        ]
      : []),
    ...(reconstructionsUnlocked
      ? [{ view: "reconstructions", label: "Reconstructions" }]
      : []),
    ...(wisdomUnlocked
      ? [
          {
            view: "vital",
            label: "Epiphanies",
            highlight: !hasOpenedVitalArticles,
          },
        ]
      : []),
  ];
  const tabKey = tabs.map((tab) => tab.view).join(",");
  // The progress bar sits left of the tabs on wide windows; it is sized
  // from how wide the tabs actually are, which grows as tabs are revealed.
  // When that leaves too little room for its text, the header stacks the
  // bar above the tabs instead.
  useEffect(() => {
    const header = gameHeaderRef.current;
    const nav = pageTabsRef.current;
    if (!header || !nav) return undefined;
    const measure = () => {
      const first = nav.firstElementChild;
      const width = first
        ? nav.getBoundingClientRect().right - first.getBoundingClientRect().left
        : 0;
      header.style.setProperty("--tabs-width", `${Math.ceil(width)}px`);
      const room = first
        ? first.getBoundingClientRect().left -
          nav.getBoundingClientRect().left -
          PROGRESS_TABS_GAP_PX
        : Infinity;
      header.parentElement?.classList.toggle(
        "progress-stacked",
        room < MIN_INLINE_PROGRESS_PX,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    for (const tab of nav.children) observer.observe(tab);
    return () => observer.disconnect();
  }, [tabKey, roomsRevealed]);
  const recentArticles = new Set(
    openedArticles.slice(-MAX_POPUPS).map((entry) => entry.seq),
  );
  // The Rooms-tab room the Article tab is showing: the one last entered if it
  // opens this category, else the first room that does.
  const shownAutoRoom =
    session.autoRooms.find(
      (room) => room.id === enteredAutoRoomId && room.category === activeRoomId,
    ) ?? session.autoRooms.find((room) => room.category === activeRoomId);
  const activeRoomTitle = shownAutoRoom
    ? roomDisplayName(shownAutoRoom, session.rooms[shownAutoRoom.category])
    : activeRoomId === "general"
      ? null
      : categoryRoomName(activeRoom.label);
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
        showDonationBanner={showDonationBanner}
        onToggleDonationBanner={() => setShowDonationBanner((shown) => !shown)}
        onGiveCurrency={() => giveDebugCurrency(DEBUG_CURRENCY_GIFT)}
        forceReconstructions={forceReconstructions}
        onToggleReconstructions={() => {
          // Turning the flag off hides the tab unless a room was bought.
          if (
            forceReconstructions &&
            !roomBought &&
            activeView === "reconstructions"
          ) {
            setActiveView("topics");
          }
          toggleReconstructions();
        }}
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
      <RoomCategoryPicker
        room={session.autoRooms.find((entry) => entry.id === pickingRoomId)}
        purchasedItems={session.game.purchasedItems}
        onPick={pickRoomCategory}
      />
      <Error message={error} setMessage={setError} />
      {announcedQuest && (
        <QuestAnnouncement
          id={announcedQuest[0]}
          entry={announcedQuest[1]}
          onDismiss={startAnnouncedQuest}
        />
      )}
      {activeVitalSequence && (
        <VitalArticleSequence
          label={activeVitalSequence.label}
          items={activeVitalSequence.items}
          onComplete={completeVitalArticleSequence}
        />
      )}

      <div className="game-shell">
        <div className="game-header" ref={gameHeaderRef}>
          <div className="game-header-brand">
            <img src={Logo} className="game-logo" alt="Clickipedia" />
          </div>
          <div className="wiki-progress">
            <div
              className="wiki-progress-field"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={openedPercent}
              style={{ "--progress": `${openedFraction * 100}%` }}
            >
              You&apos;ve opened {openedPercent}% of Wikipedia.
            </div>
            <button
              type="button"
              className="wiki-progress-button"
              onClick={() => setInfo("info")}
              aria-label="About Clickipedia"
            >
              ?
            </button>
          </div>
          {roomsRevealed && (
            <nav className="page-tabs" aria-label="Pages" ref={pageTabsRef}>
              {tabs.map((tab) => (
                <button
                  key={tab.view}
                  type="button"
                  className={`page-tab${
                    activeView === tab.view ? " selected" : ""
                  }${tab.highlight && activeView !== tab.view ? " leave-room-attention" : ""}`}
                  aria-current={activeView === tab.view ? "page" : undefined}
                  onClick={() => showView(tab.view)}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          )}
        </div>

        <div className={`view-viewport ${activeView}`}>
          <div className={`view-track ${activeView}`}>
            <GlobalMenu
              articles={articles}
              knowledge={knowledge}
              wisdom={wisdom}
              showWisdom={wisdomUnlocked}
              autos={autos}
              setKnowledge={setKnowledge}
              setAutos={updateGlobalAutos}
              autoCapacity={session.autoCapacity}
              roomAutos={activeRoom.autos ?? 0}
              roomAutoLimit={session.categoryAutoLimit(activeRoomId)}
              purchasedItems={session.game.purchasedItems}
              setPurchasedItems={updateGlobalPurchases}
              currencies={currencies}
              currencyRates={currencyRates(
                session.autoRooms,
                (autos) => articlesPerSecond(autos, rateMultiplier),
                (id) => categoryLevel(id, session.game.purchasedItems),
              )}
              rateMultiplier={rateMultiplier}
              unlockedCategories={Object.keys(session.rooms)}
              activeView={activeView}
              currentAutoRoomId={shownAutoRoom?.id ?? null}
              onlyAutoRoomId={
                session.autoRooms.length === 1 ? session.autoRooms[0].id : null
              }
              roomTitle={
                activeView === "articles" && shownAutoRoom?.id !== 1
                  ? activeRoomTitle
                  : null
              }
              showEffortUpgrades={effortUnlocked}
              effort={
                effortUnlocked
                  ? {
                      value: effort,
                      max: effortMax(session.game.purchasedItems),
                      rate: effortRate(session.game.purchasedItems) * rateMultiplier,
                    }
                  : null
              }
            />
            <div
              className={`middle-column${showDonationBanner ? " has-banner" : ""}`}
            >
              {showDonationBanner && (
                <DonationBanner onClose={() => setShowDonationBanner(false)} />
              )}
              <div className="middle-stage">
                <div
                  className="articles-view"
                  ref={articlesViewRef}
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
                <section
                  className="topics-view"
                  aria-label="Rooms"
                  aria-hidden={activeView !== "topics"}
                  inert={activeView !== "topics"}
                >
                  <Rooms
                    autoRooms={session.autoRooms}
                    categoryStates={session.rooms}
                    topicCounts={topicCounts}
                    articleCount={session.articleCount}
                    visitedCount={visitedCount}
                    knowledge={knowledge}
                    nextRoomCost={nextRoomCost(session.autoRooms.length)}
                    onAddRoom={addRoom}
                    showCapacityUpgrades={
                      // Room upgrades stay hidden until the first room is bought.
                      session.autoRooms.length > 1 ||
                      session.autoRooms.some((room) => roomUpgrades(room) > 0)
                    }
                    onBuyCapacity={buyRoomCapacity}
                    purchasedItems={session.game.purchasedItems}
                    effort={effort}
                    showLevelUpgrades={effortUnlocked}
                    onBuyLevel={buyCategoryLevel}
                    onEnterRoom={enterAutoRoom}
                    onPickRoomCategory={showRoomCategoryPicker}
                    unassignedAutos={session.unassignedAutos}
                    onAssignAuto={assignRoomAuto}
                    onUnassignAuto={unassignRoomAuto}
                    rateMultiplier={rateMultiplier}
                  />
                </section>
                {reconstructionsUnlocked && (
                  <section
                    className="reconstructions-view"
                    aria-label="Reconstructions"
                    aria-hidden={activeView !== "reconstructions"}
                    inert={activeView !== "reconstructions"}
                  >
                    <Reconstructions
                      purchasedItems={session.game.purchasedItems}
                      currencies={currencies}
                      effort={effort}
                      onBuy={buyReconstruction}
                      active={activeView === "reconstructions"}
                    />
                  </section>
                )}
                <section
                  className="vital-view"
                  aria-label="Epiphanies"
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
              onOpenRoom={(id) => {
                const room = session.autoRooms.find((entry) => entry.id === id);
                if (room?.category === null) showRoomCategoryPicker(id);
                else if (room) enterAutoRoom(room);
              }}
              onOpenCategoryRoom={(categoryId) => {
                const room = session.autoRooms.find(
                  (entry) => entry.category === categoryId,
                );
                if (room) enterAutoRoom(room);
                else if (session.rooms[categoryId]) enterTopicRoom(categoryId);
              }}
              showCategoryHistory={
                activeView === "topics" ||
                activeView === "reconstructions" ||
                activeView === "vital"
              }
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
