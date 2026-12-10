// Reads the journey model's runs against the design guidelines and turns what
// held the players back into suggestions. Pure: shared by ./cli.js and the
// visual tool.

export const GUIDELINES = {
  // Hours of open play for the regular player to finish (every Wisdom card
  // and Vital Article).
  targetHours: 5,
  targetSlack: 0.2,
  // Active minutes without buying anything before a player is stuck.
  dryWarnMinutes: 10,
  dryFailMinutes: 20,
  // Max Effort upgrades: few, and far apart.
  maxBoostsAtMost: 8,
  maxBoostGapMinutes: 15,
};

const quantile = (values, q) => {
  const sorted = values.filter((v) => v !== null && v !== undefined && Number.isFinite(v)).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const at = (sorted.length - 1) * q;
  const lo = Math.floor(at);
  const hi = Math.ceil(at);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (at - lo);
};
const median = (values) => quantile(values, 0.5);
export const hours = (seconds) => (seconds === null || seconds === undefined ? null : seconds / 3600);
const fmtH = (seconds) => {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return "never";
  const m = Math.round(seconds / 60);
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;
};
export { fmtH };

const firstAt = (run, predicate) => run.events.find(predicate)?.t ?? null;

// The run whose finishing time (or cards bought) is the median of its
// profile's runs: the one the timeline shows.
export function representative(runs) {
  const key = (r) => (r.finishedAt ?? 1e9) - r.final.cards * 1000;
  const sorted = [...runs].sort((a, b) => key(a) - key(b));
  return sorted[Math.floor((sorted.length - 1) / 2)];
}

function snapshotAt(run, t) {
  let found = run.snapshots[0];
  for (const snap of run.snapshots) {
    if (snap.t > t) break;
    found = snap;
  }
  return found;
}

// Milestones for one run, in played seconds.
export function milestones(run, rules) {
  const m = {
    "First Auto": firstAt(run, (e) => e.kind === "auto"),
    "Rooms tab": firstAt(run, (e) => e.kind === "milestone" && e.label.startsWith("Rooms")),
    "Effort + Reconstructions": firstAt(run, (e) => e.kind === "milestone" && e.label.startsWith("Reconstructions")),
    "First Wisdom card": firstAt(run, (e) => e.kind === "card"),
    "First Vital Article": firstAt(run, (e) => e.kind === "vital"),
  };
  for (const n of [10, 20, 30, 40, rules.wisdomCards.length]) {
    m[`Wisdom card ${n}`] = firstAt(run, (e) => e.kind === "card" && e.index === n);
  }
  for (let n = 2; n <= rules.vital.count; n += 1) {
    m[`Vital Article ${n}`] = firstAt(run, (e) => e.kind === "vital" && e.label.endsWith(` ${n}`));
  }
  m.Finished = run.finishedAt;
  return m;
}

function activeSeconds(run, upTo = Infinity) {
  let active = 0;
  let prev = null;
  for (const snap of run.snapshots) {
    if (snap.t > upTo) break;
    if (prev && prev.mode === "active") active += snap.t - prev.t;
    prev = snap;
  }
  return active;
}

// How strongly a resource's rate grows: the factor it multiplies by each
// hour, over the hours the player is playing (first hour skipped).
function growthPerHour(run, read, untilT) {
  const points = [];
  for (let h = 1; h * 3600 <= untilT; h += 1) {
    const value = read(snapshotAt(run, h * 3600));
    if (value > 0) points.push([h, Math.log(value)]);
  }
  if (points.length < 2) return null;
  const n = points.length;
  const mx = points.reduce((s, p) => s + p[0], 0) / n;
  const my = points.reduce((s, p) => s + p[1], 0) / n;
  const slope =
    points.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) /
    Math.max(1e-9, points.reduce((s, p) => s + (p[0] - mx) ** 2, 0));
  // Hour-over-hour factors, to find plateaus.
  const steps = [];
  for (let i = 1; i < points.length; i += 1) steps.push(Math.exp(points[i][1] - points[i - 1][1]));
  return { perHour: Math.exp(slope), steps };
}

// One profile's runs, summed up.
export function summarize(runs, rules) {
  const rep = representative(runs);
  const end = (r) => r.finishedAt ?? r.playedSeconds;
  const milestoneRows = {};
  for (const run of runs) {
    for (const [name, t] of Object.entries(milestones(run, rules))) {
      (milestoneRows[name] ??= []).push(t);
    }
  }
  const milestoneSummary = Object.fromEntries(
    Object.entries(milestoneRows).map(([name, ts]) => {
      const reached = ts.filter((t) => t !== null);
      return [
        name,
        {
          median: reached.length * 2 > ts.length ? median(reached) : null,
          p10: quantile(reached, 0.1),
          p90: reached.length === ts.length ? quantile(reached, 0.9) : null,
          reached: reached.length / ts.length,
        },
      ];
    }),
  );
  const at5 = runs.map((r) => snapshotAt(r, GUIDELINES.targetHours * 3600));
  const effortMaxTimes = rep.events.filter((e) => e.kind === "effortMax").map((e) => e.t);
  const maxGaps = effortMaxTimes.slice(1).map((t, i) => t - effortMaxTimes[i]);
  const purchases = rep.events.filter((e) =>
    ["auto", "room", "capacity", "effortGain", "effortMax", "level", "card", "vital"].includes(e.kind),
  );
  // Distinct kinds of purchase per half hour of play.
  const windows = [];
  for (let t = 0; t < end(rep); t += 1800) {
    const kinds = new Set(purchases.filter((e) => e.t >= t && e.t < t + 1800).map((e) => e.kind.replace(/:.*/, "")));
    windows.push(kinds.size);
  }
  const activeH = activeSeconds(rep) / 3600;
  const growthEnd = end(rep);
  const growth = {
    knowledge: growthPerHour(rep, (s) => s.rates.autoKnowledge, growthEnd),
    effort: growthPerHour(rep, (s) => s.rates.effort, growthEnd),
    currencies: growthPerHour(
      rep,
      (s) => rules.currencies.reduce((sum, c) => sum + (s.rates[c.id] ?? 0), 0),
      growthEnd,
    ),
  };
  const earnedK = rep.final.earned.knowledge;
  return {
    rep,
    runs: runs.length,
    finished: runs.filter((r) => r.finishedAt !== null).length / runs.length,
    finishMedian: median(runs.map((r) => r.finishedAt ?? Infinity)),
    cardsAt5: median(at5.map((s) => s.cards)),
    vitalsAt5: median(at5.map((s) => s.vitals)),
    cardsAtEnd: median(runs.map((r) => r.final.cards)),
    vitalsAtEnd: median(runs.map((r) => r.final.vitals)),
    calendarDays: median(runs.map((r) => r.calendarSeconds / 86400)),
    sessions: median(runs.map((r) => r.sessions)),
    milestones: milestoneSummary,
    longestDry: median(runs.map((r) => r.stats.longestDry)),
    longestDryWorst: Math.max(...runs.map((r) => r.stats.longestDry)),
    effortMaxCount: median(runs.map((r) => r.final.effortMaxBought)),
    effortMaxGapMedian: median(maxGaps),
    effortMaxGapMin: maxGaps.length ? Math.min(...maxGaps) : null,
    effortMaxTimes,
    closeCallsPerActiveHour: activeH > 0 ? rep.stats.closeCalls / activeH : 0,
    kindsPerHalfHour: windows.length ? windows.reduce((a, b) => a + b, 0) / windows.length : 0,
    questShare: earnedK > 0 ? rep.final.questKnowledge / earnedK : 0,
    questsDone: rep.stats.questsDone,
    questsMissed: rep.stats.questsMissed,
    effortWasteShare:
      rep.final.earned.effort + rep.final.effortWasted > 0
        ? rep.final.effortWasted / (rep.final.earned.effort + rep.final.effortWasted)
        : 0,
    growth,
    cardLog: rep.cardLog,
    dryStretches: rep.dryStretches,
    unspentKnowledge: rep.final.knowledge,
    openedShare: rep.final.opened / rules.totalArticles,
  };
}

const status = (ok, warn) => (ok ? "pass" : warn ? "warn" : "fail");

// The guideline checks, each with a verdict and the numbers behind it.
export function checks(summaries, rules) {
  const out = [];
  const reg = summaries.regular;
  const hard = summaries.hardcore;
  const cas = summaries.casual;
  const target = GUIDELINES.targetHours * 3600;

  {
    const t = reg?.finishMedian;
    const within = t !== null && Number.isFinite(t) && Math.abs(t - target) <= target * GUIDELINES.targetSlack;
    const close = t !== null && Number.isFinite(t) && Math.abs(t - target) <= target * 0.4;
    const parts = Object.entries(summaries).map(([id, s]) =>
      Number.isFinite(s.finishMedian)
        ? `${id} finishes in ${fmtH(s.finishMedian)}`
        : `${id} never finishes (${s.cardsAtEnd}/${rules.wisdomCards.length} cards, ${s.vitalsAtEnd}/${rules.vital.count} Vital Articles at the end)`,
    );
    out.push({
      id: "length",
      guideline: "About 5 hours of play, on and off",
      status: status(within, close),
      detail: parts.join("; ") + ".",
    });
  }

  {
    const flat = [];
    for (const [id, s] of Object.entries(summaries)) {
      for (const [res, g] of Object.entries(s.growth)) {
        if (!g) continue;
        const plateau = g.steps.findIndex((f, i) => i >= 1 && f < 1.1);
        if (g.perHour < 1.3 || plateau !== -1) {
          flat.push(`${id} ${res} grows ×${g.perHour.toFixed(2)}/h${plateau !== -1 ? `, flat from hour ${plateau + 2}` : ""}`);
        }
      }
    }
    const reg = summaries.regular?.growth;
    const regText = reg
      ? `Regular's rates grow per hour: Knowledge from Autos ×${reg.knowledge?.perHour.toFixed(2) ?? "–"}, Effort ×${reg.effort?.perHour.toFixed(2) ?? "–"}, currencies ×${reg.currencies?.perHour.toFixed(2) ?? "–"}.`
      : "";
    out.push({
      id: "exponential",
      guideline: "Numbers escalate exponentially across the board",
      status: status(flat.length === 0, flat.length <= 3),
      detail: `${regText} ${flat.length ? "Plateaus: " + flat.join("; ") + "." : "No plateaus."} Articles opened reach ${(summaries.regular?.openedShare * 100).toFixed(1)}% of the snapshot.`,
    });
  }

  {
    const parts = Object.entries(summaries).map(
      ([id, s]) => `${id}: ${s.kindsPerHalfHour.toFixed(1)} kinds of purchase per half hour${id !== "casual" ? `, ${s.closeCallsPerActiveHour.toFixed(0)} close calls per active hour` : ""}`,
    );
    const ok = reg && reg.kindsPerHalfHour >= 3 && (hard?.closeCallsPerActiveHour ?? 0) >= 5;
    out.push({
      id: "decisions",
      guideline: "Interesting decisions: varied goals, trade-offs",
      status: status(ok, reg && reg.kindsPerHalfHour >= 2),
      detail: parts.join("; ") + ". A close call is a check-in where the planner's two best purchases were within 15% of each other.",
    });
  }

  {
    const worst = Math.max(...Object.values(summaries).map((s) => s.longestDry));
    const parts = Object.entries(summaries).map(
      ([id, s]) => `${id} ${fmtH(s.longestDry)} (worst run ${fmtH(s.longestDryWorst)})`,
    );
    out.push({
      id: "stuck",
      guideline: "Never stuck for too long; a wall leaves something to grind",
      status: status(worst <= GUIDELINES.dryWarnMinutes * 60, worst <= GUIDELINES.dryFailMinutes * 60),
      detail: `Longest stretch of active play without buying anything: ${parts.join(", ")}.`,
    });
  }

  {
    const parts = Object.entries(summaries).map(
      ([id, s]) =>
        `${id} ${s.effortMaxCount} upgrades${s.effortMaxGapMin !== null ? `, closest two ${fmtH(s.effortMaxGapMin)} apart` : ""}`,
    );
    const counts = Object.values(summaries).map((s) => s.effortMaxCount);
    const gaps = Object.values(summaries).map((s) => s.effortMaxGapMedian ?? Infinity);
    const ok = Math.max(...counts) <= GUIDELINES.maxBoostsAtMost && Math.min(...gaps) >= GUIDELINES.maxBoostGapMinutes * 60;
    out.push({
      id: "maxEffort",
      guideline: "Max Effort boosts are rare and exciting",
      status: status(ok, Math.max(...counts) <= GUIDELINES.maxBoostsAtMost * 1.5),
      detail: `${parts.join("; ")}.`,
    });
  }

  if (cas && hard) {
    const c = cas.milestones["First Wisdom card"];
    out.push({
      id: "onboarding",
      guideline: "Early game lands for every player",
      status: status((c.p90 ?? Infinity) <= 3600, (c.p90 ?? Infinity) <= 2 * 3600),
      detail: `First Wisdom card: Hardcore ${fmtH(hard.milestones["First Wisdom card"].median)}, Regular ${fmtH(reg?.milestones["First Wisdom card"].median)}, Casual ${fmtH(c.median)} (slowest tenth of Casual runs ${fmtH(c.p90)}).`,
    });
  }
  return out;
}

const CURRENCY_NAMES = { knowledge: "Knowledge", effort: "Effort" };
const nameOf = (rules, id) => CURRENCY_NAMES[id] ?? rules.currencies.find((c) => c.id === id)?.name ?? id;

// Suggestions, each with the evidence that led to it and, where one lever
// would test it, the overrides to try in the visual tool.
export function recommendations(summaries, rules) {
  const recs = [];
  const smart = ["regular", "hardcore"].map((id) => summaries[id]).filter(Boolean);
  const reg = summaries.regular ?? smart[0];
  if (!reg) return recs;

  // What held the Wisdom cards back.
  const held = {};
  let heldTotal = 0;
  let maxBlocked = 0;
  for (const card of reg.cardLog) {
    if (!card.binding) continue;
    held[card.binding] = (held[card.binding] ?? 0) + card.heldBack;
    heldTotal += card.heldBack;
    maxBlocked += card.blockedByMax;
  }
  const stalledOn = rules.wisdomCards[reg.cardLog.length];
  if (heldTotal > 0) {
    const effortShare = (held.effort ?? 0) / heldTotal;
    if (effortShare > 0.4) {
      recs.push({
        severity: "high",
        title: "Effort, not currencies, paces the Wisdom track",
        why: `For the regular player Effort was the last requirement met on ${reg.cardLog.filter((c) => c.binding === "effort").length} of ${reg.cardLog.length} cards and held them back ${Math.round(effortShare * 100)}% of the waiting time; the Max Effort cap alone blocked cards for ${fmtH(maxBlocked)}. Card Effort grows ×${(1.17).toFixed(2)} a card, but Max Effort grows by a flat ${rules.effort.maxStep.toLocaleString("en")} while its price grows ×${rules.effort.max.mult}, so the cap falls behind for good${stalledOn ? `: the run stalls at card ${reg.cardLog.length + 1}, ${stalledOn.skill}` : ""}.`,
        fix: "Make each Max Effort upgrade multiply the cap (×2) at a steeper price, so it is bought a handful of times and each one opens up the next stretch of cards.",
        overrides: { "effort.maxMode": "multiply", "effort.maxMult": 2, "effort.max.start": 1000, "effort.max.mult": 4 },
      });
    }
    // Cards that waited on one resource while another sat far above its price.
    const shifts = [];
    for (const card of reg.cardLog) {
      if (!card.binding || card.heldBack < 600) continue;
      // The currency with the most left over after paying for the card.
      const slack = Object.entries(card.balances)
        .filter(([id]) => id !== card.binding && id !== "effort")
        .map(([id, bal]) => [id, bal - (card.cost[id] ?? 0)])
        .sort((a, b) => b[1] - a[1])[0];
      const binding = card.binding === "effort" ? card.effort : card.cost[card.binding] ?? 0;
      if (slack && slack[1] >= 50) {
        shifts.push(
          `${card.skill} (card ${card.index}) waited ${fmtH(card.heldBack)} on ${nameOf(rules, card.binding)} (${Math.round(binding).toLocaleString("en")}) with ${Math.round(slack[1]).toLocaleString("en")} ${nameOf(rules, slack[0])} to spare`,
        );
      }
    }
    if (shifts.length) {
      recs.push({
        severity: "medium",
        title: "Move part of some card prices into the currency that piles up",
        why: shifts.slice(0, 6).join("; ") + ".",
        fix: "Shift a share of those cards' binding cost into the idle currency, so the wait becomes a choice of where to send Autos instead of a timer.",
      });
    }
  }

  // Currency balances that only grow.
  const idle = [];
  for (const c of rules.currencies) {
    const earned = reg.rep.final.earned[c.id];
    const spent = reg.rep.final.spent[c.id];
    if (earned > 50 && spent / earned < 0.3) idle.push(`${c.name} (spent ${Math.round((spent / earned) * 100)}% of ${Math.round(earned).toLocaleString("en")} earned)`);
  }
  if (idle.length) {
    recs.push({
      severity: "medium",
      title: "Currencies pile up unspent",
      why: `Regular player by the end: ${idle.join(", ")}. Category currencies have only one use (Wisdom cards), so once Effort binds they pile up and stop being a decision.`,
      fix: "Give category currencies a second sink: e.g. category levels priced partly in their own currency, or let each column's currency buy Effort for its own cards.",
    });
  }

  const hard = summaries.hardcore;
  if (hard && hard.unspentKnowledge > 10 * (hard.rep.events.filter((e) => e.resource === "knowledge").slice(-1)[0]?.cost ?? 1)) {
    recs.push({
      severity: "medium",
      title: "Knowledge overflows for active players",
      why: `The hardcore player ends holding ${Math.round(hard.unspentKnowledge).toLocaleString("en")} Knowledge, and ${Math.round(hard.questShare * 100)}% of all its Knowledge came from quests.`,
      fix: "Knowledge has no late use worth buying. Give it a sink that matters late (Max Effort, room capacity), or slow the quest faucet (below).",
    });
  }

  if (hard && hard.questShare > 0.5) {
    recs.push({
      severity: "high",
      title: "Quest rewards outgrow every other Knowledge source",
      why: `A random quest pays an eighth of every article ever opened. The hardcore player earned ${Math.round(hard.questShare * 100)}% of its Knowledge from ${hard.questsDone} quests (regular ${Math.round(reg.questShare * 100)}%, casual ${Math.round((summaries.casual?.questShare ?? 0) * 100)}%), so Autos barely matter to an active player and the gap between player types widens with every quest.`,
      fix: "Pay quests in minutes of current income instead (e.g. 3 minutes of Autos' Knowledge, at least 10), which keeps them exciting without dwarfing the Autos.",
    });
  }

  if (reg.effortWasteShare > 0.3) {
    recs.push({
      severity: "medium",
      title: "Effort sits at its cap",
      why: `${Math.round(reg.effortWasteShare * 100)}% of the regular player's Effort was lost to a full bar (hardcore ${Math.round((hard?.effortWasteShare ?? 0) * 100)}%). A full bar with nothing to spend on is the stuck feeling the guidelines warn about.`,
      fix: "Give Effort something to do while a card waits on currencies (category levels already do; make them worth buying more often), or let the bar fill more slowly but cap higher.",
    });
  }

  // Features players skip.
  const capacityBought = (summaries.hardcore?.rep ?? reg.rep).snapshots.slice(-1)[0].capacityBought;
  if (capacityBought === 0) {
    recs.push({
      severity: "low",
      title: "Room Capacity is never worth buying",
      why: `No player bought a Room Capacity upgrade. It holds one Auto for ${rules.roomCapacity.start.toLocaleString("en")}+ Knowledge (×${rules.roomCapacity.mult} each), while a new room holds ${rules.room.baseLimit} for ${rules.room.start.toLocaleString("en")} (×${rules.room.mult}) and brings a new category.`,
      fix: "Make capacity cheaper than rooms per slot, or have it unlock only once every category has been chosen, as the late-game way to grow.",
    });
  }

  const everythingAutos = summaries.casual?.rep.final.roomRows.find((r) => r.category === "general")?.autos ?? 0;
  if (everythingAutos > 0) {
    recs.push({
      severity: "low",
      title: "The Everything room is a trap",
      why: `Category rooms earn Knowledge and currency; the Everything room earns only Knowledge. The casual player, who never moves its Autos, ends with ${everythingAutos} Autos earning no currency there, while planning players empty it.`,
      fix: "Give the Everything room a reason to exist (e.g. double Knowledge, or a small share of every currency).",
    });
  }

  const cas = summaries.casual;
  if (cas && (cas.milestones["First Wisdom card"].p90 ?? Infinity) > 3600) {
    recs.push({
      severity: "medium",
      title: "The first Wisdom card can hide behind a missing category",
      why: `Fire asks only for ${nameOf(rules, Object.keys(rules.wisdomCards[0].cost)[0])}. A player who doesn't pick that column's category for their first room can't buy any card: the slowest tenth of casual runs wait ${fmtH(cas.milestones["First Wisdom card"].p90)} for it.`,
      fix: "Make the first card cost any currency, or always offer a category of the first card's currency in the first room's choices.",
    });
  }

  const firstVital = reg.milestones["First Vital Article"].median;
  if (firstVital !== null && firstVital > 1.5 * 3600) {
    recs.push({
      severity: "low",
      title: "The first Vital Article comes late",
      why: `Regular player understands the first one at ${fmtH(firstVital)} of play.`,
      fix: "Cheapen the first few Vital Articles so the Epiphanies screen pays off within the first hour or so.",
    });
  }
  return recs;
}

export function analyze(rules, runsByProfile) {
  const summaries = Object.fromEntries(
    Object.entries(runsByProfile).map(([id, runs]) => [id, summarize(runs, rules)]),
  );
  return { summaries, checks: checks(summaries, rules), recommendations: recommendations(summaries, rules) };
}
