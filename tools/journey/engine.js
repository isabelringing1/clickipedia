// The journey model: plays one player (./profiles.js) through Clickipedia's
// economy (./rules.js) a second of open game at a time and records what it
// had, earned and bought. Pure: it imports nothing, and the game functions it
// needs (the category roll, the quest reward) are handed in as `deps`, so
// the same file runs in Node (./cli.js) and in the browser (the visual tool).
//
// What the model leaves out, on purpose:
//   - The link graph. Each Auto opens 1 article every 5 seconds; a new
//     article is globally new with chance 1 - opened / totalArticles, and a
//     category never runs dry.
//   - Opening articles by hand is a steady rate while the player is active,
//     85% of them new.
//   - Quests are found after a random search time; the model does not read
//     categories.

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
    auto: (bought) => geo(rules.auto, bought + 1),
    room: (rooms) => geo(rules.room, rooms),
    capacity: (upgrades) => geo(rules.roomCapacity, upgrades + 1),
    effortMax: (bought) => geo(rules.effort.max, bought + 1),
    effortGain: (bought) => geo(rules.effort.gain, bought + 1),
    level: (bought) => geo(rules.level, bought + 1),
    maxEffort: (bought) =>
      rules.effort.maxMode === "multiply"
        ? Math.round(rules.effort.startMax * rules.effort.maxMult ** bought)
        : rules.effort.startMax + rules.effort.maxStep * bought,
    effortRate: (bought) =>
      rules.effort.gainMode === "multiply"
        ? rules.effort.rate * rules.effort.gainMult ** bought
        : rules.effort.rate + rules.effort.gainStep * bought,
    // Currency each article earns per hundred at a column's level.
    levelValue: (level) =>
      rules.levelMode === "multiply" ? rules.levelMult ** (level - 1) : level,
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
      // Two significant figures, as the game rounds them.
      const raw = rules.wisdomEffort.start * rules.wisdomEffort.mult ** index * rules.wisdomEffortScale;
      const unit = 10 ** Math.max(0, Math.floor(Math.log10(raw)) - 1);
      return {
        ...card,
        cost,
        effort: Math.round(raw / unit) * unit,
        wisdom: Math.max(1, Math.round(card.wisdom * rules.wisdomRewardScale)),
      };
    },
    vital: (understood) => rules.vital.costs[understood] ?? null,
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
    effort: 0,
    wisdom: 0,
    opened: 0,
    cur: Object.fromEntries(currencyIds.map((c) => [c, 0])),
    earned: Object.fromEntries(["knowledge", "effort", ...currencyIds].map((c) => [c, 0])),
    spent: Object.fromEntries(["knowledge", "effort", ...currencyIds].map((c) => [c, 0])),
    effortWasted: 0,
    autos: 0,
    autosBought: 0,
    rooms: [{ id: 1, category: "general", currency: null, autos: 0, upgrades: 0 }],
    unlocked: new Set(["general"]),
    effortMaxBought: 0,
    effortGainBought: 0,
    levels: Object.fromEntries(currencyIds.map((c) => [c, 1])),
    levelsBought: 0,
    cards: 0,
    vitals: 0,
    roomsRevealed: false,
    reconUnlocked: false,
    wisdomSeen: false,
    questKnowledge: 0,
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

  const PURCHASES = new Set(["auto", "room", "capacity", "effortGain", "effortMax", "level", "card", "vital"]);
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
  const mult = () => (1 + rules.vital.boost) ** s.vitals;
  const maxEffort = () => price.maxEffort(s.effortMaxBought);
  const effortRate = () => (s.reconUnlocked ? price.effortRate(s.effortGainBought) * mult() : 0);
  const capacity = (room) => rules.room.baseLimit + room.upgrades;
  const totalCapacity = () => s.rooms.reduce((sum, r) => sum + capacity(r), 0);
  const novelty = () => Math.max(0, 1 - s.opened / rules.totalArticles);
  const roomArticleRate = (room) => (room.autos / rules.secondsPerAutoArticle) * mult();

  // The focus room: where an active player reads by hand.
  let focusRoom = s.rooms[0];
  const manualRate = () => profile.clickRate * profile.clickShare;

  function currencyRates(rooms = s.rooms, levels = s.levels, withManual = true) {
    const rates = Object.fromEntries(currencyIds.map((c) => [c, 0]));
    for (const room of rooms) {
      if (room.currency) {
        rates[room.currency] +=
          (roomArticleRate(room) * price.levelValue(levels[room.currency])) / rules.articlesPerCurrency;
      }
    }
    if (withManual && focusRoom.currency) {
      // Averaged over the time the player is at the screen.
      rates[focusRoom.currency] +=
        (manualRate() * activeShare * price.levelValue(levels[focusRoom.currency])) / rules.articlesPerCurrency;
    }
    return rates;
  }
  const autoKnowledgeRate = () =>
    s.rooms.reduce((sum, r) => sum + roomArticleRate(r), 0) * novelty();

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
  let introIndex = 0;
  let introWork = null;
  const quest = { state: "idle", offerAt: null, reward: 0, expiresAt: 0, work: 0, trying: false };

  function scheduleRandomQuest() {
    const delay = s.roomsRevealed
      ? between(random, [rules.quests.minDelay, rules.quests.maxDelay])
      : rules.quests.earlyDelay;
    quest.state = "waiting";
    quest.offerAt = s.t + delay;
  }

  function stepQuests(dt) {
    const intro = rules.quests.intro;
    if (introIndex < intro.length) {
      const q = intro[introIndex];
      if (introWork === null && s.opened >= q.trigger + 1) {
        introWork = around(random, profile.introQuestSeconds, 0.4);
      }
      if (introWork !== null && mode === "active") {
        introWork -= dt;
        if (introWork <= 0) {
          s.knowledge += q.reward;
          s.earned.knowledge += q.reward;
          s.questKnowledge += q.reward;
          event("quest", `Intro quest ${introIndex + 1}`, { reward: q.reward });
          introIndex += 1;
          introWork = null;
          if (introIndex === intro.length) scheduleRandomQuest();
        }
      }
      return;
    }
    if (quest.state === "waiting" && s.t >= quest.offerAt) {
      quest.state = "announced";
      // The game pays an eighth of the articles ever opened; the
      // rewardMinutes lever pays that many minutes of Autos' Knowledge.
      quest.reward =
        rules.quests.rewardMinutes > 0
          ? Math.max(10, Math.round(autoKnowledgeRate() * 60 * rules.quests.rewardMinutes))
          : deps.randomQuestReward(Math.floor(s.opened));
      stats.questsOffered += 1;
    }
    if (quest.state === "announced" && mode === "active") {
      quest.state = "running";
      quest.expiresAt = s.t + rules.quests.timeLimit;
      quest.trying = random() < profile.questTry;
      quest.work = around(random, profile.questSeconds, 0.6);
    }
    if (quest.state === "running") {
      if (quest.trying && mode === "active") quest.work -= dt;
      if (quest.trying && quest.work <= 0) {
        s.knowledge += quest.reward;
        s.earned.knowledge += quest.reward;
        s.questKnowledge += quest.reward;
        stats.questsDone += 1;
        event("quest", "Quest found", { reward: quest.reward });
        scheduleRandomQuest();
      } else if (s.t >= quest.expiresAt) {
        stats.questsMissed += 1;
        scheduleRandomQuest();
      }
    }
  }

  // --- production ----------------------------------------------------------
  function produce(dt) {
    const fresh = novelty();
    let knowledge = 0;
    for (const room of s.rooms) {
      if (room.autos === 0) continue;
      const articles = roomArticleRate(room) * dt;
      knowledge += articles * fresh;
      if (room.currency) {
        const earned = (articles * price.levelValue(s.levels[room.currency])) / rules.articlesPerCurrency;
        s.cur[room.currency] += earned;
        s.earned[room.currency] += earned;
      }
    }
    if (mode === "active") {
      const articles = manualRate() * dt;
      knowledge += articles * MANUAL_NOVELTY * fresh;
      if (focusRoom.currency) {
        const earned = (articles * price.levelValue(s.levels[focusRoom.currency])) / rules.articlesPerCurrency;
        s.cur[focusRoom.currency] += earned;
        s.earned[focusRoom.currency] += earned;
      }
    }
    knowledge = Math.min(knowledge, rules.totalArticles - s.opened);
    s.opened += knowledge;
    s.knowledge += knowledge;
    s.earned.knowledge += knowledge;
    if (s.reconUnlocked) {
      const max = maxEffort();
      const gain = effortRate() * dt;
      const room = Math.max(0, max - s.effort);
      s.effort += Math.min(gain, room);
      s.earned.effort += Math.min(gain, room);
      s.effortWasted += Math.max(0, gain - room);
    }
  }

  // --- spending ------------------------------------------------------------
  const pay = (resource, amount) => {
    if (resource === "knowledge") s.knowledge -= amount;
    else if (resource === "effort") s.effort -= amount;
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
      event("milestone", "Reconstructions + Effort unlocked");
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

  function buyEffortGain() {
    const cost = price.effortGain(s.effortGainBought);
    pay("knowledge", cost);
    s.effortGainBought += 1;
    event("effortGain", `Effort gain ${price.effortRate(s.effortGainBought)}/s`, { cost, resource: "knowledge" });
  }

  function buyEffortMax() {
    const cost = price.effortMax(s.effortMaxBought);
    pay("knowledge", cost);
    s.effortMaxBought += 1;
    event("effortMax", `Max Effort ${maxEffort().toLocaleString("en")}`, { cost, resource: "knowledge" });
  }

  function buyLevel(currency) {
    const cost = price.level(s.levels[currency] - 1);
    pay("effort", cost);
    s.levels[currency] += 1;
    s.levelsBought += 1;
    event("level", `${currency} level ${s.levels[currency]}`, { cost, resource: "effort", currency });
  }

  // Tracks, for the next Wisdom card, when each of its requirements was met.
  let cardWatch = { since: 0, met: {}, blockedByMax: 0 };
  function watchCard(dt) {
    const card = price.card(s.cards);
    if (!card || !s.reconUnlocked) return;
    for (const [c, v] of Object.entries(card.cost)) {
      if (cardWatch.met[c] === undefined && s.cur[c] >= v) cardWatch.met[c] = s.t;
    }
    if (card.effort > maxEffort()) cardWatch.blockedByMax += dt;
    if (cardWatch.met.effort === undefined && s.effort >= card.effort) cardWatch.met.effort = s.t;
  }

  function canAffordCard(card) {
    return (
      card &&
      s.reconUnlocked &&
      s.effort >= card.effort &&
      Object.entries(card.cost).every(([c, v]) => s.cur[c] >= v)
    );
  }

  function buyCard() {
    const card = price.card(s.cards);
    for (const [c, v] of Object.entries(card.cost)) pay(c, v);
    pay("effort", card.effort);
    s.cards += 1;
    s.wisdom += card.wisdom;
    s.wisdomSeen = true;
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
      effort: card.effort,
      balances: { ...s.cur, effort: s.effort + card.effort },
    });
    cardWatch = { since: s.t, met: {}, blockedByMax: 0 };
    event("card", `${card.skill}`, { index: s.cards, cost: card.cost, effort: card.effort, resource: "wisdomCard" });
  }

  function buyVital() {
    const cost = price.vital(s.vitals);
    s.wisdom -= cost;
    s.vitals += 1;
    event("vital", `Vital Article ${s.vitals}`, { cost, resource: "wisdom", mult: mult() });
  }

  // --- planning ------------------------------------------------------------
  // The resources the next `k` cards ask in total, and the largest Effort
  // any one of them asks (it must fit under the maximum).
  function goalNeeds(k) {
    const total = Object.fromEntries(currencyIds.map((c) => [c, 0]));
    let effort = 0;
    let largestEffort = 0;
    for (let i = 0; i < Math.max(1, k); i += 1) {
      const card = price.card(s.cards + i);
      if (!card) break;
      for (const [c, v] of Object.entries(card.cost)) total[c] += v;
      effort += card.effort;
      largestEffort = Math.max(largestEffort, card.effort);
    }
    return { total, effort, largestEffort };
  }

  // Seconds until the goal is affordable from `state` (balances and rates).
  // A requirement nothing yet produces (no room earns the currency, or the
  // card's Effort is over the maximum) counts as BLOCKED seconds, so that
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
    if (goal.largestEffort > state.maxEffort) blocks += 1;
    const short = goal.effort - state.effort;
    if (short > 0) {
      if (state.effortRate > 0) worst = Math.max(worst, short / state.effortRate);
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
      effort: s.effort,
      maxEffort: maxEffort(),
      effortRate: effortRate(),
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
    if (s.reconUnlocked) {
      list.push({
        id: "effortGain",
        resource: "knowledge",
        cost: price.effortGain(s.effortGainBought),
        state: () =>
          planState({ effortRate: price.effortRate(s.effortGainBought + 1) * mult() }),
        buy: buyEffortGain,
      });
      // As many Max Effort upgrades as the goal's largest card needs.
      let n = 0;
      let cost = 0;
      while (price.maxEffort(s.effortMaxBought + n) < goal.largestEffort && n < 60) {
        cost += price.effortMax(s.effortMaxBought + n);
        n += 1;
      }
      if (n > 0) {
        list.push({
          id: "effortMax",
          resource: "knowledge",
          cost: n === 1 ? cost : price.effortMax(s.effortMaxBought),
          fullCost: cost,
          state: () => planState({ maxEffort: price.maxEffort(s.effortMaxBought + n) }),
          buy: buyEffortMax,
        });
      }
      for (const c of currencyIds) {
        if (!s.rooms.some((r) => r.currency === c)) continue;
        const cost = price.level(s.levels[c] - 1);
        list.push({
          id: `level:${c}`,
          resource: "effort",
          cost,
          state: () => {
            const levels = { ...s.levels, [c]: s.levels[c] + 1 };
            return planState({ rates: currencyRates(s.rooms, levels), effort: s.effort - cost });
          },
          buy: () => buyLevel(c),
        });
      }
    }
    return list.filter((c) => c.resource !== "knowledge" || k >= 0);
  }

  function balanceOf(resource) {
    return resource === "knowledge" ? s.knowledge : resource === "effort" ? s.effort : s.cur[resource];
  }

  function rateOf(resource) {
    if (resource === "knowledge") return Math.max(knowledgeIncome, 1e-6);
    if (resource === "effort") return effortRate();
    return currencyRates()[resource];
  }

  // Seconds until a candidate is bought plus seconds from then to the goal.
  function judge(candidate, goal, noise) {
    const fullCost = candidate.fullCost ?? candidate.cost;
    const short = fullCost - balanceOf(candidate.resource);
    const rate = rateOf(candidate.resource);
    const wait = short <= 0 ? 0 : rate > 0 ? short / rate : INF;
    if (wait === INF) return { wait, total: INF };
    const after = candidate.state();
    // Balances move on while it waits.
    const now = planState();
    for (const c of currencyIds) after.cur[c] = after.cur[c] + now.rates[c] * wait;
    after.effort = Math.min(after.maxEffort, after.effort + now.effortRate * wait);
    if (candidate.resource === "effort") after.effort -= Math.max(0, short);
    const total = wait + timeToGoal(goal, after);
    return { wait, total: total * noise };
  }

  function anythingAffordable() {
    const k = s.knowledge;
    if (s.autos < totalCapacity() && k >= price.auto(s.autosBought)) return true;
    if (s.roomsRevealed && k >= price.room(s.rooms.length)) return true;
    if (s.reconUnlocked) {
      if (k >= price.effortGain(s.effortGainBought) || k >= price.effortMax(s.effortMaxBought)) return true;
      for (const c of currencyIds) {
        if (s.rooms.some((r) => r.currency === c) && s.effort >= price.level(s.levels[c] - 1)) return true;
      }
      if (canAffordCard(price.card(s.cards))) return true;
    }
    const vital = price.vital(s.vitals);
    if (s.wisdomSeen && vital !== null && s.wisdom >= vital) return true;
    return false;
  }

  // The casual way: the first thing it can afford, in the order the screen
  // shows them, a few times a check-in.
  function buyFirst(limit) {
    for (let bought = 0; bought < limit; bought += 1) {
      const vital = price.vital(s.vitals);
      if (s.wisdomSeen && vital !== null && s.wisdom >= vital) {
        buyVital();
        continue;
      }
      if (canAffordCard(price.card(s.cards))) {
        buyCard();
        continue;
      }
      const k = s.knowledge;
      if (s.autos < totalCapacity() && k >= price.auto(s.autosBought)) {
        buyAuto();
        continue;
      }
      if (s.roomsRevealed && k >= price.room(s.rooms.length)) {
        buyRoom(currencyNeeds(goalNeeds(1), currencyRates()));
        continue;
      }
      if (s.reconUnlocked && k >= price.effortMax(s.effortMaxBought)) {
        buyEffortMax();
        continue;
      }
      if (s.reconUnlocked && k >= price.effortGain(s.effortGainBought)) {
        buyEffortGain();
        continue;
      }
      if (s.reconUnlocked) {
        const c = currencyIds.find(
          (id) => s.rooms.some((r) => r.currency === id) && s.effort >= price.level(s.levels[id] - 1),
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
    // Goals first: the next Vital Article and Wisdom card, whenever affordable.
    for (let guard = 0; guard < 20; guard += 1) {
      const vital = price.vital(s.vitals);
      if (s.wisdomSeen && vital !== null && s.wisdom >= vital) {
        buyVital();
        continue;
      }
      if (canAffordCard(price.card(s.cards))) {
        buyCard();
        continue;
      }
      break;
    }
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

      const now = timeToGoal(goal, planState());
      const scored = candidates(goal)
        .map((c) => ({ c, ...judge(c, goal, around(random, 1, profile.misjudge)) }))
        .filter((x) => x.total < INF)
        .sort((a, b) => a.total - b.total);
      if (scored.length >= 2 && scored[1].total < scored[0].total * 1.15 && scored[0].c.id !== scored[1].c.id) {
        stats.closeCalls += 1;
      }
      const best = scored[0];
      let acted = false;
      if (best && best.total < now * 0.995) {
        if (best.wait === 0 && balanceOf(best.c.resource) >= best.c.cost) {
          best.c.buy();
          acted = true;
        }
        // Saving for `best`: spend its currency on nothing else, but other
        // currencies may still buy what helps.
        const saving = best.c.resource;
        if (!acted) {
          for (const x of scored.slice(1)) {
            if (x.c.resource === saving || x.total >= now * 0.995) continue;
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
        const savingKnowledge = best && best.total < now * 0.995 && best.c.resource === "knowledge" && best.wait > 0;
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
    if (s.wisdom > 0) s.wisdomSeen = true;
  }

  function snapshot() {
    const rates = currencyRates(s.rooms, s.levels, false);
    snapshots.push({
      t: s.t,
      clock: s.clock,
      mode,
      knowledge: s.knowledge,
      effort: s.effort,
      effortMax: maxEffort(),
      wisdom: s.wisdom,
      opened: s.opened,
      cur: { ...s.cur },
      earned: { ...s.earned },
      rates: {
        knowledge: knowledgeIncome,
        autoKnowledge: autoKnowledgeRate(),
        effort: effortRate(),
        ...rates,
      },
      autos: s.autos,
      rooms: s.rooms.length,
      levels: { ...s.levels },
      cards: s.cards,
      vitals: s.vitals,
      mult: mult(),
      effortMaxBought: s.effortMaxBought,
      effortGainBought: s.effortGainBought,
      capacityBought: s.rooms.reduce((sum, r) => sum + r.upgrades, 0),
      roomAutos: s.rooms.map((r) => ({ currency: r.currency, autos: r.autos, cap: capacity(r) })),
      questKnowledge: s.questKnowledge,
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
    if (mode === "active" && s.t >= nextCheck) {
      checkIn();
      nextCheck = s.t + between(random, profile.checkSeconds);
    }
    produce(dt);
    stepQuests(dt);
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
    if (finishedAt === null && s.cards >= lastCard && s.vitals >= rules.vital.count) {
      finishedAt = s.t;
      event("milestone", "Finished: every Wisdom card and Vital Article");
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
      effort: s.effort,
      wisdom: s.wisdom,
      cur: { ...s.cur },
      earned: { ...s.earned },
      spent: { ...s.spent },
      effortWasted: s.effortWasted,
      autos: s.autos,
      rooms: s.rooms.length,
      levels: { ...s.levels },
      cards: s.cards,
      vitals: s.vitals,
      opened: s.opened,
      questKnowledge: s.questKnowledge,
      effortMaxBought: s.effortMaxBought,
      effortGainBought: s.effortGainBought,
      roomRows: s.rooms.map((r) => ({ id: r.id, category: r.category, currency: r.currency, autos: r.autos, upgrades: r.upgrades })),
    },
  };
}
