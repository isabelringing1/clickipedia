import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CURRENCIES } from "./game/currencies.js";
import {
  GENESIS_SKILLS as SKILLS,
  SKILL_PRICE,
  UNASSIGNED_SKILLS_NAME,
  CATASTROPHE_BY_ID,
  ERAS,
  ZERO_SKILL_LUCK,
  CIVILIZATION_NAME_LENGTH,
  defaultCivilizationName,
  EVENT_CHANCE,
  MIRACLE_OPTION,
  advanceYear,
  bestEra,
  eraAt,
  eraLength,
  skillPrice as skillPriceAt,
  wisdomPayout,
  affordableSkills,
  assignedSkills,
  catastropheOptions,
  describeGift,
  forceCatastrophe,
  genesisWisdom,
  luck,
  reconstructionEffect,
  resolveEvent,
  skillsCost,
  startCivilization,
  yearsPerSecond,
} from "./game/civilization.js";
import { WISDOM_CARDS } from "./wisdomCards.js";
import {
  WRITTEN_EVENT_CARDS,
  catastropheEvent,
  ERA_CATASTROPHE_PREVIEWS,
  genesisEvent,
  giftEvent,
} from "./genesisEvents.js";
import { formatNumber } from "./format.js";
import GenesisBackdrop, { BOARD_PX } from "./GenesisBackdrop.jsx";

// How often a running civilization's clock ticks, the most time one tick
// may play out, and the most years it may play (a guard for a Debug speed
// far above the eras' own).
const TICK_MS = 50;
const MAX_TICK_SECONDS = 0.25;
const MAX_YEARS_PER_TICK = 1000;

// How wide an event image is shown beside the description: an article
// thumbnail's default width.
// An image's own sideWidth, if it has one, shows it narrower or wider.
const SIDE_IMAGE_WIDTH = 220;
// An image this many times wider than tall (a strip, like Counting's bone)
// goes under the description instead.
const STRIP_IMAGE_RATIO = 2;

const CURRENCY_BY_ID = Object.fromEntries(
  CURRENCIES.map((currency) => [currency.id, currency]),
);
const SKILL_BY_ID = Object.fromEntries(
  SKILLS.map((skill) => [skill.id, skill]),
);
const SKILL_NAME = Object.fromEntries(
  SKILLS.map((skill) => [skill.id, skill.name]),
);

// A whole number of people (a civilization's Population is kept exact).
const people = (population) =>
  formatNumber(Math.floor(Math.max(0, population)));

// The next civilization's name, as a title: clicked, it turns into an empty
// field with the suggested name as its placeholder. Leaving it (or Enter)
// keeps what was typed; nothing but spaces goes back to the suggestion.
function CivilizationName({ suggested, value, onChange }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const finish = () => {
    setEditing(false);
    onChange(draft.trim());
  };
  if (editing) {
    return (
      <input
        className="genesis-title genesis-name-input"
        aria-label="Civilization name"
        autoFocus
        maxLength={CIVILIZATION_NAME_LENGTH}
        placeholder={suggested}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={finish}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === "Escape")
            event.currentTarget.blur();
        }}
      />
    );
  }
  return (
    <h2 className="genesis-title">
      <button
        type="button"
        className="genesis-name-button"
        title="Rename this civilization"
        onClick={() => {
          setDraft("");
          setEditing(true);
        }}
      >
        {value || suggested}
      </button>
    </h2>
  );
}

// What a skill at 0 costs, as its warning says.
const zeroSkillWarning = (name) =>
  `No ${name}: −${Math.round(ZERO_SKILL_LUCK * 100)}% Luck`;

// Luck as the player reads it, and what it means.
const LUCK_TITLE =
  "How likely a good harvest is against a poor one: at 100% they are even, below it poor harvests come more often";

// Luck, with the Miracles left beside it once there are any.
function LuckLine({ civ }) {
  const value = luck(civ);
  return (
    <div className="genesis-luck">
      <span
        className={value < 1 ? "genesis-resource-empty" : undefined}
        title={LUCK_TITLE}
      >
        Luck {Math.round(value * 100)}%
      </span>
      {civ.miracles > 0 && (
        <span className="genesis-miracles">
          Miracles {formatNumber(civ.miracles)}
        </span>
      )}
    </div>
  );
}

// How far through the run `year` is, from 0 to 1: each era takes an equal
// share, however long it lasts.
function runShare(year) {
  const era = eraAt(year);
  const within = Math.min(
    1,
    Math.max(0, (year - ERAS[era].start) / eraLength(era)),
  );
  return Math.min(1, (era + within) / ERAS.length);
}

// A bar of the run, divided by era: the best civilization's reach in light
// gray, `year` (the one playing, if any) in darker gray over it.
function RunProgress({ year = null, record }) {
  return (
    <div
      className="genesis-progress"
      role="img"
      aria-label={`Best: ${formatNumber(record)} years${year === null ? "" : `. Now: ${formatNumber(year)} years`}`}
    >
      <div
        className="genesis-progress-best"
        style={{ width: `${runShare(record) * 100}%` }}
      />
      {year !== null && (
        <div
          className="genesis-progress-now"
          style={{ width: `${runShare(year) * 100}%` }}
        />
      )}
      {ERAS.slice(1).map((era, index) => (
        <div
          key={era.id}
          className="genesis-progress-division"
          style={{ left: `${((index + 1) / ERAS.length) * 100}%` }}
          title={era.name}
        />
      ))}
    </div>
  );
}

// "×3", "×1.5".
// A price or multiplier, with up to two decimals below 1,000.
const amount = (value) =>
  value < 1000 ? String(Number(value.toFixed(2))) : formatNumber(value);
const times = (value) => `×${amount(value)}`;

// A − or + button that steps once when pressed, then, held down past
// HOLD_DELAY_MS, by HOLD_STEP every HOLD_REPEAT_MS. `onStep` is given the
// step; it is read at each one, so it may change while held.
const HOLD_DELAY_MS = 400;
const HOLD_REPEAT_MS = 100;
const HOLD_STEP = 10;

function HoldButton({ onStep, disabled, children, ...props }) {
  const stepRef = useRef(onStep);
  stepRef.current = onStep;
  const timers = useRef({ delay: null, repeat: null });
  const stop = () => {
    clearTimeout(timers.current.delay);
    clearInterval(timers.current.repeat);
    timers.current = { delay: null, repeat: null };
  };
  useEffect(() => stop, []);
  useEffect(() => {
    if (disabled) stop();
  }, [disabled]);
  return (
    <button
      {...props}
      type="button"
      disabled={disabled}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        stop();
        stepRef.current(1);
        timers.current.delay = setTimeout(() => {
          timers.current.repeat = setInterval(
            () => stepRef.current(HOLD_STEP),
            HOLD_REPEAT_MS,
          );
        }, HOLD_DELAY_MS);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      // From the keyboard (a pointer's press has already stepped).
      onClick={(event) => {
        if (event.detail === 0) stepRef.current(1);
      }}
    >
      {children}
    </button>
  );
}

// The waiting event of `civ` as the box shows it: { title, desc, image,
// buttons: [{ key, label, detail, answer, disabled }], gifts } — gifts lays
// the buttons out one above another, each with its detail under it.
// `civName` is what the civilization is called.
function eventView(civ, purchasedItems, civName) {
  const event = civ.pendingEvent;
  if (!event) return null;
  if (event.kind === "reconstruction") {
    const card = WISDOM_CARDS[event.index];
    const text = genesisEvent(card);
    const effect = reconstructionEffect(civ);
    const owned = purchasedItems[card.id] === true;
    return {
      title: text.title,
      desc: text.desc,
      image: text.image,
      reconstruction: true,
      // The Reconstruction's answer first, as Wikipedia's progressive
      // (blue) button; the other plainer under it, its loss in red.
      buttons: [
        {
          key: "yes",
          label: text.yes,
          detail: `×${effect.growth} Population`,
          answer: true,
          disabled: !owned,
          tone: "progressive",
        },
        {
          key: "no",
          label: text.no,
          detail: `−${formatNumber(effect.loss)} Population`,
          answer: false,
          tone: "loss",
        },
      ],
    };
  }
  if (event.kind === "catastrophe") {
    const text = catastropheEvent(event.id, ERAS[civ.era].id);
    return {
      title: text.title,
      desc: text.desc,
      image: text.image,
      // No Miracle to offer without one.
      buttons: catastropheOptions(civ, event.id)
        .filter((option) => option.id !== MIRACLE_OPTION || civ.miracles > 0)
        .map((option) => ({
          key: option.id,
          label: text.labels[option.id] ?? option.label,
          detail:
            option.id === MIRACLE_OPTION
              ? `${formatNumber(civ.miracles)} left`
              : option.skill
                ? `−${formatNumber(option.amount)} ${SKILL_NAME[option.skill]}`
                : `−${formatNumber(option.population)} Population`,
          answer: option.id,
          disabled: !option.affordable,
        })),
    };
  }
  const text = giftEvent(ERAS[event.era], civName);
  return {
    title: text.title,
    desc: text.desc,
    image: text.image,
    gifts: true,
    buttons: event.choices.map((id) => {
      const gift = describeGift(civ, id);
      return { key: id, label: gift.title, detail: gift.desc, answer: id };
    }),
  };
}

// What Debug's preview shows, in order: each written Reconstruction event,
// then each era's version of the catastrophes worded by era, as EventBox
// takes them. Any button moves to the next.
const PREVIEW_EVENTS = [
  ...WRITTEN_EVENT_CARDS.map((card) => {
    const text = genesisEvent(card);
    return {
      ...text,
      reconstruction: true,
      buttons: [
        { key: "yes", label: text.yes, answer: true, tone: "progressive" },
        { key: "no", label: text.no, answer: false, tone: "loss" },
      ],
    };
  }),
  ...ERA_CATASTROPHE_PREVIEWS.map((text) => ({
    title: text.title,
    desc: text.desc,
    image: text.image,
    buttons: [
      ...CATASTROPHE_BY_ID[text.id].options.map((option) => ({
        key: option.id,
        label: text.labels[option.id] ?? option.label,
        detail: option.skill ? SKILL_NAME[option.skill] : "Population",
        answer: option.id,
      })),
      { key: MIRACLE_OPTION, label: "Use a Miracle", answer: MIRACLE_OPTION },
    ],
  })),
];

// A button's label, with each [text] in it (a Reconstruction's name, as in
// "Start a fire [Fire]") set apart so it shows unbolded.
function labelParts(label) {
  return label.split(/(\[[^\]]*\])/).map((part, index) =>
    /^\[[^\]]*\]$/.test(part) ? (
      <span key={index} className="genesis-event-button-tag">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

// A caption's text, with each [text](url) in it made a link.
function captionParts(caption) {
  return caption.split(/(\[[^\]]+\]\([^)]+\))/).map((part, index) => {
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (!link) return part;
    return (
      <a key={index} href={link[2]} target="_blank" rel="noreferrer">
        {link[1]}
      </a>
    );
  });
}

// An event's box over the board: its title, description, image and
// buttons (see eventView). `onAnswer` is given the button's answer.
// How far up an event box over the board must sit so its bottom stays above
// the Population and skill counts under the board: a box taller than the
// board would otherwise hang over them. It never rises past the top of the
// Geneses view.
const EVENT_BOX_MARGIN = 8;

function useLiftOffStatus(boxRef) {
  const [lift, setLift] = useState(0);
  useLayoutEffect(() => {
    const box = boxRef.current;
    const area = box?.parentElement;
    if (!box || !area) return undefined;
    const measure = () => {
      const view = box.closest(".geneses");
      const areaRect = area.getBoundingClientRect();
      const boxHeight = box.offsetHeight;
      const centeredTop = areaRect.top + (areaRect.height - boxHeight) / 2;
      const bottomTop = areaRect.bottom - boxHeight;
      const lowestTop = view
        ? view.getBoundingClientRect().top + EVENT_BOX_MARGIN
        : -Infinity;
      const top = Math.max(Math.min(centeredTop, bottomTop), lowestTop);
      setLift(Math.max(0, centeredTop - top));
    };
    measure();
    // Its image loads after it shows, and makes it taller.
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(area);
    return () => observer.disconnect();
  }, [boxRef]);
  return lift;
}

function EventBox({ event, onAnswer }) {
  const boxRef = useRef(null);
  const lift = useLiftOffStatus(boxRef);
  const image = event.image ?? null;
  const side = image !== null && image.width < image.height * STRIP_IMAGE_RATIO;
  const imageWidth = side
    ? Math.min(image.width, image.sideWidth ?? SIDE_IMAGE_WIDTH)
    : image?.width;
  const figure = image && (
    // Wikipedia's thumbnail markup, so it is styled as an article's
    // image, but without the link (and its mw-file-description class)
    // that draws the enlarge icon.
    <div className="mw-parser-output genesis-event-image">
      <figure typeof="mw:File/Thumb">
        <span className="genesis-event-image-frame">
          <img
            className="mw-file-element"
            src={image.src}
            srcSet={image.srcSet}
            width={imageWidth}
            height={Math.round((image.height * imageWidth) / image.width)}
            alt=""
            decoding="async"
          />
        </span>
        <figcaption>{captionParts(image.caption)}</figcaption>
      </figure>
    </div>
  );
  const desc = (
    <div className="genesis-result genesis-event-desc">
      {/* A blank line in the description starts a new paragraph. */}
      {String(event.desc)
        .split("\n\n")
        .map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
    </div>
  );
  const buttons = (
    <div
      className={`genesis-event-buttons${
        event.gifts ? " genesis-gift-buttons" : ""
      }${event.reconstruction ? " genesis-reconstruction-buttons" : ""}`}
    >
      {event.buttons.map((button) => (
        <button
          key={button.key}
          className={`topic-auto-buy think-button genesis-event-button${
            button.tone ? ` genesis-event-button-${button.tone}` : ""
          }`}
          type="button"
          disabled={button.disabled}
          onClick={() => onAnswer(button.answer)}
        >
          <span className="genesis-event-button-label">
            {labelParts(button.label)}
          </span>
          {button.detail && (
            <span className="genesis-event-button-detail">
              {button.detail}
            </span>
          )}
        </button>
      ))}
    </div>
  );
  return (
    <div
      ref={boxRef}
      className={`genesis-box genesis-result-box genesis-event-box${
        side ? " side-image" : ""
      }${event.gifts ? " genesis-gift-event" : ""}`}
      style={
        lift > 0
          ? { transform: `translate(-50%, calc(-50% - ${lift}px))` }
          : undefined
      }
    >
      <h2 className="genesis-title">{event.title}</h2>
      {/* An image stands in a column right of the description, as in an
          article; a strip goes under it. */}
      <div className="genesis-event-body">
        {side && figure}
        {/* With an image beside it, the buttons stand under the
            description, in its column, rather than under both. */}
        {side ? (
          <div className="genesis-event-main">
            {desc}
            {buttons}
          </div>
        ) : (
          desc
        )}
        {!side && figure}
      </div>
      {!side && buttons}
    </div>
  );
}

// The setup for the next civilization, then the civilization as it plays
// out, then how long it lasted. `simulationCount` is how many the player
// has already started, so the first is Civilization 1. Up to `skillBudget`
// skills can be given out, each costing `skillPrice` of its currency (more
// as the player's best era rises: see skillPrice), from `currencies`. The
// civilization moves only when the player presses A, a year at a time
// (held down, the key repeats), unless Debug sets `debugYearsPerSecond`:
// then it advances by itself at that speed. Every event (a Reconstruction's, a catastrophe, a new era's Gifts) stops it until
// the player answers; a Reconstruction's Yes needs that Reconstruction in
// `purchasedItems`.
// onStart is given each new one as it starts ({ number, cost, skills, name },
// name null unless the player typed one) and pays
// for it: false if it could not. onYear is given the civilization after
// every change, and onEnd once it has ended (it earns a Wisdom for each
// year it lasted). `active` is whether the Geneses tab is showing: leaving
// it on a result brings the setup for the next civilization back.
// The setup starts from `lastSkills`, the last civilization's skills, cut
// down to what `currencies` and `skillBudget` still allow.
export default function Geneses({
  simulationCount = 0,
  lastSkills = null,
  currencies = {},
  purchasedItems = {},
  skillBudget = 10,
  // The years the longest civilization lasted: its era is the player's
  // level (see bestEra), which sets skillPrice and the Wisdom payout.
  record = 0,
  // The Population each civilization starts with (more with Mastery).
  startPopulation,
  debugYearsPerSecond = null,
  // The share of each era's Reconstructions whose events happen (0 to 1).
  eventChance = EVENT_CHANCE,
  // Debug: each change brings a catastrophe at once to the civilization
  // playing (see forceCatastrophe).
  catastropheRequest = 0,
  // Debug: each change shows every Reconstruction event with its own text,
  // one after another in timeline order (see WRITTEN_EVENT_CARDS); either
  // button moves to the next, and the last closes the preview.
  eventPreviewRequest = 0,
  onStart,
  onYear,
  onEnd,
  active = true,
}) {
  // The name the player typed for the next civilization ("" for its
  // default, see defaultCivilizationName).
  const [customName, setCustomName] = useState("");
  const level = bestEra(record);
  const skillPrice = skillPriceAt(level);
  const prefill = () =>
    affordableSkills(lastSkills, currencies, skillBudget, skillPrice);
  const [skills, setSkills] = useState(prefill);
  // The civilization being played, or shown as ended: its number, the
  // skills it was given and its state (see civilization.js).
  const [run, setRun] = useState(null);
  // Leaving the tab on a result clears it, as Continue does.
  const [wasActive, setWasActive] = useState(active);
  if (active !== wasActive) {
    setWasActive(active);
    if (!active && run?.civ.ended) {
      setRun(null);
      setSkills(prefill());
    } else if (active && !run) {
      // Currency spent elsewhere may no longer cover the setup.
      setSkills((current) =>
        affordableSkills(current, currencies, skillBudget, skillPrice),
      );
    }
  }
  const assigned = assignedSkills(skills);
  const remaining = skillBudget - assigned;

  // Adds `delta` of a skill (takes some away, below 0): as many as the
  // unassigned skills and its currency allow, and no fewer than none.
  const change = (id, delta) =>
    setSkills((current) => {
      const count = current[id];
      const currency = SKILL_BY_ID[id].currency;
      const free = skillBudget - assignedSkills(current);
      const canPay =
        Math.floor((currencies[currency] ?? 0) / skillPrice + 1e-9) - count;
      const step =
        delta > 0 ? Math.min(delta, free, canPay) : Math.max(delta, -count);
      return step > 0 || (delta < 0 && step < 0)
        ? { ...current, [id]: count + step }
        : current;
    });

  const cost = skillsCost(skills, skillPrice);
  const affordable = Object.entries(cost).every(
    ([currency, amount]) => (currencies[currency] ?? 0) >= amount,
  );

  // Every change reaches App (for the history and the save); the end once.
  const onYearRef = useRef(onYear);
  onYearRef.current = onYear;
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;
  const reportedEnd = useRef(null);
  const civ = run?.civ ?? null;
  useEffect(() => {
    if (!run) return;
    onYearRef.current?.(run.civ, run.number);
    if (run.civ.ended && reportedEnd.current !== run.number) {
      reportedEnd.current = run.number;
      onEndRef.current?.(run.civ, run.number);
    }
  }, [run]);

  // Read when each year is played, so a change in Debug applies at once.
  const eventChanceRef = useRef(eventChance);
  eventChanceRef.current = eventChance;
  const debugSpeedRef = useRef(debugYearsPerSecond);
  debugSpeedRef.current = debugYearsPerSecond;
  // The civilization as last drawn, and the time (in seconds) toward its
  // next year.
  const civRef = useRef(null);
  civRef.current = run?.civ ?? null;
  const clockRef = useRef(0);
  // Plays out `seconds` more of the civilization: a year each time its
  // era's share of a second has passed. An event or the end stops it, and
  // drops what time is left.
  const advance = (seconds) => {
    const base = civRef.current;
    if (!base) return;
    let next = base;
    let clock = clockRef.current + seconds;
    for (let years = 0; years < MAX_YEARS_PER_TICK; years++) {
      if (next.ended || next.pendingEvent !== null) {
        clock = 0;
        break;
      }
      const yearSeconds =
        1 / (debugSpeedRef.current ?? yearsPerSecond(next.era));
      if (clock < yearSeconds) break;
      clock -= yearSeconds;
      next = advanceYear(next, { eventChance: eventChanceRef.current });
    }
    clockRef.current = clock;
    if (next === base) return;
    civRef.current = next;
    // Unless the civilization changed meanwhile (an answer, a new one).
    setRun((current) =>
      current?.civ === base ? { ...current, civ: next } : current,
    );
  };

  // Pressing A: one year, unless an event or the end
  // waits.
  const advanceManually = () => {
    const base = civRef.current;
    if (!base) return;
    if (base.ended || base.pendingEvent !== null) return;
    const next = advanceYear(base, { eventChance: eventChanceRef.current });
    clockRef.current = 0;
    civRef.current = next;
    setRun((current) =>
      current?.civ === base ? { ...current, civ: next } : current,
    );
  };

  // Debug's preview of the events: the index shown in PREVIEW_EVENTS, or
  // null.
  const [preview, setPreview] = useState(null);
  // From 0, so a request made as the tab first appears still shows.
  const lastPreviewRequest = useRef(0);
  useEffect(() => {
    if (lastPreviewRequest.current === eventPreviewRequest) return;
    lastPreviewRequest.current = eventPreviewRequest;
    setPreview(PREVIEW_EVENTS.length > 0 ? 0 : null);
  }, [eventPreviewRequest]);

  const lastCatastropheRequest = useRef(catastropheRequest);
  useEffect(() => {
    if (lastCatastropheRequest.current === catastropheRequest) return;
    lastCatastropheRequest.current = catastropheRequest;
    setRun((current) =>
      current ? { ...current, civ: forceCatastrophe(current.civ) } : current,
    );
  }, [catastropheRequest]);

  // Advancing by itself, unless it has ended or waits on an event. The
  // time between ticks is measured, so a slow or throttled tab loses at
  // most MAX_TICK_SECONDS at a time rather than running fast to catch up.
  const waiting = civ !== null && !civ.ended && civ.pendingEvent === null;
  const running = debugYearsPerSecond !== null && waiting;
  useEffect(() => {
    if (!running) return undefined;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      advance(Math.min(MAX_TICK_SECONDS, (now - last) / 1000));
      last = now;
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [running]);

  // A moves the civilization on a year while the tab shows; held down, the
  // key's repeat keeps it going.
  const advanceRef = useRef(advanceManually);
  advanceRef.current = advanceManually;
  const pressable = active && !running && waiting;
  useEffect(() => {
    if (!pressable) return undefined;
    const onKeyDown = (event) => {
      const target = event.target;
      const editing =
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
      if (event.code !== "KeyA" || editing) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      event.preventDefault();
      advanceRef.current();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [pressable]);

  const start = () => {
    if (assigned <= 0 || remaining < 0) return;
    const number = simulationCount + 1;
    const custom = customName.trim();
    const paid = onStart?.({ number, cost, skills, name: custom || null });
    if (paid === false) return;
    clockRef.current = 0;
    setCustomName("");
    setRun({
      number,
      // The player's longest civilization before this one.
      record,
      name: custom || defaultCivilizationName(number),
      skills,
      civ: startCivilization(skills, startPopulation),
    });
  };

  const answer = (choice) =>
    setRun((current) =>
      current
        ? { ...current, civ: resolveEvent(current.civ, choice) }
        : current,
    );

  const next = () => {
    setRun(null);
    setSkills(prefill());
  };

  if (preview !== null) {
    const advancePreview = () =>
      setPreview((index) =>
        index + 1 < PREVIEW_EVENTS.length ? index + 1 : null,
      );
    return (
      <div className="geneses">
        <div className="genesis-stage">
          <div className="genesis-board-area">
            <GenesisBackdrop year={0} population={0} skills={{}} />
            <EventBox
              event={PREVIEW_EVENTS[preview]}
              onAnswer={advancePreview}
            />
          </div>
        </div>
      </div>
    );
  }

  if (run) {
    const event = eventView(civ, purchasedItems, run.name);
    // The level this civilization leaves the player at, and whether it
    // reached a new era for the first time.
    const levelAfter = bestEra(Math.max(run.record, civ.year));
    const newLevel = levelAfter > bestEra(run.record);
    return (
      <div className="geneses">
        <div className="genesis-stage">
          {/* The player moves time on with A. */}
          {!running && (
            <p
              className={`genesis-advance${waiting ? "" : " genesis-advance-idle"}`}
            >
              Press <kbd>A</kbd> to advance
            </p>
          )}
          {/* The board, with the event and the result centered over it. */}
          <div className="genesis-board-area">
            <GenesisBackdrop
              year={civ.year}
              population={civ.population}
              skills={run.skills}
            />
            {event && <EventBox event={event} onAnswer={answer} />}
            {civ.ended && (
              <div className="genesis-box genesis-result-box">
                <h2 className="genesis-title">
                  {civ.won ? run.name : `${run.name} Collapse`}
                </h2>
                <p className="genesis-result">
                  {civ.won
                    ? `Endured ${formatNumber(civ.year)} years. You win!`
                    : `Lasted ${formatNumber(civ.year)} ${civ.year === 1 ? "year" : "years"}, into the ${ERAS[civ.era].name}.`}
                </p>
                {newLevel && (
                  <p className="genesis-result genesis-reached">
                    Reached {ERAS[levelAfter].name}!
                  </p>
                )}
                <p className="genesis-result">
                  Your reward:
                  <br />+{formatNumber(
                    genesisWisdom(civ.year, levelAfter),
                  )}{" "}
                  Wisdom
                </p>
                <button
                  className="topic-auto-buy think-button"
                  type="button"
                  onClick={next}
                >
                  Continue
                </button>
              </div>
            )}
          </div>
          <div className="genesis-status">
            {/* The era is hidden for now. */}
            <div className="genesis-population">
              Year {formatNumber(civ.year)} - Population{" "}
              {people(civ.population)}
            </div>
            <ul className="genesis-resources">
              {SKILLS.map((skill) => {
                // A skill at 0 lowers Luck (see luck).
                const empty = !(civ.skills[skill.id] > 0);
                return (
                  <li
                    key={skill.id}
                    className={empty ? "genesis-resource-empty" : undefined}
                    title={empty ? zeroSkillWarning(skill.name) : undefined}
                  >
                    {skill.name} {formatNumber(civ.skills[skill.id])}
                  </li>
                );
              })}
            </ul>
            <LuckLine civ={civ} />
            <RunProgress year={civ.year} record={run.record} />
          </div>
        </div>
      </div>
    );
  }

  // Laid out as the civilization will be, so the run's bar sits where it
  // will sit once it starts: the box over an empty board, the bar under it.
  return (
    <div className="geneses">
      <div className="genesis-stage">
        <div className="genesis-board-area">
          <div className="genesis-board">
            <div style={{ width: BOARD_PX, height: BOARD_PX }} />
          </div>
          <div className="genesis-box genesis-setup-box">
            <CivilizationName
              suggested={defaultCivilizationName(simulationCount + 1)}
              value={customName}
              onChange={setCustomName}
            />
            <ul className="genesis-roles">
              <li className="genesis-role">
                <span className="genesis-role-name">Population</span>
                <span className="room-card-count genesis-role-count">
                  {formatNumber(startPopulation)}
                </span>
              </li>
              {/* The skills not given to any category below. */}
              <li className="genesis-role genesis-commoners">
                <span className="genesis-role-name">
                  {UNASSIGNED_SKILLS_NAME}
                </span>
                <span
                  className="room-card-count genesis-role-count"
                  aria-label={`${remaining} unassigned ${UNASSIGNED_SKILLS_NAME}`}
                >
                  {remaining} left
                </span>
              </li>
              {SKILLS.map((skill) => {
                const count = skills[skill.id];
                const currency = CURRENCY_BY_ID[skill.currency];
                return (
                  <li key={skill.id} className="genesis-role">
                    <span className="genesis-role-name">{skill.name}</span>
                    <span
                      className="room-card-count genesis-role-count"
                      aria-label={`${count} of ${skillBudget} ${skill.name}`}
                    >
                      {count}/{skillBudget}
                    </span>
                    <HoldButton
                      className="topic-auto-buy room-auto-button"
                      disabled={count <= 0}
                      aria-label={`Remove one ${skill.name}`}
                      onStep={(step) => change(skill.id, -step)}
                    >
                      −
                    </HoldButton>
                    <HoldButton
                      className="topic-auto-buy room-auto-button"
                      disabled={
                        remaining <= 0 ||
                        (currencies[skill.currency] ?? 0) <
                          (count + 1) * skillPrice
                      }
                      aria-label={`Add one ${skill.name}`}
                      title={`${amount(skillPrice)} ${currency.name} each`}
                      onStep={(step) => change(skill.id, step)}
                    >
                      +
                    </HoldButton>
                    <span className="genesis-role-price">
                      −{amount(count * skillPrice)}{" "}
                      <span
                        className="currency-underline"
                        style={{ "--currency-color": currency.color }}
                      >
                        {currency.name}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <button
              className="topic-auto-buy think-button genesis-start"
              type="button"
              disabled={!affordable || assigned <= 0 || remaining < 0}
              onClick={start}
            >
              Start Civilization
            </button>
            <p className="genesis-level">
              {/* No best to show until a civilization reaches the Stone
                  Age. */}
              {level > 0 && (
                <span className="genesis-level-best">
                  Best: {ERAS[level].name}
                </span>
              )}
              <span className="genesis-level-detail">
                Wisdom payout {times(wisdomPayout(level))}
              </span>
              <span className="genesis-level-detail">
                Skills cost {times(skillPrice / SKILL_PRICE)}
              </span>
            </p>
          </div>
        </div>
        <div className="genesis-status">
          {/* Room for the year, the skills and Luck, shown once it starts. */}
          <div className="genesis-status-spacer" aria-hidden="true">
            <div className="genesis-population">&nbsp;</div>
            <ul className="genesis-resources">
              <li>&nbsp;</li>
            </ul>
            <div className="genesis-luck">&nbsp;</div>
          </div>
          <RunProgress record={record} />
        </div>
      </div>
    </div>
  );
}
