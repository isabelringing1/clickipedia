// The journey model: plays one player (./profiles.js) through Clickipedia's
// economy (./rules.js) a second of open game at a time and records what it
// had, earned and bought. Pure: it imports nothing, and the game functions it
// needs (the category roll, the quest reward) are handed in as `deps`, so
// the same file runs in Node (./cli.js) and in the browser (the visual tool).
//
// What the model leaves out, on purpose:
//   - The link graph. Each Auto opens 1 article every 5 seconds. With
//     `autosOnlyNew` (the game's rule) every one is new until its category
//     runs dry: a category loses its own rooms' articles, plus its share of
//     everyone else's (articles are spread evenly over what is unopened).
//     Without it, an Auto article is new with chance
//     1 - opened / totalArticles and a category never runs dry.
//   - Opening articles by hand is a steady rate while the player is active,
//     85% of them new.
//   - Quests are found after a random search time; the model does not read
//     categories.
//   - Geneses civilizations play by the game's own rules (deps.startCivilization,
//     advanceYear, resolveEvent), but pressing Advance is a steady rate while
//     the player is active, and an event waits only while it is away.

const INF = Number.POSITIVE_INFINITY;
const MANUAL_NOVELTY = 0.85;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const geo = ({ start, mult }, n) => Math.round(start * mult ** (n - 1));
const lin = ({ start, step }, n) => start + step * (n - 1);

// Rounded to two significant figures, as the game rounds its prices (small
// prices stay exact).
function twoFigures(value) {
  if (value < 100) return Math.round(value);
  const unit = 10 ** (Math.floor(Math.log10(value)) - 1);
  return Math.round(value / unit) * unit;
}

// Prices and caps that follow from the rules and what is owned.
export function prices(rules) {
  return {
    auto: (bought) => {
      const firsts = rules.auto.firsts ?? [];
      return bought < firsts.length
        ? firsts[bought]
        : geo(rules.auto, bought + 1 - firsts.length);
    },
    // Geometric, then from the lateFrom-th room on ×lateMult each (0: never).
    room: (rooms) => {
      const { lateFrom = 0, lateMult = rules.room.mult } = rules.room;
      if (!(lateFrom > 0) || rooms < lateFrom) return geo(rules.room, rooms);
      const { start, mult } = rules.room;
      return Math.round(start * mult ** (lateFrom - 1) * lateMult ** (rooms - lateFrom));
    },
    capacity: (upgrades) => geo(rules.roomCapacity, upgrades + 1),
    // Reasoning Capacity after `expands` Expands, and the next Expand's
    // price in Knowledge.
    reasoningMax: (expands) =>
      rules.reasoning.expandMode === "multiply"
        ? Math.round((rules.reasoning.startMax * rules.reasoning.expandMult ** expands) / 10) * 10
        : rules.reasoning.startMax + rules.reasoning.expandStep * expands,
    expand: (expands) => geo(rules.reasoning.expand, expands + 1),
    thinker: (bought) => geo(rules.reasoning.thinker, bought + 1),
    // Reasoning a second from Auto Thinkers, before the Epiphanies' boost.
    thinkerRate: (thinkers) => rules.reasoning.thinkerRate * thinkers,
    level: (bought) =>
      rules.level.mode === "geometric" ? geo(rules.level, bought + 1) : lin(rules.level, bought + 1),
    // Currency each article earns per hundred at a column's level.
    levelValue: (level) =>
      rules.levelMode === "multiply" ? Math.max(level, Math.round(rules.levelMult ** (level - 1))) : level,
    card: (index) => {
      const card = rules.wisdomCards[index];
      if (!card) return null;
      const cost = {};
      const curve = rules.wisdomCurrency?.mode === "curve";
      const listed = Object.values(card.cost).reduce((sum, v) => sum + v, 0);
      const total = curve ? rules.wisdomCurrency.start * rules.wisdomCurrency.mult ** index : listed;
      for (const [c, v] of Object.entries(card.cost)) {
        cost[c] = Math.max(1, twoFigures((v / listed) * total * rules.wisdomCurrencyScale));
      }
      return {
        ...card,
        cost,
        reasoning: rules.wisdomReasoning.firsts?.[index] !== undefined
          ? Math.round(rules.wisdomReasoning.firsts[index] * rules.wisdomReasoningScale)
          : Math.max(
          1,
          rules.wisdomReasoning.mode === "geometric"
            ? twoFigures(rules.wisdomReasoning.start * rules.wisdomReasoning.mult ** index * rules.wisdomReasoningScale)
            : Math.round(lin(rules.wisdomReasoning, index + 1) * rules.wisdomReasoningScale),
        ),
        wisdom: rules.cardWisdom ? Math.max(1, Math.round(card.wisdom * rules.wisdomRewardScale)) : 0,
        knowledge: twoFigures(Math.max(0, rules.cardKnowledge.start * rules.cardKnowledge.mult ** index)),
      };
    },
    epiphany: (bought) => (bought < rules.epiphany.count ? rules.epiphany.costs[bought] ?? null : null),
  };
}

function between(random, [lo, hi]) {
  return lo + random() * (hi - lo);
}

// A log-normal draw around `median`.
function around(random, median, spread = 0.5) {
  const u = Math.max(1e-9, random());
  const v = random();
  const normal = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  return median * Math.exp(spread * normal);
}

export function simulate(rules, profile, deps, options = {}) {
  const {
    seed = 1,
    maxHours = 10,
    snapshotEvery = 15,
  } = options;
  const random = mulberry32(seed * 7919 + profile.id.length * 104729);
  const price = prices(rules);
  const currencyIds = rules.currencies.map((c) => c.id);
  const lastCard = rules.wisdomCards.length;

  const s = {
    t: 0,
    clock: 0,
    knowledge: 0,
    reasoning: 0,
    wisdom: 0,
    opened: 0,
    cur: Object.fromEntries(currencyIds.map((c) => [c, 0])),
    earned: Object.fromEntries(["knowledge", "reasoning", ...currencyIds].map((c) => [c, 0])),
    spent: Object.fromEntries(["knowledge", "reasoning", ...currencyIds].map((c) => [c, 0])),
    reasoningWasted: 0,
    // Reasoning from presses of Think (also counted in earned.reasoning).
    reasoningClicked: 0,
    autos: 0,
    autosBought: 0,
    rooms: [{ id: 1, category: "general", currency: null, autos: 0, upgrades: 0 }],
    unlocked: new Set(["general"]),
    expandsBought: 0,
    thinkersBought: 0,
    // When (calendar seconds) the last Expand was bought: the next waits
    // out the cooldown.
    lastExpandAt: null,
    levels: Object.fromEntries(currencyIds.map((c) => [c, 1])),
    levelsBought: 0,
    cards: 0,
    epiphanies: 0,
    roomsRevealed: false,
    reconUnlocked: false,
    // The Auto Thinker is offered from a share of its price, for good; each
    // Expand once the cooldown is over and that share is held (the number of
    // the last one revealed).
    thinkerRevealed: false,
    reasoningSeen: false,
    expandRevealed: 0,
    wisdomSeen: false,
    questKnowledge: 0,
    cardKnowledge: 0,
    // The Geneses tab: civilizations played, the record (years), the one
    // playing, the upgrades bought, its events and currency spent there.
    genesesOpen: false,
    civs: 0,
    record: 0,
    civ: null,
    civEndedAt: -Infinity,
    civYears: [],
    genesisUpgrades: Object.fromEntries(Object.keys(rules.geneses.upgrades).map((k) => [k, 0])),
    genesisWisdom: 0,
    genesisSpent: Object.fromEntries(currencyIds.map((c) => [c, 0])),
    reconEvents: { yes: 0, no: 0 },
    // How catastrophes were paid for, and the furthest era reached.
    catastrophes: { population: 0, skills: 0, miracles: 0 },
    bestEra: 0,
    // Articles left unopened in each category (with autosOnlyNew), and the
    // categories whose rooms have opened all they can.
    unopened: { ...rules.topicSizes },
    dry: [],
  };

  const events = [];
  const snapshots = [];
  const cardLog = [];
  const stats = {
    nothingAffordable: 0,
    longestNothing: 0,
    nothingRun: 0,
    closeCalls: 0,
    longestDry: 0,
    checkIns: 0,
    questsOffered: 0,
    questsDone: 0,
    questsMissed: 0,
  };

  const PURCHASES = new Set(["auto", "room", "capacity", "thinker", "expand", "level", "card", "epiphany", "civ", "genesisUpgrade"]);
  // Active seconds since the player last bought anything, and the stretches
  // of five active minutes or more it went without.
  let activeSinceBuy = 0;
  const dryStretches = [];
  const event = (kind, label, extra = {}) => {
    events.push({ t: s.t, clock: s.clock, kind, label, ...extra });
    if (PURCHASES.has(kind)) {
      if (activeSinceBuy >= 300) dryStretches.push({ end: s.t, active: activeSinceBuy });
      activeSinceBuy = 0;
    }
  };

  // --- rates ---------------------------------------------------------------
  // Epiphanies: how fast Autos open articles, and what each article (and
  // Auto Thinker) yields.
  const speedMult = () => rules.epiphany.speed ** s.epiphanies;
  const yieldMult = () => rules.epiphany.yield ** s.epiphanies;
  const mult = () => speedMult() * yieldMult();
  const reasoningMult = () => rules.epiphany.reasoning ** s.epiphanies;
  const reasoningMax = () => price.reasoningMax(s.expandsBought);
  // Reasoning and its upgrades appear once enough Reconstructions are bought.
  const reasoningOn = () => s.reconUnlocked && s.cards >= (rules.reasoning.unlockCards ?? 0);
  const thinkerRate = () => (reasoningOn() ? price.thinkerRate(s.thinkersBought) * reasoningMult() : 0);
  // Think presses a second while active and pressing.
  const pressRate = () =>
    rules.reasoning.clicksPerSecond * rules.reasoning.clickShare * rules.reasoning.thinkAmount;
  // Reasoning a second the planner expects: Auto Thinkers, plus Think
  // averaged over the time the player is at the screen.
  const reasoningRate = () => (reasoningOn() ? thinkerRate() + pressRate() * activeShare : 0);
  const expandOffered = () => s.expandRevealed > s.expandsBought;
  const capacity = (room) => rules.room.baseLimit + room.upgrades;
  const totalCapacity = () => s.rooms.reduce((sum, r) => sum + capacity(r), 0);
  const novelty = () => Math.max(0, 1 - s.opened / rules.totalArticles);
  const onlyNew = () => rules.autosOnlyNew > 0;
  // Whether a room's Autos have nothing left to open.
  const isDry = (room) =>
    onlyNew() && room.category in s.unopened && s.unopened[room.category] <= 0;
  const roomArticleRate = (room) =>
    isDry(room) ? 0 : (room.autos / rules.secondsPerAutoArticle) * speedMult();

  // The focus room: where an active player reads by hand.
  let focusRoom = s.rooms[0];
  const manualRate = () => profile.clickRate * profile.clickShare;

  function currencyRates(rooms = s.rooms, levels = s.levels, withManual = true) {
    const rates = Object.fromEntries(currencyIds.map((c) => [c, 0]));
    for (const room of rooms) {
      if (room.currency) {
        rates[room.currency] +=
          (roomArticleRate(room) * price.levelValue(levels[room.currency]) * yieldMult()) / rules.articlesPerCurrency;
      }
    }
    if (withManual && focusRoom.currency) {
      // Averaged over the time the player is at the screen.
      rates[focusRoom.currency] +=
        (manualRate() * activeShare * price.levelValue(levels[focusRoom.currency]) * yieldMult()) / rules.articlesPerCurrency;
    }
    return rates;
  }
  const autoKnowledgeRate = () =>
    s.rooms.reduce((sum, r) => sum + roomArticleRate(r), 0) *
    (onlyNew() ? (novelty() > 0 ? 1 : 0) : novelty()) *
    yieldMult();

  // Observed Knowledge income (autos, hand, quests), smoothed.
  let knowledgeIncome = 0;
  const activeShare =
    (profile.activeMinutes[0] + profile.activeMinutes[1]) /
    (profile.activeMinutes[0] + profile.activeMinutes[1] + profile.awayMinutes[0] + profile.awayMinutes[1]);

  // --- schedule ------------------------------------------------------------
  let mode = "active";
  let sessionEnds = between(random, profile.sessionMinutes) * 60;
  let modeEnds = between(random, profile.activeMinutes) * 60;
  let nextCheck = 0;
  let sessions = 1;

  function advanceSchedule() {
    if (s.t >= sessionEnds) {
      const closed = between(random, profile.breakHours) * 3600;
      s.clock += closed;
      sessions += 1;
      event("session", `Session ${sessions}`, { closedHours: closed / 3600 });
      sessionEnds = s.t + between(random, profile.sessionMinutes) * 60;
      mode = "active";
      modeEnds = s.t + between(random, profile.activeMinutes) * 60;
      nextCheck = s.t;
      return;
    }
    if (s.t >= modeEnds) {
      if (mode === "active") {
        mode = "away";
        modeEnds = s.t + between(random, profile.awayMinutes) * 60;
      } else {
        mode = "active";
        modeEnds = s.t + between(random, profile.activeMinutes) * 60;
        nextCheck = s.t;
      }
    }
  }

  // --- quests --------------------------------------------------------------
  // One quest at a time, each timed from the moment it is offered: the intro
  // quests in order, then random ones. The pause between them is short until
  // the first room is bought, and none come before the first Auto.
  let introIndex = 0;
  // Random quests not yet offered: each comes up once, then they run out.
  const questsLeft = [...rules.quests.random];
  const quest = { state: "idle", offerAt: null, reward: 0, expiresAt: 0, work: 0, trying: false, intro: false };

  function scheduleQuest() {
    const delay =
      s.rooms.length > 1
        ? between(random, [rules.quests.minDelay, rules.quests.maxDelay])
        : rules.quests.earlyDelay;
    quest.state = "waiting";
    quest.offerAt = s.t + delay;
  }

  function stepQuests(dt) {
    const intro = rules.quests.intro;
    // None come until the first Auto is bought.
    if (quest.state === "idle" && s.autosBought > 0) scheduleQuest();
    if (quest.state === "waiting" && s.t >= quest.offerAt) {
      let drawn = null;
      if (introIndex >= intro.length) {
        // A quest drawn from those not yet offered and unlocked by articles
        // opened; none left means no more quests, only locked ones means a
        // later look.
        if (questsLeft.length === 0) {
          quest.state = "done";
          return;
        }
        const unlocked = questsLeft.filter(
          (q) => s.opened >= (rules.quests.unlock[q.difficulty] ?? 0),
        );
        if (unlocked.length === 0) {
          scheduleQuest();
          return;
        }
        drawn = unlocked[Math.floor(random() * unlocked.length)];
        questsLeft.splice(questsLeft.indexOf(drawn), 1);
      }
      quest.state = "running";
      quest.intro = introIndex < intro.length;
      quest.expiresAt =
        quest.intro && intro[introIndex].timed === false
          ? Infinity
          : s.t + rules.quests.timeLimit;
      if (quest.intro) {
        quest.reward = Math.round(intro[introIndex].reward * rules.quests.rewardBoost);
        quest.trying = true;
        quest.work = around(random, profile.introQuestSeconds, 0.4);
        introIndex += 1;
      } else {
        // The game pays an eighth of the articles ever opened; the
        // rewardMinutes lever pays that many minutes of Autos' Knowledge.
        // Harder quests multiply the reward.
        const multiplier = rules.quests.rewardMultiplier[drawn?.difficulty ?? 1] ?? 1;
        const base =
          rules.quests.rewardMinutes > 0
            ? Math.max(10, Math.round(autoKnowledgeRate() * 60 * rules.quests.rewardMinutes))
            : deps.randomQuestReward(Math.floor(s.opened));
        quest.reward = Math.round(base * multiplier * rules.quests.rewardBoost);
        quest.trying = random() < profile.questTry;
        quest.work = around(random, profile.questSeconds, 0.6);
      }
      stats.questsOffered += 1;
    }
    if (quest.state === "running") {
      if (quest.trying && mode === "active") quest.work -= dt;
      if (quest.trying && quest.work <= 0) {
        s.knowledge += quest.reward;
        s.earned.knowledge += quest.reward;
        s.questKnowledge += quest.reward;
        stats.questsDone += 1;
        event("quest", quest.intro ? `Intro quest ${introIndex}` : "Quest found", { reward: quest.reward });
        scheduleQuest();
      } else if (s.t >= quest.expiresAt) {
        stats.questsMissed += 1;
        scheduleQuest();
      }
    }
  }

  // --- production ----------------------------------------------------------
  function produce(dt) {
    const fresh = novelty();
    const yielded = yieldMult();
    // New articles opened (each worth `yielded` Knowledge).
    let knowledge = 0;
    // New articles by the category whose rooms opened them.
    const ownNew = {};
    for (const room of s.rooms) {
      if (room.autos === 0) continue;
      let articles = roomArticleRate(room) * dt;
      if (onlyNew()) {
        if (room.category in s.unopened) {
          articles = Math.min(articles, s.unopened[room.category] - (ownNew[room.category] ?? 0));
          ownNew[room.category] = (ownNew[room.category] ?? 0) + articles;
        }
        knowledge += articles;
      } else {
        knowledge += articles * fresh;
      }
      if (room.currency) {
        const earned = (articles * price.levelValue(s.levels[room.currency]) * yielded) / rules.articlesPerCurrency;
        s.cur[room.currency] += earned;
        s.earned[room.currency] += earned;
      }
    }
    if (mode === "active") {
      const articles = manualRate() * dt;
      knowledge += articles * MANUAL_NOVELTY * fresh;
      if (focusRoom.currency) {
        const earned = (articles * price.levelValue(s.levels[focusRoom.currency]) * yielded) / rules.articlesPerCurrency;
        s.cur[focusRoom.currency] += earned;
        s.earned[focusRoom.currency] += earned;
      }
    }
    knowledge = Math.min(knowledge, rules.totalArticles - s.opened);
    if (onlyNew() && knowledge > 0) {
      const unopenedTotal = rules.totalArticles - s.opened;
      for (const category of Object.keys(s.unopened)) {
        const left = s.unopened[category];
        if (left <= 0) continue;
        const own = ownNew[category] ?? 0;
        const next = left - own - ((knowledge - own) * left) / unopenedTotal;
        s.unopened[category] = Math.max(0, next);
        if (next <= 0 && s.rooms.some((r) => r.category === category)) {
          s.dry.push({ t: s.t, category });
          event("milestone", `${category} ran dry`);
        }
      }
    }
    s.opened += knowledge;
    s.knowledge += knowledge * yielded;
    s.earned.knowledge += knowledge * yielded;
    if (reasoningOn()) {
      const max = reasoningMax();
      const gain = thinkerRate() * dt;
      const room = Math.max(0, max - s.reasoning);
      s.reasoning += Math.min(gain, room);
      s.earned.reasoning += Math.min(gain, room);
      s.reasoningWasted += Math.max(0, gain - room);
      // Think: pressed only while it is what the player waits on, so a
      // press is never wasted on a full bar.
      if (mode === "active") {
        const target = thinkTarget();
        if (s.reasoning < target) {
          const pressed = Math.min(pressRate() * dt, target - s.reasoning);
          s.reasoning += pressed;
          s.earned.reasoning += pressed;
          s.reasoningClicked += pressed;
        }
      }
    }
  }

  // --- spending ------------------------------------------------------------
  const pay = (resource, amount) => {
    if (resource === "knowledge") s.knowledge -= amount;
    else if (resource === "reasoning") s.reasoning -= amount;
    else s.cur[resource] -= amount;
    s.spent[resource] += amount;
  };

  function buyAuto(roomPick) {
    const cost = price.auto(s.autosBought);
    pay("knowledge", cost);
    s.autosBought += 1;
    s.autos += 1;
    const room = roomPick ?? s.rooms.find((r) => r.autos < capacity(r));
    if (room) room.autos += 1;
    if (!s.roomsRevealed && s.autos >= rules.room.revealAutos) {
      s.roomsRevealed = true;
      event("milestone", "Rooms tab revealed");
    }
    event("auto", `Auto #${s.autosBought}`, { cost, resource: "knowledge" });
  }

  function chooseCategory(room, needs) {
    const choices = deps.rollCategoryChoices(s.unlocked, { random });
    if (choices.length === 0) {
      room.category = "general";
      room.currency = null;
      return;
    }
    let pick = choices[0];
    // A currency the next card asks for that no room earns yet is plain to
    // see on the card; most players take it when it is offered.
    const card = price.card(s.cards);
    const missing = card
      ? choices.find(
          (choice) =>
            card.cost[rules.categoryCurrency[choice.category]] &&
            !s.rooms.some((r) => r.currency === rules.categoryCurrency[choice.category]),
        )
      : null;
    if (missing && random() < (profile.pickMissing ?? 0)) {
      pick = missing;
    } else if (random() < profile.pickByNeed) {
      let best = -1;
      for (const choice of choices) {
        const currency = rules.categoryCurrency[choice.category];
        const score = needs[currency] ?? 0;
        if (score > best) {
          best = score;
          pick = choice;
        }
      }
    }
    room.category = pick.category;
    room.currency = rules.categoryCurrency[pick.category] ?? null;
    s.unlocked.add(pick.category);
    event("category", `Room ${room.id}: ${pick.category}`, {
      currency: room.currency,
      offered: choices.map((c) => rules.categoryCurrency[c.category]),
    });
  }

  function buyRoom(needs) {
    const cost = price.room(s.rooms.length);
    pay("knowledge", cost);
    const room = { id: s.rooms.length + 1, category: null, currency: null, autos: 0, upgrades: 0 };
    s.rooms.push(room);
    event("room", `Room ${room.id}`, { cost, resource: "knowledge" });
    if (!s.reconUnlocked) {
      s.reconUnlocked = true;
      event("milestone", "Reconstructions unlocked");
    }
    chooseCategory(room, needs);
    return room;
  }

  function buyCapacity(room) {
    const cost = price.capacity(room.upgrades);
    pay("knowledge", cost);
    room.upgrades += 1;
    event("capacity", `Room ${room.id} capacity ${capacity(room)}`, { cost, resource: "knowledge" });
  }

  function buyThinker() {
    const cost = price.thinker(s.thinkersBought);
    pay("knowledge", cost);
    s.thinkersBought += 1;
    event("thinker", `Auto Thinker #${s.thinkersBought} (${price.thinkerRate(s.thinkersBought).toFixed(1)}/s)`, {
      cost,
      resource: "knowledge",
    });
  }

  function buyExpand() {
    const cost = price.expand(s.expandsBought);
    pay("knowledge", cost);
    s.expandsBought += 1;
    s.lastExpandAt = s.clock;
    event("expand", `Expand #${s.expandsBought}: capacity ${reasoningMax().toLocaleString("en")}`, {
      cost,
      resource: "knowledge",
    });
  }

  // How far the player presses Think: up to the next Wisdom card's Reasoning
  // (or the whole capacity while that card does not fit under it, to save
  // for an Expand), or always up to capacity.
  function thinkTarget() {
    const max = reasoningMax();
    if (rules.reasoning.clickUntil === "cap") return max;
    const card = price.card(s.cards);
    if (!card) return 0;
    return card.reasoning > max ? max : card.reasoning;
  }

  function buyLevel(currency) {
    const cost = price.level(s.levels[currency] - 1);
    pay("reasoning", cost);
    s.levels[currency] += 1;
    s.levelsBought += 1;
    event("level", `${currency} level ${s.levels[currency]}`, { cost, resource: "reasoning", currency });
  }

  // Tracks, for the next Wisdom card, when each of its requirements was met.
  let cardWatch = { since: 0, met: {}, blockedByMax: 0 };
  function watchCard(dt) {
    const card = price.card(s.cards);
    if (!card || !s.reconUnlocked) return;
    for (const [c, v] of Object.entries(card.cost)) {
      if (cardWatch.met[c] === undefined && s.cur[c] >= v) cardWatch.met[c] = s.t;
    }
    if (card.reasoning > reasoningMax()) cardWatch.blockedByMax += dt;
    if (cardWatch.met.reasoning === undefined && s.reasoning >= card.reasoning) cardWatch.met.reasoning = s.t;
  }

  function nextKnowledgeGoal() {
    const goals = [
      price.auto(s.autosBought),
      price.room(s.rooms.length),
      ...s.rooms.filter((r) => r.upgrades < rules.roomCapacity.maxUpgrades).map((r) => price.capacity(r.upgrades)),
    ];
    return Math.min(...goals);
  }

  function canAffordCard(card) {
    return (
      card &&
      s.reconUnlocked &&
      s.reasoning >= card.reasoning &&
      Object.entries(card.cost).every(([c, v]) => s.cur[c] >= v)
    );
  }

  function buyCard() {
    const card = price.card(s.cards);
    for (const [c, v] of Object.entries(card.cost)) pay(c, v);
    pay("reasoning", card.reasoning);
    s.cards += 1;
    s.wisdom += card.wisdom;
    if (card.wisdom > 0) s.wisdomSeen = true;
    if (rules.geneses.enabled && !s.genesesOpen && s.cards >= rules.geneses.unlockCards) {
      s.genesesOpen = true;
      event("milestone", "Geneses tab");
    }
    s.knowledge += card.knowledge;
    s.earned.knowledge += card.knowledge;
    s.cardKnowledge += card.knowledge;
    const met = { ...cardWatch.met };
    const lastMet = Object.entries(met).sort((a, b) => b[1] - a[1]);
    const binding = lastMet[0]?.[0] ?? null;
    const runnerUp = lastMet[1]?.[1] ?? cardWatch.since;
    cardLog.push({
      index: s.cards,
      skill: card.skill,
      t: s.t,
      took: s.t - cardWatch.since,
      binding,
      // How long the last requirement held the card back after the others.
      heldBack: binding ? Math.max(0, (met[binding] ?? s.t) - runnerUp) : 0,
      blockedByMax: cardWatch.blockedByMax,
      cost: card.cost,
      reasoning: card.reasoning,
      balances: { ...s.cur, reasoning: s.reasoning + card.reasoning },
      // Knowledge when the card is bought, its income then, and the cheapest
      // Knowledge purchase still to make (the next Knowledge goal).
      knowledge: s.knowledge,
      knowledgeIncome,
      nextKnowledgeGoal: nextKnowledgeGoal(),
    });
    cardWatch = { since: s.t, met: {}, blockedByMax: 0 };
    event("card", `${card.skill}`, { index: s.cards, cost: card.cost, reasoning: card.reasoning, knowledge: card.knowledge, resource: "wisdomCard" });
  }

  function buyEpiphany() {
    const cost = price.epiphany(s.epiphanies);
    s.wisdom -= cost;
    s.epiphanies += 1;
    event("epiphany", `Epiphany ${s.epiphanies}`, { cost, resource: "wisdom", mult: mult() });
  }
  const epiphanyAffordable = () => {
    const cost = price.epiphany(s.epiphanies);
    return s.wisdomSeen && cost !== null && s.wisdom >= cost;
  };

  // --- Geneses -------------------------------------------------------------
  const g = rules.geneses;
  const upgradeTotal = (effect) =>
    Object.entries(s.genesisUpgrades).reduce((sum, [kind, n]) => sum + (g.upgradeEffects?.[kind]?.[effect] ?? 0) * n, 0);
  const skillBudget = () => g.baseSkills + upgradeTotal("skills");
  const startPopulation = () => (g.basePopulation ?? 0) + upgradeTotal("population");
  // Whether the last civilization was handed its whole skill budget (more
  // skills would have been given out).
  let budgetFilled = true;
  const eraSpeed = (era) => g.eraSpeeds[Math.min(era, g.eraSpeeds.length - 1)];
  // The player's level is the furthest era a civilization has reached: it
  // sets a skill's price and the Wisdom paid for each year (see skillPrice
  // and wisdomPayout).
  const byEra = (table, era) => table[Math.min(Math.max(0, era), table.length - 1)];
  const skillPrice = () => g.skillPrice * byEra(g.skillPriceByEra, s.bestEra);

  // The skills to give out: the whole budget, each one paid in the currency
  // held most of after the ones already chosen. What the next Reconstruction
  // asks is kept back, unless that leaves no skill at all.
  function chooseSkills() {
    const next = price.card(s.cards)?.cost ?? {};
    const spare = Object.fromEntries(currencyIds.map((c) => [c, Math.max(0, s.cur[c] - (next[c] ?? 0))]));
    const skills = pickSkills(spare);
    return Object.values(skills).some((n) => n > 0) ? skills : pickSkills({ ...s.cur });
  }
  function pickSkills(left) {
    const each = skillPrice();
    const skills = Object.fromEntries(g.skills.map(({ id }) => [id, 0]));
    for (let n = 0; n < skillBudget(); n += 1) {
      let best = null;
      for (const skill of g.skills) {
        if (left[skill.currency] < each) continue;
        if (!best || left[skill.currency] > left[best.currency]) best = skill;
      }
      if (!best) break;
      skills[best.id] += 1;
      left[best.currency] -= each;
    }
    return skills;
  }

  // Starts a civilization whenever none is playing: Wisdom pays for every
  // year, so there is always a reason to. Needs the player at the screen.
  function maybeStartCiv() {
    if (!s.genesesOpen || s.civ || mode !== "active") return false;
    if (s.t - s.civEndedAt < (g.civOverhead ?? 0)) return false;
    const skills = chooseSkills();
    const given = Object.values(skills).reduce((sum, n) => sum + n, 0);
    if (given === 0) return false;
    budgetFilled = given >= skillBudget();
    const cost = {};
    for (const skill of g.skills) {
      const amount = skills[skill.id] * skillPrice();
      if (amount <= 0) continue;
      pay(skill.currency, amount);
      s.genesisSpent[skill.currency] += amount;
      cost[skill.currency] = (cost[skill.currency] ?? 0) + amount;
    }
    const state = deps.startCivilization(skills);
    if (g.basePopulation !== undefined) state.population = startPopulation();
    s.civ = { state, progress: 0, skills: given };
    s.civs += 1;
    event("civ", `Civilization ${s.civs}`, { cost, resource: "currencies", skills: given });
    return true;
  }

  // A year at a time, by itself, at each era's speed (civ.progress is the
  // time toward the next year, in seconds). A waiting event is answered (see
  // ./genesisPolicy.js) while the player is.
  function stepCiv(dt) {
    const civ = s.civ;
    if (!civ) return;
    let state = civ.state;
    if (state.pendingEvent !== null) {
      if (mode !== "active") return;
      const pending = state.pendingEvent;
      const answer = deps.chooseAnswer(state, s.cards);
      if (pending.kind === "reconstruction") s.reconEvents[answer ? "yes" : "no"] += 1;
      if (pending.kind === "catastrophe") {
        const paid = answer === "population" ? "population" : answer === "miracle" ? "miracles" : "skills";
        s.catastrophes[paid] += 1;
      }
      state = deps.resolveEvent(state, answer);
    } else {
      civ.progress += dt;
      while (!state.ended && state.pendingEvent === null && civ.progress >= 1 / eraSpeed(state.era)) {
        civ.progress -= 1 / eraSpeed(state.era);
        state = deps.advanceYear(state, {
          random,
          eventChance: g.eventChance,
          catastropheRate: g.catastropheRate ?? 1,
        });
      }
    }
    civ.state = state;
    if (!state.ended) return;
    s.civ = null;
    s.civEndedAt = s.t;
    const years = state.year;
    s.civYears.push(years);
    s.record = Math.max(s.record, years);
    s.bestEra = Math.max(s.bestEra, state.era);
    const wisdom = years * g.wisdomPerYear * byEra(g.wisdomPayoutByEra, s.bestEra);
    if (wisdom > 0) {
      s.wisdom += wisdom;
      s.genesisWisdom += wisdom;
      s.wisdomSeen = true;
    }
    event("civEnd", `Civilization ${s.civs}: ${years} years`, { years, record: s.record, gain: wisdom, skills: civ.skills });
  }

  // The Geneses upgrades, bought in Wisdom: the cheapest next one on sale
  // (with upgradePolicy "needed", leaving out skills nobody would use).
  function nextGenesisUpgrade() {
    const sold = g.sold ?? Object.keys(g.upgrades);
    const useful = (kind) =>
      g.upgradePolicy !== "needed" || budgetFilled || (g.upgradeEffects?.[kind]?.population ?? 0) > 0;
    const pick = (kinds) => {
      let best = null;
      for (const kind of kinds) {
        const raw = g.upgrades[kind]?.[s.genesisUpgrades[kind]];
        if (raw === undefined) continue;
        const cost = Math.round(raw * (g.upgradeCostScale?.[kind] ?? 1));
        if (!best || cost < best.cost) best = { kind, cost };
      }
      return best;
    };
    return pick(sold.filter(useful)) ?? pick(sold);
  }
  const genesisUpgradeAffordable = () => {
    const next = s.genesesOpen ? nextGenesisUpgrade() : null;
    return next !== null && s.wisdom >= next.cost;
  };
  function buyGenesisUpgrade() {
    const { kind, cost } = nextGenesisUpgrade();
    s.wisdom -= cost;
    s.genesisUpgrades[kind] += 1;
    const name = kind[0].toUpperCase() + kind.slice(1);
    event("genesisUpgrade", `${name} ${s.genesisUpgrades[kind]}`, { cost, resource: "wisdom", line: kind });
  }

  // --- planning ------------------------------------------------------------
  // The resources the next `k` cards ask in total, and the largest Reasoning
  // any one of them asks (it must fit under the capacity).
  function goalNeeds(k) {
    const total = Object.fromEntries(currencyIds.map((c) => [c, 0]));
    let reasoning = 0;
    let largestReasoning = 0;
    for (let i = 0; i < Math.max(1, k); i += 1) {
      const card = price.card(s.cards + i);
      if (!card) break;
      for (const [c, v] of Object.entries(card.cost)) total[c] += v;
      reasoning += card.reasoning;
      largestReasoning = Math.max(largestReasoning, card.reasoning);
    }
    return { total, reasoning, largestReasoning };
  }

  // Seconds until the goal is affordable from `state` (balances and rates).
  // A requirement nothing yet produces (no room earns the currency, or the
  // card's Reasoning is over the capacity) counts as BLOCKED seconds, so that
  // lifting one of two blocks still reads as progress.
  const BLOCKED = 1e7;
  function timeToGoal(goal, state) {
    let worst = 0;
    let blocks = 0;
    for (const c of currencyIds) {
      const short = goal.total[c] - state.cur[c];
      if (short <= 0) continue;
      if (state.rates[c] > 0) worst = Math.max(worst, short / state.rates[c]);
      else blocks += 1;
    }
    if (goal.largestReasoning > state.reasoningMax) blocks += 1;
    const short = goal.reasoning - state.reasoning;
    if (short > 0) {
      if (state.reasoningRate > 0) worst = Math.max(worst, short / state.reasoningRate);
      else blocks += 1;
    }
    return worst + blocks * BLOCKED;
  }

  // Per-currency seconds short of the goal at the given rates (for placing
  // Autos and picking categories).
  function currencyNeeds(goal, rates) {
    const needs = {};
    for (const c of currencyIds) {
      const short = goal.total[c] - s.cur[c];
      needs[c] = short <= 0 ? 0 : rates[c] > 0 ? short / rates[c] : 1e9 + short;
    }
    return needs;
  }

  // Puts every Auto where the goal needs it most: category rooms of the
  // currencies furthest from the goal first, the Everything room last.
  function placeAutos(goal) {
    const rooms = s.rooms;
    for (const room of rooms) room.autos = 0;
    let left = s.autos;
    const levels = s.levels;
    while (left > 0) {
      const rates = currencyRates(rooms, levels);
      const needs = currencyNeeds(goal, rates);
      let best = null;
      let bestScore = -1;
      for (const room of rooms) {
        if (room.autos >= capacity(room) || !room.currency) continue;
        // Ties go to the higher level (more currency per Auto).
        const score = needs[room.currency] * 1000 + levels[room.currency];
        if (score > bestScore) {
          bestScore = score;
          best = room;
        }
      }
      best ??= rooms.find((r) => r.autos < capacity(r) && r.currency) ??
        rooms.find((r) => r.autos < capacity(r));
      if (!best) break;
      best.autos += 1;
      left -= 1;
    }
    s.autos -= left;
    // Read by hand in the room of the currency needed most.
    const needs = currencyNeeds(goal, currencyRates(rooms, levels, false));
    const categoryRooms = rooms.filter((r) => r.currency);
    if (categoryRooms.length > 0) {
      focusRoom = categoryRooms.reduce((a, b) => (needs[b.currency] > needs[a.currency] ? b : a));
    }
  }

  function planState(overrides = {}) {
    return {
      cur: { ...s.cur },
      reasoning: s.reasoning,
      reasoningMax: reasoningMax(),
      reasoningRate: reasoningRate(),
      rates: currencyRates(),
      ...overrides,
    };
  }

  // Rates if one more Auto went to the room the goal needs most (a room of
  // `currency` when given: a new room's).
  function ratesWithAuto(goal, extraRoom = null) {
    const rooms = s.rooms.map((r) => ({ ...r }));
    if (extraRoom) rooms.push(extraRoom);
    const rates = currencyRates(rooms);
    const needs = currencyNeeds(goal, rates);
    let best = null;
    for (const room of rooms) {
      if (room.autos >= capacity(room) || !room.currency) continue;
      if (!best || needs[room.currency] > needs[best.currency]) best = room;
    }
    if (best) best.autos += 1;
    return { rates: currencyRates(rooms), room: best };
  }

  // The purchases the planner weighs: each with what it costs, in what, and
  // the state it leads to.
  function candidates(goal) {
    const list = [];
    const k = s.knowledge;
    const autoCost = price.auto(s.autosBought);
    const hasSpace = s.autos < totalCapacity();
    if (hasSpace) {
      list.push({
        id: "auto",
        resource: "knowledge",
        cost: autoCost,
        state: () => planState({ rates: ratesWithAuto(goal).rates }),
        buy: () => buyAuto(),
      });
    }
    if (s.roomsRevealed) {
      const needs = currencyNeeds(goal, currencyRates());
      const wanted = currencyIds.reduce((a, b) => (needs[b] > needs[a] ? b : a));
      // A new room's category is rolled; expect the currency needed most.
      const extra = { id: -1, currency: wanted, autos: 0, upgrades: 0 };
      list.push({
        id: "room",
        resource: "knowledge",
        cost: price.room(s.rooms.length) + (hasSpace ? 0 : autoCost),
        state: () => planState({ rates: ratesWithAuto(goal, extra).rates }),
        buy: () => {
          buyRoom(needs);
          if (s.knowledge >= price.auto(s.autosBought)) buyAuto(s.rooms[s.rooms.length - 1]);
        },
      });
      if (!hasSpace) {
        // Capacity for the room of the currency needed most.
        const room = s.rooms
          .filter((r) => r.currency && r.upgrades < rules.roomCapacity.maxUpgrades)
          .sort((a, b) => needs[b.currency] - needs[a.currency])[0];
        if (room) {
          list.push({
            id: "capacity",
            resource: "knowledge",
            cost: price.capacity(room.upgrades) + autoCost,
            state: () => {
              const rooms = s.rooms.map((r) => (r === room ? { ...r, autos: r.autos + 1, upgrades: r.upgrades + 1 } : { ...r }));
              return planState({ rates: currencyRates(rooms) });
            },
            buy: () => {
              buyCapacity(room);
              if (s.knowledge >= price.auto(s.autosBought)) buyAuto(room);
            },
          });
        }
      }
    }
    // The Reasoning upgrades are bought in Knowledge.
    const thinkerCost = price.thinker(s.thinkersBought);
    if (reasoningOn() && s.thinkerRevealed) {
      list.push({
        id: "thinker",
        resource: "knowledge",
        cost: thinkerCost,
        state: () =>
          planState({
            reasoningRate: reasoningRate() + rules.reasoning.thinkerRate * reasoningMult(),
          }),
        buy: buyThinker,
        // An Auto Thinker pays back over many cards, so the player weighs it
        // against a longer stretch of them than its usual lookahead.
        goal: goalNeeds(Math.max(profile.lookahead, profile.thinkerLookahead ?? 0)),
      });
    }
    if (reasoningOn() && expandOffered()) {
      // As many Expands as the goal's largest card needs, bought one at a
      // time: each after the first waits out the cooldown, so saving for
      // them all takes their total over the Knowledge rate, or the cooldowns
      // if longer.
      let n = 0;
      let cost = 0;
      while (price.reasoningMax(s.expandsBought + n) < goal.largestReasoning && n < 60) {
        cost += price.expand(s.expandsBought + n);
        n += 1;
      }
      if (n > 0) {
        const cooldowns = (n - 1) * rules.reasoning.expandCooldown;
        list.push({
          id: "expand",
          resource: "knowledge",
          cost: price.expand(s.expandsBought),
          fullCost: cost,
          minWait: cooldowns,
          // The first can be bought before the rest are saved for.
          stepwise: true,
          state: () =>
            planState({ reasoningMax: price.reasoningMax(s.expandsBought + n) }),
          buy: buyExpand,
        });
      }
    }
    if (reasoningOn()) {
      for (const c of currencyIds) {
        if (!s.rooms.some((r) => r.currency === c)) continue;
        const cost = price.level(s.levels[c] - 1);
        list.push({
          id: `level:${c}`,
          resource: "reasoning",
          cost,
          state: () => {
            const levels = { ...s.levels, [c]: s.levels[c] + 1 };
            return planState({ rates: currencyRates(s.rooms, levels), reasoning: s.reasoning - cost });
          },
          buy: () => buyLevel(c),
        });
      }
    }
    return list.filter((c) => c.resource !== "knowledge" || k >= 0);
  }

  function balanceOf(resource) {
    return resource === "knowledge" ? s.knowledge : resource === "reasoning" ? s.reasoning : s.cur[resource];
  }

  function rateOf(resource) {
    if (resource === "knowledge") return Math.max(knowledgeIncome, 1e-6);
    if (resource === "reasoning") return reasoningRate();
    return currencyRates()[resource];
  }

  // Seconds until a candidate is bought plus seconds from then to the goal.
  function judge(candidate, goal, noise) {
    const fullCost = candidate.fullCost ?? candidate.cost;
    const short = fullCost - balanceOf(candidate.resource);
    const rate = rateOf(candidate.resource);
    const saved = short <= 0 ? 0 : rate > 0 ? short / rate : INF;
    const wait = Math.max(saved, candidate.minWait ?? 0);
    if (wait === INF) return { wait, total: INF };
    const after = candidate.state();
    // Balances move on while it waits.
    const now = planState();
    for (const c of currencyIds) after.cur[c] = after.cur[c] + now.rates[c] * wait;
    // A Reasoning purchase's state() has already taken its price off.
    after.reasoning = Math.min(after.reasoningMax, after.reasoning + now.reasoningRate * wait);
    const total = wait + timeToGoal(goal, after);
    return { wait, total: total * noise };
  }

  function anythingAffordable() {
    const k = s.knowledge;
    if (s.autos < totalCapacity() && k >= price.auto(s.autosBought)) return true;
    if (s.roomsRevealed && k >= price.room(s.rooms.length)) return true;
    if (reasoningOn()) {
      if (s.thinkerRevealed && k >= price.thinker(s.thinkersBought)) return true;
      if (expandOffered() && k >= price.expand(s.expandsBought)) return true;
      for (const c of currencyIds) {
        if (s.rooms.some((r) => r.currency === c) && s.reasoning >= price.level(s.levels[c] - 1)) return true;
      }
      if (canAffordCard(price.card(s.cards))) return true;
    }
    if (epiphanyAffordable() || genesisUpgradeAffordable()) return true;
    return false;
  }

  // The casual way: the first thing it can afford, in the order the screen
  // shows them, a few times a check-in.
  function buyFirst(limit) {
    for (let bought = 0; bought < limit; bought += 1) {
      if (epiphanyAffordable()) {
        buyEpiphany();
        continue;
      }
      if (canAffordCard(price.card(s.cards))) {
        buyCard();
        continue;
      }
      if (genesisUpgradeAffordable()) {
        buyGenesisUpgrade();
        continue;
      }
      if (maybeStartCiv()) continue;
      const k = s.knowledge;
      if (s.autos < totalCapacity() && k >= price.auto(s.autosBought)) {
        buyAuto();
        continue;
      }
      if (s.roomsRevealed && k >= price.room(s.rooms.length)) {
        buyRoom(currencyNeeds(goalNeeds(1), currencyRates()));
        continue;
      }
      if (reasoningOn() && expandOffered() && k >= price.expand(s.expandsBought)) {
        buyExpand();
        continue;
      }
      if (reasoningOn() && s.thinkerRevealed && k >= price.thinker(s.thinkersBought)) {
        buyThinker();
        continue;
      }
      if (reasoningOn()) {
        const c = currencyIds.find(
          (id) => s.rooms.some((r) => r.currency === id) && s.reasoning >= price.level(s.levels[id] - 1),
        );
        if (c) {
          buyLevel(c);
          continue;
        }
      }
      break;
    }
  }

  function plan() {
    // Goals first: the next Epiphany, Geneses upgrade and Wisdom card,
    // whenever affordable; then a civilization if none is playing.
    for (let guard = 0; guard < 20; guard += 1) {
      if (epiphanyAffordable()) {
        buyEpiphany();
        continue;
      }
      if (genesisUpgradeAffordable()) {
        buyGenesisUpgrade();
        continue;
      }
      if (canAffordCard(price.card(s.cards))) {
        buyCard();
        continue;
      }
      break;
    }
    maybeStartCiv();
    const goal = goalNeeds(profile.lookahead);
    if (random() < profile.rebalance) placeAutos(goal);

    for (let guard = 0; guard < 25; guard += 1) {
      // Early on, the goal is out of reach whatever is bought: grow.
      if (!s.reconUnlocked) {
        if (s.roomsRevealed) {
          if (s.knowledge >= price.room(s.rooms.length)) {
            buyRoom(currencyNeeds(goal, currencyRates()));
            placeAutos(goal);
            continue;
          }
          // Autos still pay for themselves quickly; buy them while the room
          // is still far off.
          const autoCost = price.auto(s.autosBought);
          if (
            s.autos < totalCapacity() &&
            s.knowledge >= autoCost &&
            autoCost < price.room(s.rooms.length) * 0.25
          ) {
            buyAuto();
            continue;
          }
          break;
        }
        if (s.autos < totalCapacity() && s.knowledge >= price.auto(s.autosBought)) {
          buyAuto();
          continue;
        }
        break;
      }

      // Each candidate is scored as the share of the time to its goal left
      // after buying it (below 1: it helps); most share the planner's goal,
      // an Auto Thinker looks further ahead.
      const nowState = planState();
      const now = timeToGoal(goal, nowState);
      const scored = candidates(goal)
        .map((c) => {
          const g = c.goal ?? goal;
          const base = g === goal ? now : timeToGoal(g, nowState);
          const judged = judge(c, g, around(random, 1, profile.misjudge));
          return { c, ...judged, total: base > 0 ? judged.total / base : INF };
        })
        .filter((x) => x.total < INF)
        .sort((a, b) => a.total - b.total);
      if (scored.length >= 2 && scored[1].total < scored[0].total * 1.15 && scored[0].c.id !== scored[1].c.id) {
        stats.closeCalls += 1;
      }
      const best = scored[0];
      let acted = false;
      if (best && best.total < 0.995) {
        if ((best.wait === 0 || best.c.stepwise) && balanceOf(best.c.resource) >= best.c.cost) {
          best.c.buy();
          acted = true;
        }
        // Saving for `best`: spend its currency on nothing else, but other
        // currencies may still buy what helps.
        const saving = best.c.resource;
        if (!acted) {
          for (const x of scored.slice(1)) {
            if (x.c.resource === saving || x.total >= 0.995) continue;
            if (x.wait === 0 && balanceOf(x.c.resource) >= x.c.cost) {
              x.c.buy();
              acted = true;
              break;
            }
          }
        }
      }
      // Keep the economy growing: a cheap Auto, relative to income.
      if (!acted && profile.autoPayback > 0) {
        const autoCost = price.auto(s.autosBought);
        const savingKnowledge = best && best.total < 0.995 && best.c.resource === "knowledge" && best.wait > 0;
        const reserve = savingKnowledge ? best.c.cost : 0;
        if (
          s.autos < totalCapacity() &&
          s.knowledge - reserve >= autoCost &&
          autoCost <= knowledgeIncome * profile.autoPayback
        ) {
          buyAuto();
          acted = true;
        } else if (
          s.autos >= totalCapacity() &&
          !savingKnowledge &&
          s.knowledge >= price.room(s.rooms.length) + autoCost &&
          price.room(s.rooms.length) <= knowledgeIncome * profile.autoPayback * 3
        ) {
          const needs = currencyNeeds(goal, currencyRates());
          buyRoom(needs);
          buyAuto(s.rooms[s.rooms.length - 1]);
          acted = true;
        }
      }
      if (!acted) break;
      if (random() < profile.rebalance) placeAutos(goal);
      // A purchase may have made the card affordable.
      if (canAffordCard(price.card(s.cards))) buyCard();
    }
  }

  function checkIn() {
    stats.checkIns += 1;
    if (anythingAffordable()) {
      stats.nothingRun = 0;
    }
    if (random() >= (profile.engage ?? 1)) return;
    if (profile.style === "first") {
      if (random() < profile.pickByNeed) placeAutos(goalNeeds(1));
      buyFirst(3);
    } else {
      plan();
      if (profile.impulse > 0 && random() < profile.impulse) buyFirst(1);
    }
  }

  function snapshot() {
    const rates = currencyRates(s.rooms, s.levels, false);
    snapshots.push({
      t: s.t,
      clock: s.clock,
      mode,
      knowledge: s.knowledge,
      reasoning: s.reasoning,
      reasoningMax: reasoningMax(),
      reasoningClicked: s.reasoningClicked,
      wisdom: s.wisdom,
      opened: s.opened,
      cur: { ...s.cur },
      earned: { ...s.earned },
      rates: {
        knowledge: knowledgeIncome,
        autoKnowledge: autoKnowledgeRate(),
        reasoning: thinkerRate(),
        ...rates,
      },
      autos: s.autos,
      rooms: s.rooms.length,
      levels: { ...s.levels },
      cards: s.cards,
      epiphanies: s.epiphanies,
      mult: mult(),
      speedMult: speedMult(),
      yieldMult: yieldMult(),
      reasoningMult: reasoningMult(),
      civs: s.civs,
      record: s.record,
      expandsBought: s.expandsBought,
      thinkersBought: s.thinkersBought,
      capacityBought: s.rooms.reduce((sum, r) => sum + r.upgrades, 0),
      roomAutos: s.rooms.map((r) => ({ currency: r.currency, autos: r.autos, cap: capacity(r) })),
      questKnowledge: s.questKnowledge,
      cardKnowledge: s.cardKnowledge,
    });
  }

  // --- the loop ------------------------------------------------------------
  const dt = 1;
  const end = maxHours * 3600;
  let finishedAt = null;
  let lastKnowledge = 0;
  snapshot();
  while (s.t < end) {
    advanceSchedule();
    if (reasoningOn()) {
      if (!s.reasoningSeen) {
        s.reasoningSeen = true;
        event("milestone", "Reasoning unlocked");
      }
      const share = rules.reasoning.revealShare ?? 0;
      const thinkerAt = rules.reasoning.thinkerRevealReasoning ?? 0;
      if (thinkerAt > 0 ? s.reasoning >= thinkerAt : s.knowledge >= price.thinker(s.thinkersBought) * share) {
        s.thinkerRevealed = true;
      }
      const cooled =
        s.lastExpandAt === null || s.clock - s.lastExpandAt >= rules.reasoning.expandCooldown;
      const firstExpandAt = rules.reasoning.firstExpandRevealReasoning ?? 0;
      const expandReady =
        s.expandsBought === 0 && firstExpandAt > 0
          ? s.reasoning >= firstExpandAt
          : cooled && s.knowledge >= price.expand(s.expandsBought) * share;
      if (!expandOffered() && expandReady) {
        s.expandRevealed = s.expandsBought + 1;
      }
    }
    if (mode === "active" && s.t >= nextCheck) {
      checkIn();
      nextCheck = s.t + between(random, profile.checkSeconds);
    }
    produce(dt);
    stepQuests(dt);
    stepCiv(dt);
    watchCard(dt);
    if (mode === "active") {
      activeSinceBuy += dt;
      stats.longestDry = Math.max(stats.longestDry, activeSinceBuy);
      if (!anythingAffordable()) {
        stats.nothingAffordable += dt;
        stats.nothingRun += dt;
        stats.longestNothing = Math.max(stats.longestNothing, stats.nothingRun);
      } else {
        stats.nothingRun = 0;
      }
    }
    s.t += dt;
    s.clock += dt;
    // Knowledge income over the last five minutes or so.
    const gained = s.earned.knowledge - lastKnowledge;
    lastKnowledge = s.earned.knowledge;
    knowledgeIncome += (gained / dt - knowledgeIncome) * (dt / 300);
    if (s.t % snapshotEvery === 0) snapshot();
    const finished = rules.geneses.enabled
      ? s.record >= rules.geneses.winYears
      : s.cards >= lastCard && s.epiphanies >= rules.epiphany.count;
    if (finishedAt === null && finished) {
      finishedAt = s.t;
      event(
        "milestone",
        rules.geneses.enabled
          ? `Won: a civilization endured ${s.record.toLocaleString("en")} years`
          : "Finished: every Wisdom card and Epiphany",
      );
      snapshot();
      break;
    }
  }

  return {
    profile: profile.id,
    seed,
    finishedAt,
    playedSeconds: s.t,
    calendarSeconds: s.clock,
    sessions,
    snapshots,
    events,
    cardLog,
    stats,
    dryStretches,
    final: {
      knowledge: s.knowledge,
      reasoning: s.reasoning,
      wisdom: s.wisdom,
      cur: { ...s.cur },
      earned: { ...s.earned },
      spent: { ...s.spent },
      reasoningWasted: s.reasoningWasted,
      reasoningClicked: s.reasoningClicked,
      autos: s.autos,
      rooms: s.rooms.length,
      levels: { ...s.levels },
      cards: s.cards,
      epiphanies: s.epiphanies,
      opened: s.opened,
      dry: s.dry,
      civs: s.civs,
      record: s.record,
      civYears: [...s.civYears],
      genesisUpgrades: { ...s.genesisUpgrades },
      genesisWisdom: s.genesisWisdom,
      genesisSpent: { ...s.genesisSpent },
      reconEvents: { ...s.reconEvents },
      catastrophes: { ...s.catastrophes },
      bestEra: s.bestEra,
      questKnowledge: s.questKnowledge,
      cardKnowledge: s.cardKnowledge,
      expandsBought: s.expandsBought,
      thinkersBought: s.thinkersBought,
      roomRows: s.rooms.map((r) => ({ id: r.id, category: r.category, currency: r.currency, autos: r.autos, upgrades: r.upgrades })),
    },
  };
}
