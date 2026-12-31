import {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
} from "react";
import { SpinnerCircularFixed } from "spinners-react";
import questsJson from "./quests.json";
import eventsJson from "./events.json";

import Article from "./Article";
import { GlobalMenu, SharedMenu } from "./Menu";
import Rooms from "./Rooms";
import RoomCategoryPicker from "./RoomCategoryPicker";
import { categoryRoomName, roomDisplayName } from "./Rooms";
import {
  REASONING_FREE_CARDS,
  WISDOM_CARDS,
  canAffordCurrencies,
  timelineName,
} from "./wisdomCards.js";
import Reconstructions from "./Reconstructions";
import VitalArticles from "./VitalArticles";
import VitalArticleSequence from "./VitalArticleSequence";
import {
  getTempVitalArticleSequence,
  getVitalArticleSequence,
} from "./vitalArticleSequences.js";
import {
  VITAL_ARTICLE_COUNT,
  productionMultiplier,
  understoodCount,
  vitalArticleCost,
} from "./game/vitalArticles.js";
import Logo from "/Logo.png";
import Debug from "./Debug";
import Error from "./Error";
import Info from "./Info";
import DonationBanner from "./DonationBanner";

import { evictWikiPage } from "./util.js";
import {
  activeQuest,
  claimQuest,
  isUnclaimedQuest,
  canCompleteQuest,
  expireQuest,
  introQuestsComplete,
  nextIntroQuest,
  offerQuest,
  questCooldownMs,
  questMatches,
  offerRandomQuest,
  nextRandomQuest,
  timeOpenQuest,
} from "./game/quests.js";
import { RoomAutomationRunner, articlesPerSecond } from "./game/automation.js";
import { categoryCurrency, currencyRates } from "./game/categoryChoices.js";
import {
  GENESES_SKIP,
  genesesSkipPurchases,
  pickSkipCategory,
} from "./game/skipToGeneses.js";
import { graphVersion } from "./wikiGraph/versions.js";
import {
  categoryLevel,
  categoryOutput,
  nextLevelCard,
} from "./game/categoryLevels.js";
import {
  ROOM_CAPACITY_UPGRADES,
  ROOMS_REVEAL_AUTOS,
  nextRoomCapacityCard,
  nextRoomCost,
  roomUpgrades,
} from "./game/autoRooms.js";
import { BootError, bootGame } from "./game/boot.js";
import { CURRENCIES, roundCurrency } from "./game/currencies.js";
import {
  EVENT_CHANCE,
  genesisWisdom,
  bestEra,
} from "./game/civilization.js";
import {
  GENESIS_UPGRADE_KINDS,
  cheapestFirstUpgradeCost,
  nextGenesisUpgrade,
  skillBudget,
  startPopulation,
} from "./game/genesisUpgrades.js";
import {
  advanceReasoning,
  autoThinkers,
  expandCooldownEnds,
  expandRevealable,
  nextReasoningCards,
  reasoningMax,
  reasoningRate,
  thinkerRevealable,
  think,
} from "./game/reasoning.js";
import {
  EVENT_OVERFLOW_DRAIN_MS,
  EVENT_OVERFLOW_GRACE_MS,
  EVENT_COOLDOWN_MS,
  claimEvent,
  drawEvent,
  eventsUnlocked as eventsUnlockedFor,
  EVENTS_ENABLED,
  startEvent,
} from "./game/events.js";
import { TitleFeed } from "./game/titleFeed.js";
import { Checkpointer } from "./save/checkpointer.js";
import { GENESIS_HISTORY_LIMIT, SaveError } from "./save/saveFormat.js";
import { GraphError } from "./wikiGraph/client.js";
import { BalancesContext } from "./balancesContext.js";
import Geneses from "./Geneses.jsx";
import "./style/App.css";
import "./style/Wikipedia.css";
import "./style/ReactResizable.css";

// How a room is named in the Rooms History when entered: the General room is
// the Starting Room, as on its card.
function historyRoomLabel(room) {
  return room.id === "general" ? "Starting Room" : room.label;
}

// The intro quests come in order; after them quests are drawn at random from
// the pool. All of them are timed (see src/game/quests.js).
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
// Completed Reconstructions needed before the Geneses tab appears.
const GENESES_UNLOCK_RECONSTRUCTIONS = 5;
// Ended civilizations that open the Epiphanies tab, if the player hasn't
// yet held enough Wisdom for a Geneses upgrade.
const EPIPHANIES_UNLOCK_CIVILIZATIONS = 5;
// localStorage key of the debug Geneses speed, in years a second, which
// overrides the eras' own (see yearsPerSecond).
const GENESIS_SPEED_FLAG = "clickipedia.debug.genesisYearsPerSecond";
// localStorage key of the debug chance, in percent, that a Reconstruction's
// event happens on its year; EVENT_CHANCE when unset.
const GENESIS_EVENT_CHANCE_FLAG = "clickipedia.debug.genesisEventChance";
// The key the old board speed used. Any value left there would otherwise
// make civilizations advance by themselves, so it is cleared.
const OLD_GENESIS_SPEED_FLAG = "clickipedia.debug.genesisSpeed";
// Space kept between the progress bar and the tabs (see .wiki-progress), and
// the narrowest the bar may be beside the tabs before it moves above them.
const PROGRESS_TABS_GAP_PX = 24;
const MIN_INLINE_PROGRESS_PX = 300;
// How much of each currency the debug menu's Give Currency button adds.
const DEBUG_CURRENCY_GIFT = 10000;
// How often Auto Thinkers' Reasoning is added and shown.
const REASONING_TICK_MS = 250;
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
                  className="info-action reset-button"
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
const isCooldown = (value) =>
  value === null || (Number.isFinite(value?.readyAt) && Number.isFinite(value?.ms));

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

// A page tab glows once its first item can be bought, and stops when the
// player opens that tab or buys something there. The glow stays even if the
// balance drops below the cost again.
function useFirstPurchaseGlow(view, activeView, noneBought, canAfford) {
  const [state, setState] = useState("waiting");
  const glowing = state === "glowing";
  useEffect(() => {
    if (!noneBought) {
      if (state !== "done") setState("done");
    } else if (state === "waiting" && canAfford) {
      setState(activeView === view ? "done" : "glowing");
    } else if (state === "glowing" && activeView === view) {
      setState("done");
    }
  }, [state, noneBought, canAfford, activeView, view]);
  return glowing && noneBought && activeView !== view;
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
  // Reasoning, once unlocked (see reasoningUnlocked), comes from the Think
  // button and fills by itself, while the game is open, with Auto Thinkers.
  // The save is updated on each tick; the shown value follows it.
  const [reasoning, , syncReasoning] = useGameField(
    session,
    checkpointer,
    "reasoning",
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
  // The Vital Articles' multiplier on how fast Autos open articles and on
  // Auto Thinkers' Reasoning; what each article earns does not change.
  const rateMultiplier = productionMultiplier(understoodVitalArticles);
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
  const roomBought = session.autoRooms.length > 1;
  const reconstructionsUnlocked = roomBought || forceReconstructions;
  // Whether the Reconstructions tab has been opened.
  const [, setHasOpenedReconstructions] = useGameField(
    session,
    checkpointer,
    "hasOpenedReconstructions",
    (value) => typeof value === "boolean",
  );
  // Reconstructions until the last Modern Era entry is bought, then
  // Extrapolations.
  const timelineLabel = timelineName(session.game.purchasedItems);
  const reconstructionsOwned = WISDOM_CARDS.filter(
    (card) => session.game.purchasedItems[card.id],
  ).length;
  // The first Reconstructions cost only category currency, so Reasoning (and
  // Think, its upgrades and category levels) stays hidden until they are
  // bought.
  const reasoningUnlocked =
    reconstructionsUnlocked && reconstructionsOwned >= REASONING_FREE_CARDS;
  const [genesisCount, setGenesisCount] = useGameField(
    session,
    checkpointer,
    "genesisCount",
    (value) => Number.isInteger(value) && value >= 0,
  );
  const [genesisHistory, setGenesisHistory] = useGameField(
    session,
    checkpointer,
    "genesisHistory",
    Array.isArray,
  );
  const [, setGenesisRecord] = useGameField(
    session,
    checkpointer,
    "genesisRecord",
    (value) => Number.isInteger(value) && value >= 0,
  );
  const [genesisSkills, setGenesisSkills] = useGameField(
    session,
    checkpointer,
    "genesisSkills",
    (value) => value !== null && typeof value === "object",
  );
  const [, setGenesisPending] = useGameField(
    session,
    checkpointer,
    "genesisPending",
    (value) => value === null || Number.isInteger(value?.years),
  );
  // How fast civilizations advance, in years a second, when Debug sets it
  // (null: each era's own speed, see yearsPerSecond).
  const [genesisDebugSpeed, setGenesisDebugSpeedState] = useState(() => {
    try {
      localStorage.removeItem(OLD_GENESIS_SPEED_FLAG);
      const stored = Number(localStorage.getItem(GENESIS_SPEED_FLAG));
      return stored > 0 ? stored : null;
    } catch {
      return null;
    }
  });
  const setGenesisDebugSpeed = useCallback((speed) => {
    const next = speed > 0 ? speed : null;
    setGenesisDebugSpeedState(next);
    try {
      if (next === null) localStorage.removeItem(GENESIS_SPEED_FLAG);
      else localStorage.setItem(GENESIS_SPEED_FLAG, String(next));
    } catch {
      // Not remembered where storage is blocked.
    }
  }, []);
  // The chance, in percent, that a Reconstruction's event happens on its
  // year, when Debug changes it (null: EVENT_CHANCE).
  const [genesisDebugEventChance, setGenesisDebugEventChanceState] = useState(
    () => {
      try {
        const stored = localStorage.getItem(GENESIS_EVENT_CHANCE_FLAG);
        const value = stored === null ? NaN : Number(stored);
        return value >= 0 && value <= 100 ? value : null;
      } catch {
        return null;
      }
    },
  );
  const setGenesisDebugEventChance = useCallback((percent) => {
    const next =
      Number.isFinite(percent) && percent >= 0 && percent <= 100
        ? percent
        : null;
    setGenesisDebugEventChanceState(next);
    try {
      if (next === null) localStorage.removeItem(GENESIS_EVENT_CHANCE_FLAG);
      else localStorage.setItem(GENESIS_EVENT_CHANCE_FLAG, String(next));
    } catch {
      // Not remembered where storage is blocked.
    }
  }, []);
  // The civilization playing on the Geneses tab: its number, the year it
  // has reached and its harvests so far, for its history; null when none is
  // playing.
  const [genesisLive, setGenesisLive] = useState(null);
  // A civilization is paid for as it starts, with its skills' currency
  // (false if the player lacks it), and gives its Wisdom once it ends (see
  // endGenesis).
  const startGenesis = useCallback(
    ({ number, cost, skills, name = null }) => {
      const balances = session.game.currencies;
      if (!canAffordCurrencies(cost, balances)) return false;
      for (const [currency, amount] of Object.entries(cost)) {
        balances[currency] = roundCurrency(balances[currency] - amount);
      }
      syncCurrencies();
      if (skills) setGenesisSkills({ ...skills });
      setGenesisPending({ years: 0 });
      setGenesisCount((count) => count + 1);
      setGenesisHistory((history) =>
        [...history, { number, years: 0, harvests: "", ...(name ? { name } : {}) }].slice(
          -GENESIS_HISTORY_LIMIT,
        ),
      );
      setGenesisLive({ number, year: 0, harvests: "" });
      return true;
    },
    [
      session,
      syncCurrencies,
      setGenesisSkills,
      setGenesisPending,
      setGenesisCount,
      setGenesisHistory,
    ],
  );
  // Each year of the civilization playing out: kept in the save (without a
  // re-render), so a reload still pays the years reached, and shown in its
  // history.
  const showGenesisYear = useCallback(
    (civ, number) => {
      if (civ.ended) return;
      if (session.game.genesisPending) {
        session.game.genesisPending = { years: civ.year };
        checkpointer.markDirty();
      }
      setGenesisLive({ number, year: civ.year, harvests: civ.harvests });
    },
    [session, checkpointer],
  );
  // Debug: each press of Force Catastrophe bumps this, bringing a
  // catastrophe to the civilization playing on the Geneses tab.
  const [catastropheRequest, setCatastropheRequest] = useState(0);
  // Debug: each change previews every written Reconstruction event on the
  // Geneses tab.
  const [eventPreviewRequest, setEventPreviewRequest] = useState(0);
  // The civilization playing out has ended (`civ`, or after a reload,
  // nothing but the years it reached): a Wisdom for each year it lasted.
  // Read from the save, so a second call does nothing.
  const endGenesis = useCallback(
    (civ = null, number = null) => {
      const pending = session.game.genesisPending;
      if (!pending) return;
      const years = civ ? civ.year : pending.years;
      const record = session.game.genesisRecord ?? 0;
      // Paid at the level this civilization leaves the player at.
      const earned = genesisWisdom(years, bestEra(Math.max(record, years)));
      setGenesisPending(null);
      if (years > record) setGenesisRecord(years);
      if (earned > 0) setWisdom((current) => current + earned);
      setGenesisHistory((history) =>
        history.map((entry, index) =>
          (number === null ? index === history.length - 1 : entry.number === number)
            ? {
                number: entry.number,
                ...(entry.name ? { name: entry.name } : {}),
                years,
                harvests: civ ? civ.harvests : entry.harvests,
                ...(civ?.won ? { won: true } : {}),
              }
            : entry,
        ),
      );
      setGenesisLive(null);
    },
    [session, setGenesisPending, setGenesisRecord, setWisdom, setGenesisHistory],
  );
  // A civilization a reload cut short is given its Wisdom on load.
  useEffect(() => {
    endGenesis();
    // Only on load: later ones end through the Geneses tab.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Auto Thinker is offered once the player first holds 30 Reasoning (see
  // thinkerRevealable), and stays offered from then on. Each Expand is offered once Knowledge
  // reaches 60% of its price, but not until EXPAND_COOLDOWN_MS after the last
  // one was bought (nor, for the first, until a Reconstruction is bought);
  // once offered, it stays until bought.
  const [reasoningThinkerRevealed, setReasoningThinkerRevealed] = useGameField(
    session,
    checkpointer,
    "reasoningThinkerRevealed",
    (value) => typeof value === "boolean",
  );
  // The highest Expand number offered so far.
  const [reasoningExpandRevealed, setReasoningExpandRevealed] = useGameField(
    session,
    checkpointer,
    "reasoningExpandRevealed",
    (value) => Number.isInteger(value) && value >= 0,
  );
  // When the last Expand was bought (Date.now()), or null.
  const [reasoningExpandBoughtAt, setReasoningExpandBoughtAt] = useGameField(
    session,
    checkpointer,
    "reasoningExpandBoughtAt",
    (value) => value === null || Number.isFinite(value),
  );
  const nextReasoning = nextReasoningCards(session.game.purchasedItems);
  // The first Expand waits for the player's first Reconstruction.
  const expandAllowed = (expand) =>
    expand.number > 1 ||
    WISDOM_CARDS.some((card) => session.game.purchasedItems[card.id]);
  const revealedReasoning = {
    thinker:
      reasoningThinkerRevealed ||
      autoThinkers(session.game.purchasedItems) > 0,
    expand:
      reasoningExpandRevealed >= nextReasoning.expand.number &&
      expandAllowed(nextReasoning.expand),
  };
  // Re-renders once the Expand cooldown is over, so the reveal below runs
  // even if Reasoning is not changing.
  const [, setExpandCooldownOver] = useState(0);
  useEffect(() => {
    const wait = expandCooldownEnds(reasoningExpandBoughtAt) - Date.now();
    if (!(wait > 0)) return undefined;
    const timer = setTimeout(
      () => setExpandCooldownOver((count) => count + 1),
      wait + 50,
    );
    return () => clearTimeout(timer);
  }, [reasoningExpandBoughtAt]);
  useEffect(() => {
    if (!reasoningUnlocked) return;
    const { expand } = nextReasoningCards(session.game.purchasedItems);
    if (!reasoningThinkerRevealed && thinkerRevealable(reasoning)) {
      setReasoningThinkerRevealed(true);
    }
    if (
      reasoningExpandRevealed < expand.number &&
      expandAllowed(expand) &&
      expandRevealable(expand, {
        knowledge,
        reasoning,
        lastBoughtAt: reasoningExpandBoughtAt,
      })
    ) {
      setReasoningExpandRevealed(expand.number);
    }
  });
  useEffect(() => {
    if (!reasoningUnlocked) return undefined;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      // Read on every tick, so an upgrade bought takes effect at once.
      const purchased = session.game.purchasedItems;
      const changed = advanceReasoning(session.game, (now - last) / 1000, {
        rate:
          reasoningRate(purchased) *
          productionMultiplier(session.game.understoodVitalArticles),
        max: reasoningMax(purchased),
      });
      last = now;
      if (changed) {
        syncReasoning();
        checkpointer.markDirty();
      }
    }, REASONING_TICK_MS);
    return () => clearInterval(timer);
  }, [reasoningUnlocked, session, checkpointer, syncReasoning]);
  // Events: one at a time, once the player has bought their 4th
  // Reconstruction card (see events.js). While one runs, every
  // article of its subject the player reads pays Reasoning, even past the
  // maximum; the excess drains away a little after the event ends. Events
  // are not saved: one running when the game closes is simply over.
  const [runningEvent, setRunningEvent] = useState(null);
  const runningEventRef = useRef(null);
  const updateRunningEvent = useCallback((next) => {
    runningEventRef.current = next;
    setRunningEvent(next);
  }, []);
  const lastEventId = useRef(null);
  const eventsUnlocked =
    EVENTS_ENABLED &&
    reasoningUnlocked &&
    eventsUnlockedFor(session.game.purchasedItems);
  // The player starts each event with Start Event, which is ready at once
  // when events unlock (or the game loads) and then EVENT_COOLDOWN_MS after
  // each event ends.
  // Saved, so a reload doesn't skip it; it is set when an event starts, so
  // reloading mid-event (which ends it) doesn't skip it either.
  const [eventCooldown, setEventCooldown] = useGameField(
    session,
    checkpointer,
    "eventCooldown",
    isCooldown,
  );
  // A drawn event starts at once (its two minutes begin) and shows in the
  // Events panel, like a quest.
  const beginEvent = useCallback(() => {
    const event = drawEvent(eventsJson, lastEventId.current);
    if (!event) return;
    lastEventId.current = event.id;
    const running = startEvent(event, reasoningMax(session.game.purchasedItems));
    updateRunningEvent(running);
    setEventCooldown({
      readyAt: running.expiresAt + EVENT_COOLDOWN_MS,
      ms: EVENT_COOLDOWN_MS,
    });
  }, [session, updateRunningEvent, setEventCooldown]);
  useEffect(() => {
    if (!runningEvent) return undefined;
    const timer = setTimeout(
      () => updateRunningEvent(null),
      Math.max(0, runningEvent.expiresAt - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [runningEvent, updateRunningEvent]);
  const eventStart =
    eventsUnlocked && !runningEvent
      ? {
          readyAt: eventCooldown?.readyAt ?? 0,
          cooldownMs: eventCooldown?.ms ?? 0,
          onStart: beginEvent,
        }
      : null;
  // Reasoning over the maximum, from an event, drains back down to it once no
  // event has run for EVENT_OVERFLOW_GRACE_MS (including just after the game
  // loads).
  useEffect(() => {
    if (runningEvent) return undefined;
    let frame = null;
    const timer = setTimeout(() => {
      const max = reasoningMax(session.game.purchasedItems);
      const start = session.game.reasoning;
      if (!(start > max)) return;
      const began = performance.now();
      const step = (now) => {
        const progress = Math.min(1, (now - began) / EVENT_OVERFLOW_DRAIN_MS);
        const eased = 1 - (1 - progress) ** 3;
        // Never above what is left, in case Reasoning was spent meanwhile.
        session.game.reasoning = Math.min(
          session.game.reasoning,
          start - (start - max) * eased,
        );
        syncReasoning();
        if (progress < 1) {
          frame = requestAnimationFrame(step);
        } else {
          frame = null;
          checkpointer.markDirty();
        }
      };
      frame = requestAnimationFrame(step);
    }, EVENT_OVERFLOW_GRACE_MS);
    return () => {
      clearTimeout(timer);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [runningEvent, session, syncReasoning, checkpointer]);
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
  const [, setHasLeftGeneralRoom] = useGameField(
    session,
    checkpointer,
    "hasLeftGeneralRoom",
    (value) => typeof value === "boolean",
  );
  const [, setHasOpenedVitalArticles] = useGameField(
    session,
    checkpointer,
    "hasOpenedVitalArticles",
    (value) => typeof value === "boolean",
  );
  // Whether the Epiphanies tab has opened: once the player first holds
  // enough Wisdom for their first Geneses upgrade, or once their fifth
  // civilization has ended, whichever comes first (so spending all their
  // Wisdom on upgrades can't keep it shut). It stays open from then on.
  const [epiphaniesUnlocked, setEpiphaniesUnlocked] = useGameField(
    session,
    checkpointer,
    "epiphaniesUnlocked",
    (value) => typeof value === "boolean",
  );
  const [hasEarnedWisdom, setHasEarnedWisdom] = useGameField(
    session,
    checkpointer,
    "hasEarnedWisdom",
    (value) => typeof value === "boolean",
  );
  // Wisdom shows once the player first earns some, and stays even after
  // spending it all.
  useEffect(() => {
    if (wisdom > 0 && !hasEarnedWisdom) {
      setHasEarnedWisdom(true);
    }
  }, [wisdom, hasEarnedWisdom, setHasEarnedWisdom]);
  useEffect(() => {
    if (epiphaniesUnlocked) return;
    const understood = understoodCount(understoodVitalArticles);
    const endedCivilizations =
      genesisCount - (session.game.genesisPending ? 1 : 0);
    if (
      understood > 0 ||
      wisdom >= cheapestFirstUpgradeCost() ||
      endedCivilizations >= EPIPHANIES_UNLOCK_CIVILIZATIONS
    ) {
      setEpiphaniesUnlocked(true);
    }
    // genesisHistory changes when a civilization ends.
  }, [
    session,
    wisdom,
    understoodVitalArticles,
    genesisCount,
    genesisHistory,
    epiphaniesUnlocked,
    setEpiphaniesUnlocked,
  ]);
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
  // Saves without per-category counts (or counts from older topic masks)
  // recount once in the background; rooms' progress updates when it ends.
  useEffect(() => {
    let cancelled = false;
    session.recountTopicsIfNeeded().then((counted) => {
      if (cancelled || !counted) return;
      setRoomRevision((value) => value + 1);
      checkpointer.markDirty();
    });
    return () => {
      cancelled = true;
    };
  }, [session, checkpointer]);
  // Entering and leaving rooms happen here; unlocks are recorded by the
  // session and shown on the next render (unlocks bump the room revision).
  const categoryHistory = [...(session.game.categoryHistory ?? [])];
  const recordCategoryEvent = useCallback(
    (kind, room) => {
      // The room the player is in: the last one entered and not yet left.
      const lastMove = [...(session.game.categoryHistory ?? [])]
        .reverse()
        .find((entry) => entry.kind === "enter" || entry.kind === "leave");
      // A new game starts in a room (the Starting Room) without entering it,
      // so with no move recorded yet the player is in the active room.
      const startRoom = lastMove
        ? null
        : session.room(activeRoomIdRef.current);
      const current =
        lastMove?.kind === "enter"
          ? { id: lastMove.roomId, label: lastMove.label }
          : startRoom
            ? { id: startRoom.id, label: historyRoomLabel(startRoom) }
            : null;
      if (kind === "enter") {
        // Entering the room the player is already in adds nothing.
        if (current?.id === room.id) return;
        // Going straight to another room leaves the current one first.
        if (current) session.addCategoryHistory("leave", current);
      } else if (kind === "leave") {
        // Leaving names the room as it was entered; with no room entered
        // there is nothing to leave.
        if (!current) return;
        room = current;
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
  // The Epiphany whose icon just dropped into its slot, while the slot
  // plays its landing.
  const [landingVitalArticle, setLandingVitalArticle] = useState(null);
  const [activeView, setActiveView] = useState(() =>
    session.game.doorUnlocked && session.game.lastView === "topics"
      ? "topics"
      : "articles",
  );
  // Opening the Reconstructions tab, however it is reached, starts Reasoning.
  useEffect(() => {
    if (activeView === "reconstructions") setHasOpenedReconstructions(true);
  }, [activeView, setHasOpenedReconstructions]);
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

  // Remembers, for the Rooms page, the article the player last had in front
  // of them in the active room.
  const noteOpenedArticle = useCallback(
    (seq) => {
      const room = session.rooms[activeRoomIdRef.current];
      if (!room) return;
      const title =
        seq === 0
          ? room.root?.title
          : room.history.find(
              (entry) => entry.kind === "article" && entry.seq === seq,
            )?.title;
      if (title && room.lastOpenedTitle !== title) {
        room.lastOpenedTitle = title;
        checkpointer.markDirty();
      }
    },
    [session, checkpointer],
  );

  const selectArticle = useCallback(
    (seq) => {
      currentArticleRef.current = seq;
      setCurrentArticle(seq);
      noteOpenedArticle(seq);
    },
    [noteOpenedArticle],
  );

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
        if (!items) {
          // No sequence written yet: play a placeholder, and leave it
          // unmarked so the real one still counts as unseen once it lands.
          setActiveVitalSequence({
            label,
            items: getTempVitalArticleSequence(label),
          });
          return;
        }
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
      // "> Understood Human" in the History, with its boost under it.
      session.addCategoryHistory("understand", { id: "general", label });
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

  const completeVitalArticleSequence = useCallback(
    ({ landed } = {}) => {
      setLandingVitalArticle(landed ? activeVitalSequence?.label : null);
      setActiveVitalSequence(null);
    },
    [activeVitalSequence],
  );

  useEffect(() => {
    setQuests((current) => {
      // Older saves may hold unfinished quests that no longer exist (the
      // "find a way out" quest and the "Unlock N categories" quests).
      const retired = Object.keys(current).filter(
        (id) =>
          !current[id].complete && !questList.some((quest) => quest.id === id),
      );
      // They may also hold several open intro quests at once; only one
      // quest is open at a time, so keep the earliest and let the rest
      // follow in turn.
      const openIntro = introQuestList.filter(
        (quest) => current[quest.id] && !current[quest.id].complete,
      );
      for (const quest of openIntro.slice(1)) retired.push(quest.id);
      // And quests whose clock doesn't match their latest definition: from
      // before every quest was timed, or now untimed (the first two).
      const latest = (id) =>
        questList.find((quest) => quest.id === id) ?? current[id].quest;
      const untimed = Object.keys(current).filter(
        (id) => timeOpenQuest(current[id], Date.now(), latest(id)) !== current[id],
      );
      if (retired.length === 0 && untimed.length === 0) return current;
      const now = Date.now();
      return Object.fromEntries(
        Object.entries(current)
          .filter(([id]) => !retired.includes(id))
          .map(([id, entry]) => [id, timeOpenQuest(entry, now, latest(id))]),
      );
    });
  }, [setQuests]);

  // Quests come one at a time when the player presses Start Quest: the intro
  // quests in order, then random ones. Each timed one lapses if not completed
  // in time. After a quest ends the button cools down, briefly until the
  // player buys their first room. The button appears once the first Auto
  // Opener is bought. Once every quest has been offered, no more come.
  const firstAutoBought = Boolean(session.game.purchasedItems["auto-opener-1"]);
  const openQuest = activeQuest(quests);
  const openQuestId = openQuest?.[0] ?? null;
  // When Start Quest is ready, and the length of the cooldown before it.
  // Saved, so a reload doesn't skip it.
  const [questCooldown, setQuestCooldown] = useGameField(
    session,
    checkpointer,
    "questCooldown",
    isCooldown,
  );
  const lastOpenQuestId = useRef(openQuestId);
  // Before paint, so the panel goes straight from the quest to "Next Quest
  // in ..." without a frame of "Quest Ready" between.
  useLayoutEffect(() => {
    const ended = lastOpenQuestId.current;
    if (ended && !openQuestId) {
      const ms = questCooldownMs(roomBought);
      setQuestCooldown({ readyAt: Date.now() + ms, ms });
    }
    lastOpenQuestId.current = openQuestId;
  }, [openQuestId, roomBought, setQuestCooldown]);
  const openQuestExpiresAt = openQuest?.[1].complete
    ? undefined
    : openQuest?.[1].expiresAt;
  // A timed quest lapses as its clock reaches 0:00, and its card goes. The
  // clock is checked often rather than with one long timeout, which stalls
  // while the computer sleeps or the tab is in the background and would
  // leave the card at 0:00.
  useEffect(() => {
    if (!openQuestId || typeof openQuestExpiresAt !== "number") return undefined;
    const check = () => {
      if (Date.now() >= openQuestExpiresAt) {
        setQuests((current) => expireQuest(current, openQuestId));
      }
    };
    check();
    const timer = setInterval(check, 250);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [openQuestId, openQuestExpiresAt, setQuests]);
  // Pays a completed quest's reward, into the room the player is in; its
  // card goes at once.
  const claimQuestReward = useCallback(
    (id) => {
      const entry = session.game.quests[id];
      if (!isUnclaimedQuest(entry)) return;
      const reward = entry.reward ?? entry.quest.reward ?? 0;
      setQuests(claimQuest(session.game.quests, id));
      setKnowledge((value) => value + reward);
      session.room(activeRoomIdRef.current).knowledge += reward;
      setRoomRevision((value) => value + 1);
    },
    [session, setQuests, setKnowledge],
  );
  const startQuest = useCallback(() => {
    setQuests((current) => {
      if (activeQuest(current)) return current;
      const intro = nextIntroQuest(current, introQuestList);
      if (intro) {
        return { ...current, [intro.id]: offerQuest(intro, intro.reward) };
      }
      if (!introQuestsComplete(current, introQuestList)) return current;
      const quest = nextRandomQuest(randomQuestList, current, session.visitedCount);
      if (typeof quest === "string") return current;
      return {
        ...current,
        [quest.id]: offerRandomQuest(quest, session.visitedCount),
      };
    });
  }, [session, setQuests]);
  // What Start Quest shows: nothing while a quest is open or once every quest
  // has been offered; dimmed while the only quests left need more articles.
  let questStart = null;
  if (firstAutoBought && !openQuest) {
    const next = introQuestsComplete(quests, introQuestList)
      ? nextRandomQuest(randomQuestList, quests, session.visitedCount, () => 0)
      : "intro";
    if (next !== "done") {
      questStart = {
        readyAt: questCooldown?.readyAt ?? 0,
        cooldownMs: questCooldown?.ms ?? 0,
        onStart: startQuest,
        locked: next === "wait",
      };
    }
  }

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
      // Read each turn, so an Epiphany speeds Autos up at once.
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
    // A new game starts without the debug Reconstructions override, so the
    // tab waits for the first room bought, as it would for a player.
    localStorage.removeItem(RECONSTRUCTIONS_FLAG);
    // Nor the debug Geneses speed: civilizations start advancing by hand.
    localStorage.removeItem(GENESIS_SPEED_FLAG);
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
      recordCategoryEvent("enter", {
        id: room.id,
        label: label ?? historyRoomLabel(room),
      });
      setActiveRoomId(roomId);
      setHistory(room.history);
      const nextCurrent = articleToFocus(room);
      currentArticleRef.current = nextCurrent;
      setCurrentArticle(nextCurrent);
      noteOpenedArticle(nextCurrent);
      closedArticlesRef.current = new Set();
      setClosedArticles(new Set());
      playerArticleHistory.current = [0, nextCurrent];
      setActiveView("articles");
    },
    [
      session,
      checkpointer,
      recordCategoryEvent,
      anchorArticlesOnRoom,
      noteOpenedArticle,
    ],
  );

  const showView = useCallback(
    (view) => {
      // Leaving the Article tab leaves the current room; coming back to it
      // re-enters the room, under the label it was last entered with.
      if (activeView === "articles" && view !== "articles") {
        recordCategoryEvent("leave");
      }
      if (activeView !== "articles" && view === "articles") {
        const room = session.room(activeRoomIdRef.current);
        const lastEnter = [...(session.game.categoryHistory ?? [])]
          .reverse()
          .find((entry) => entry.kind === "enter" && entry.roomId === room.id);
        recordCategoryEvent("enter", {
          id: room.id,
          label: lastEnter?.label ?? historyRoomLabel(room),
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
      // rooms with space (the debug control), or, bought outside a room (the
      // Rooms, Reconstructions or Geneses tab),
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
  // Debug: puts the save where a regular player is when Geneses unlocks
  // (see skipToGeneses.js): its rooms bought and given categories, its
  // Autos, upgrades, levels and first Reconstructions bought, the intro
  // quests done, and its balances set. Never takes away rooms, Autos or
  // purchases already held.
  const skipToGeneses = useCallback(async () => {
    const skip = GENESES_SKIP;
    const have = {};
    for (const room of session.autoRooms) {
      const currency = room.category ? categoryCurrency(room.category)?.id : null;
      if (currency) have[currency] = (have[currency] ?? 0) + 1;
    }
    while (session.autoRooms.length < skip.rooms) session.addAutoRoom();
    for (const room of [...session.autoRooms]) {
      if (room.category !== null) continue;
      session.ensureRoomChoices(room.id);
      if (!room.choices) continue;
      const choice = pickSkipCategory(room.choices, have);
      try {
        await session.chooseRoomCategory(room.id, choice.category);
      } catch (pickError) {
        if (!(pickError instanceof GraphError)) throw pickError;
        console.error("Could not unlock the category:", pickError);
      }
      const currency = categoryCurrency(choice.category)?.id;
      if (currency) have[currency] = (have[currency] ?? 0) + 1;
    }
    setPickingRoomId(null);
    changeRooms(() => {});
    updateGlobalPurchases((current) => genesesSkipPurchases(current));
    updateGlobalAutos((current) => Math.max(current, skip.autos));
    setKnowledge(skip.knowledge);
    session.game.reasoning = skip.reasoning;
    syncReasoning();
    for (const { id } of CURRENCIES) {
      session.game.currencies[id] = roundCurrency(skip.currencies[id] ?? 0);
    }
    syncCurrencies();
    setReasoningThinkerRevealed(true);
    setReasoningExpandRevealed((current) => Math.max(current, skip.expands));
    setHasOpenedReconstructions(true);
    setHasLeftGeneralRoom(true);
    setQuests((current) => {
      const next = { ...current };
      for (const quest of introQuestList) {
        if (next[quest.id]?.complete) continue;
        const { expiresAt: _expiresAt, ...entry } = offerQuest(quest, quest.reward);
        next[quest.id] = { ...entry, complete: true, claimed: true };
      }
      return next;
    });
    checkpointer.markDirty();
    setActiveView("geneses");
  }, [
    session,
    changeRooms,
    updateGlobalPurchases,
    updateGlobalAutos,
    setKnowledge,
    syncReasoning,
    syncCurrencies,
    setReasoningThinkerRevealed,
    setReasoningExpandRevealed,
    setHasOpenedReconstructions,
    setHasLeftGeneralRoom,
    setQuests,
    checkpointer,
  ]);
  // Rooms still picking their category are not shown in the tree, so the
  // picker reopens on its own for any left waiting (say, after a reload).
  useEffect(() => {
    if (pickingRoomId !== null) return;
    const pending = session.autoRooms.find((room) => room.category === null);
    if (pending) showRoomCategoryPicker(pending.id);
  });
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
  // Category levels, bought in Reasoning from the + beside each branch's level.
  const buyCategoryLevel = useCallback(
    (currencyId) => {
      const currency = CURRENCIES.find((entry) => entry.id === currencyId);
      if (!currency) return;
      const card = nextLevelCard(currency, session.game.purchasedItems);
      if (session.game.reasoning < card.reasoning) return;
      session.game.reasoning -= card.reasoning;
      syncReasoning();
      updateGlobalPurchases((current) => ({ ...current, [card.id]: true }));
      session.addCategoryHistory("level", {
        id: "general",
        label: `${currency.name} Lvl ${categoryLevel(currencyId, session.game.purchasedItems)}`,
      });
    },
    [session, syncReasoning, updateGlobalPurchases],
  );
  // After a Reasoning upgrade `card` is bought (in Knowledge): buying an
  // Expand starts the wait before the next is offered.
  const onReasoningUpgrade = useCallback(
    (card) => {
      if (card.id.startsWith("reasoning-expand-")) {
        setReasoningExpandBoughtAt(Date.now());
      }
    },
    [setReasoningExpandBoughtAt],
  );
  // The Think button: one Reasoning, up to the capacity.
  const thinkOnce = useCallback(() => {
    if (think(session.game, reasoningMax(session.game.purchasedItems))) {
      syncReasoning();
      checkpointer.markDirty();
    }
  }, [session, syncReasoning, checkpointer]);
  // Buys the next Geneses upgrade (Training or Settlers, see
  // genesisUpgrades.js) with Wisdom; the skill budget and starting Population
  // follow from purchasedItems.
  const buyGenesisUpgrade = useCallback(
    (card) => {
      if (session.game.purchasedItems[card.id]) return;
      if (!(session.game.wisdom >= card.cost)) return;
      setWisdom((current) => Math.round((current - card.cost) * 100) / 100);
      updateGlobalPurchases((current) => ({ ...current, [card.id]: true }));
    },
    [session, setWisdom, updateGlobalPurchases],
  );
  // + on a room moves `count` unassigned Autos into it (as many as fit and
  // are free); - moves `count` back out (Infinity: all of them).
  const assignRoomAuto = useCallback(
    (roomId, count = 1) =>
      changeRooms(() => {
        for (let moved = 0; moved < count; moved += 1) {
          if (!session.addRoomAuto(roomId)) break;
        }
      }),
    [session, changeRooms],
  );
  const unassignRoomAuto = useCallback(
    (roomId, count = 1) =>
      changeRooms(() => {
        for (let moved = 0; moved < count; moved += 1) {
          if (!session.removeRoomAuto(roomId)) break;
        }
      }),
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
        if (result.globalNew) {
          syncArticles();
          syncKnowledge();
        }
        // An article new to a category room earns its currency even when it
        // was opened elsewhere before.
        syncCurrencies();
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
    async (categories, articleSeq, articleTitle, kingdom = null) => {
      // Like quests below, judge by the event's latest definition, so changes
      // to events.json apply to an event already running.
      const running = runningEventRef.current;
      const latestEvent =
        running && eventsJson.find((event) => event.id === running.event.id);
      const claim = claimEvent(
        latestEvent ? { ...running, event: latestEvent } : running,
        { categories, kingdom },
        articleTitle,
      );
      if (claim.paid > 0) {
        updateRunningEvent(claim.running);
        session.game.reasoning += claim.paid;
        syncReasoning();
        checkpointer.markDirty();
      }
      const eventHit = claim.paid > 0 ? "event" : false;
      if (!canCompleteQuest(articleTitle)) return eventHit;
      const current = session.game.quests;
      for (const id of Object.keys(current)) {
        const questEntry = current[id];
        // An untimed quest has no expiresAt and never lapses.
        if (
          questEntry.complete ||
          (questEntry.expiresAt !== undefined &&
            !(questEntry.expiresAt > Date.now()))
        ) {
          continue;
        }
        const latestQuest =
          questList.find((quest) => quest.id == questEntry.quest.id) ??
          questEntry.quest;

        if (questMatches(latestQuest, categories, articleTitle)) {
          // The reward waits for the player to press Claim.
          const nextQuests = {
            ...current,
            [id]: {
              ...questEntry,
              complete: true,
              claimed: false,
              reward: questEntry.reward ?? latestQuest.reward ?? 0,
            },
          };
          setQuests(nextQuests);
          console.log("Quest complete: " + questEntry.quest.id);
          pushHistory([{ kind: "quest", articleSeq, title: articleTitle }]);
          return "quest";
        }
      }
      return eventHit;
    },
    [
      session,
      setQuests,
      pushHistory,
      updateRunningEvent,
      syncReasoning,
      checkpointer,
    ],
  );

  // Spends a Wisdom entry's currencies from the live save. Returns false,
  // buying nothing, when the balances no longer cover it.
  const buyWisdomCard = useCallback(
    (card) => {
      const game = session.game;
      const balances = game.currencies;
      if (!canAffordCurrencies(card.cost, balances)) return false;
      if (game.reasoning < (card.reasoning ?? 0)) return false;
      for (const [currency, amount] of Object.entries(card.cost)) {
        balances[currency] = roundCurrency(balances[currency] - amount);
      }
      game.reasoning -= card.reasoning ?? 0;
      syncCurrencies();
      syncReasoning();
      recordCategoryEvent("learn", { id: "", label: card.skill });
      // Reconstructions grant Knowledge; Wisdom comes from the Geneses
      // tab's civilizations.
      if (card.knowledge) setKnowledge((current) => current + card.knowledge);
      checkpointer.markDirty();
      return true;
    },
    [
      session,
      syncCurrencies,
      syncReasoning,
      setKnowledge,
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
  // Debug: sets every category currency to `amount`.
  const setDebugCurrency = useCallback(
    (amount) => {
      const balances = session.game.currencies;
      for (const { id } of CURRENCIES) balances[id] = roundCurrency(amount);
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

  // A "!" on the Reconstructions and Epiphanies tabs while the next entry
  // there can be bought: spending elsewhere (rooms, Geneses upgrades) clears it.
  const nextWisdomCard = WISDOM_CARDS.find(
    (card) => !session.game.purchasedItems[card.id],
  );
  // Geneses unlocks once the player has completed their 5th Reconstruction
  // (or with the debug Reconstructions override).
  const genesesUnlocked =
    reconstructionsUnlocked &&
    (reconstructionsOwned >= GENESES_UNLOCK_RECONSTRUCTIONS ||
      forceReconstructions);
  // The Geneses upgrades are offered once the first civilization has ended:
  // a second has started, or the first is no longer playing out.
  const endedGenesisCount =
    genesisCount - (session.game.genesisPending ? 1 : 0);
  const firstGenesisEnded = endedGenesisCount >= 1;
  const canBuyNextReconstruction =
    nextWisdomCard !== undefined &&
    canAffordCurrencies(nextWisdomCard.cost, currencies) &&
    reasoning >= nextWisdomCard.reasoning;
  const reconstructionAlert = canBuyNextReconstruction;

  const vitalUnderstood = understoodCount(understoodVitalArticles);
  const canUnderstandNextVital =
    vitalUnderstood < VITAL_ARTICLE_COUNT &&
    wisdom >= vitalArticleCost(vitalUnderstood);
  const vitalAlert = canUnderstandNextVital;
  // Epiphanies: once the player can first afford a Vital Article (or with
  // the debug Wisdom override).
  const showEpiphanies =
    epiphaniesUnlocked || vitalUnderstood > 0 || debugWisdomUnlocked;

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
  const roomsGlow = useFirstPurchaseGlow(
    "topics",
    activeView,
    session.autoRooms.length <= 1,
    knowledge >= nextRoomCost(session.autoRooms.length),
  );
  const reconstructionsGlow = useFirstPurchaseGlow(
    "reconstructions",
    activeView,
    reconstructionsOwned === 0,
    canBuyNextReconstruction,
  );
  const epiphaniesGlow = useFirstPurchaseGlow(
    "vital",
    activeView,
    vitalUnderstood === 0,
    canUnderstandNextVital,
  );
  const tabs = [
    { view: "articles", label: "Articles" },
    ...(roomsRevealed
      ? [
          {
            view: "topics",
            label: "Rooms",
            highlight: roomsGlow,
          },
        ]
      : []),
    ...(reconstructionsUnlocked
      ? [
          {
            view: "reconstructions",
            label: timelineLabel,
            // Glows once the first Reconstruction can be bought.
            highlight: reconstructionsGlow,
            alert: reconstructionAlert,
          },
        ]
      : []),
    // Geneses launches civilizations from the player's reconstructions.
    ...(genesesUnlocked ? [{ view: "geneses", label: "Geneses" }] : []),
    ...(showEpiphanies
      ? [
          {
            view: "vital",
            label: "Epiphanies",
            highlight: epiphaniesGlow,
            alert: vitalAlert,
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
  const balances = { ...currencies, knowledge, reasoning, wisdom };
  return (
    <BalancesContext.Provider value={balances}>
      <div id="content">
        <Debug
          autos={autos}
          setAutos={updateGlobalAutos}
          setKnowledge={setKnowledge}
          wisdom={wisdom}
          setWisdom={setDebugWisdom}
          showDonationBanner={showDonationBanner}
          onToggleDonationBanner={() =>
            setShowDonationBanner((shown) => !shown)
          }
          onGiveCurrency={() => giveDebugCurrency(DEBUG_CURRENCY_GIFT)}
          onSkipToGeneses={skipToGeneses}
          setCurrency={setDebugCurrency}
          onStartEvent={EVENTS_ENABLED ? beginEvent : null}
          onForceCatastrophe={
            genesesUnlocked
              ? () => setCatastropheRequest((count) => count + 1)
              : null
          }
          onPreviewEvents={() => {
            // Geneses needs to be showing: force it open if it isn't yet.
            if (!genesesUnlocked && !forceReconstructions) toggleReconstructions();
            setActiveView("geneses");
            setEventPreviewRequest((count) => count + 1);
          }}
          forceReconstructions={forceReconstructions}
          activeView={activeView}
          onToggleVitalArticles={() =>
            setActiveView((view) => (view === "vital" ? "topics" : "vital"))
          }
          genesisSpeed={genesisDebugSpeed}
          setGenesisSpeed={setGenesisDebugSpeed}
          genesisEventChance={genesisDebugEventChance}
          setGenesisEventChance={setGenesisDebugEventChance}
          startedAt={session.createdAt}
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
          graphVersion={graphVersion(
            session.graph.manifest.snapshotId,
            session.graph.topicRevisionId,
          )}
          savesPersist={session.store.persistent}
        />
        <RoomCategoryPicker
          room={session.autoRooms.find((entry) => entry.id === pickingRoomId)}
          purchasedItems={session.game.purchasedItems}
          onPick={pickRoomCategory}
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
                    {tab.alert && (
                      <span
                        className="page-tab-alert"
                        role="img"
                        aria-label="Something can be bought"
                      >
                        !
                      </span>
                    )}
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
                  (autos) => articlesPerSecond(autos) * rateMultiplier,
                  (id) => categoryOutput(id, session.game.purchasedItems),
                )}
                unlockedCategories={Object.keys(session.rooms)}
                rateMultiplier={rateMultiplier}
                activeView={activeView}
                currentAutoRoomId={shownAutoRoom?.id ?? null}
                onlyAutoRoomId={
                  session.autoRooms.length === 1
                    ? session.autoRooms[0].id
                    : null
                }
                roomTitle={
                  activeView === "articles" && shownAutoRoom?.id !== 1
                    ? activeRoomTitle
                    : null
                }
                showReasoningUpgrades={reasoningUnlocked}
                reasoning={
                  reasoningUnlocked
                    ? {
                        value: reasoning,
                        max: reasoningMax(session.game.purchasedItems),
                        thinkers: autoThinkers(session.game.purchasedItems),
                        rate:
                          reasoningRate(session.game.purchasedItems) *
                          rateMultiplier,
                      }
                    : null
                }
                revealedReasoning={revealedReasoning}
                onReasoningUpgrade={onReasoningUpgrade}
                genesisOffers={
                  genesesUnlocked && firstGenesisEnded
                    ? [
                        ...GENESIS_UPGRADE_KINDS.map((kind) =>
                          nextGenesisUpgrade(kind, session.game.purchasedItems),
                        )
                          .filter(Boolean)
                          .map((card) => ({
                            card,
                            canBuy: wisdom >= card.cost,
                            attention: false,
                            buy: () => buyGenesisUpgrade(card),
                          })),
                      ]
                    : null
                }
                // Counts from 0 when the upgrades unlock (the first
                // civilization has ended), up one with each run started.
                civilizationCount={
                  genesesUnlocked && firstGenesisEnded
                    ? Math.max(0, genesisCount - 1)
                    : null
                }
                onThink={thinkOnce}
              />
              <div
                className={`middle-column${showDonationBanner ? " has-banner" : ""}`}
              >
                {showDonationBanner && (
                  <DonationBanner
                    onClose={() => setShowDonationBanner(false)}
                  />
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
                          (id != 0 &&
                            id != currentArticle &&
                            !recentArticles.has(id))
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
                        ROOM_CAPACITY_UPGRADES &&
                        (session.autoRooms.length > 1 ||
                          session.autoRooms.some((room) => roomUpgrades(room) > 0))
                      }
                      onBuyCapacity={buyRoomCapacity}
                      purchasedItems={session.game.purchasedItems}
                      reasoning={reasoning}
                      showLevelUpgrades={reasoningUnlocked}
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
                      aria-label={timelineLabel}
                      aria-hidden={activeView !== "reconstructions"}
                      inert={activeView !== "reconstructions"}
                    >
                      <Reconstructions
                        purchasedItems={session.game.purchasedItems}
                        currencies={currencies}
                        reasoning={reasoning}
                        onBuy={buyReconstruction}
                        active={activeView === "reconstructions"}
                      />
                    </section>
                  )}
                  {genesesUnlocked && (
                    <section
                      className="geneses-view"
                      aria-label="Geneses"
                      aria-hidden={activeView !== "geneses"}
                      inert={activeView !== "geneses"}
                    >
                      <Geneses
                        simulationCount={genesisCount}
                        lastSkills={genesisSkills}
                        currencies={currencies}
                        purchasedItems={session.game.purchasedItems}
                        skillBudget={skillBudget(session.game.purchasedItems)}
                        record={session.game.genesisRecord ?? 0}
                        startPopulation={startPopulation(session.game.purchasedItems)}
                        debugYearsPerSecond={genesisDebugSpeed}
                        eventChance={
                          genesisDebugEventChance === null
                            ? EVENT_CHANCE
                            : genesisDebugEventChance / 100
                        }
                        catastropheRequest={catastropheRequest}
                        eventPreviewRequest={eventPreviewRequest}
                        onStart={startGenesis}
                        onYear={showGenesisYear}
                        onEnd={endGenesis}
                        active={activeView === "geneses"}
                        startedAt={session.createdAt}
                        openedPercent={openedPercent}
                        onReset={reset}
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
                      // Its slot stays empty until the sequence's icon
                      // lands in it.
                      pendingLabel={activeVitalSequence?.label}
                      landingLabel={landingVitalArticle}
                      onLanded={() => setLandingVitalArticle(null)}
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
                questStart={questStart}
                onClaimQuest={claimQuestReward}
                runningEvent={runningEvent}
                eventStart={eventStart}
                showHistory={activeView === "articles"}
                categoryHistory={categoryHistory}
                onOpenRoom={(id) => {
                  const room = session.autoRooms.find(
                    (entry) => entry.id === id,
                  );
                  if (room?.category === null) showRoomCategoryPicker(id);
                  else if (room) enterAutoRoom(room);
                }}
                onOpenCategoryRoom={(categoryId) => {
                  const room = session.autoRooms.find(
                    (entry) => entry.category === categoryId,
                  );
                  if (room) enterAutoRoom(room);
                  else if (session.rooms[categoryId])
                    enterTopicRoom(categoryId);
                }}
                showCategoryHistory={
                  activeView === "topics" ||
                  activeView === "reconstructions" ||
                  activeView === "vital"
                }
                genesisHistory={genesisHistory}
                genesisLive={genesisLive}
                showGenesisHistory={activeView === "geneses"}
              />
            </div>
          </div>
        </div>
      </div>
    </BalancesContext.Provider>
  );
}

export default App;
