// Reads the journey model's runs against the design guidelines and turns what
// held the players back into suggestions. Pure: shared by ./cli.js and the
// visual tool.

export const GUIDELINES = {
  // Hours of open play for the regular player to finish (win on the Geneses
  // tab; before Geneses, every Wisdom card and Epiphany).
  targetHours: 5,
  targetSlack: 0.2,
  // Active minutes without buying anything before a player is stuck.
  dryWarnMinutes: 10,
  dryFailMinutes: 20,
  // Expands matter without walling: the share of the regular player's card
  // waiting time spent with the next card over the capacity (waiting on an
  // Expand) should sit between these, and pass the warn mark at most.
  capacityBlockedLow: 0.03,
  capacityBlockedPass: 0.3,
  capacityBlockedWarn: 0.45,
  // Articles opened by the end, as a share of the snapshot: the game should
  // carry the player most of the way through Wikipedia. At least this much
  // passes, at least the warn mark warns.
  openedPass: 0.6,
  openedWarn: 0.3,
  // The regular player's later Epiphanies come no slower than this many
  // times its early ones (median gap of the last four against the first
  // four after the second): pass and warn.
  epiphanyGapPass: 1.5,
  epiphanyGapWarn: 2.5,
  // The regular player's Geneses record against the win, as a share:
  // pass and warn.
  recordPass: 1,
  recordWarn: 0.25,
  // Think is a start, not the engine: the share of the regular player's
  // Reasoning that came from pressing Think, pass and warn.
  clickedSharePass: 0.35,
  clickedShareWarn: 0.6,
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
    "Reconstructions tab": firstAt(run, (e) => e.kind === "milestone" && e.label.startsWith("Reconstructions")),
    "Reasoning": firstAt(run, (e) => e.kind === "milestone" && e.label === "Reasoning unlocked"),
    "First Auto Thinker": firstAt(run, (e) => e.kind === "thinker"),
    "First Expand": firstAt(run, (e) => e.kind === "expand"),
    "First Reconstruction": firstAt(run, (e) => e.kind === "card"),
  };
  if (rules.geneses.enabled) {
    m["Geneses tab"] = firstAt(run, (e) => e.kind === "milestone" && e.label === "Geneses tab");
    m["First civilization"] = firstAt(run, (e) => e.kind === "civ");
    m["First Geneses upgrade"] = firstAt(run, (e) => e.kind === "genesisUpgrade");
    m["Civilization of 100 years"] = firstAt(run, (e) => e.kind === "civEnd" && e.years >= 100);
    m["Civilization of 1,000 years"] = firstAt(run, (e) => e.kind === "civEnd" && e.years >= 1000);
  }
  if (rules.epiphany.count > 0) m["First Epiphany"] = firstAt(run, (e) => e.kind === "epiphany");
  for (const n of [...new Set([10, 20, rules.wisdomCards.length])]) {
    m[`Reconstruction ${n}`] = firstAt(run, (e) => e.kind === "card" && e.index === n);
  }
  for (let n = 2; n <= rules.epiphany.count; n += 1) {
    m[`Epiphany ${n}`] = firstAt(run, (e) => e.kind === "epiphany" && e.label.endsWith(` ${n}`));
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
  const expandTimes = rep.events.filter((e) => e.kind === "expand").map((e) => e.t);
  const expandGaps = expandTimes.slice(1).map((t, i) => t - expandTimes[i]);
  const purchases = rep.events.filter((e) =>
    ["auto", "room", "capacity", "thinker", "expand", "level", "card", "epiphany", "civ", "genesisUpgrade"].includes(e.kind),
  );
  // What held the representative run's cards back: cards per binding
  // resource, overall and for the first ten.
  const bindingCounts = {};
  const earlyBindingCounts = {};
  for (const card of rep.cardLog) {
    const key = card.binding ?? "none";
    bindingCounts[key] = (bindingCounts[key] ?? 0) + 1;
    if (card.index <= 10) earlyBindingCounts[key] = (earlyBindingCounts[key] ?? 0) + 1;
  }
  const waited = rep.cardLog.reduce((sum, c) => sum + c.took, 0);
  const blocked = rep.cardLog.reduce((sum, c) => sum + c.blockedByMax, 0);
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
    reasoning: growthPerHour(rep, (s) => s.rates.reasoning, growthEnd),
    currencies: growthPerHour(
      rep,
      (s) => rules.currencies.reduce((sum, c) => sum + (s.rates[c.id] ?? 0), 0),
      growthEnd,
    ),
  };
  const earnedK = rep.final.earned.knowledge;
  // Epiphanies: the gaps between them, early and late.
  const epiphanyTimes = rep.events.filter((e) => e.kind === "epiphany").map((e) => e.t);
  const epiphanyGaps = epiphanyTimes.slice(1).map((t, i) => t - epiphanyTimes[i]);
  // Geneses: how long civilizations last, and the events' share.
  const civYears = runs.flatMap((r) => r.final.civYears ?? []);
  const sumOf = (pick) => runs.reduce((sum, r) => sum + (pick(r) ?? 0), 0);
  const catastrophesPaid = (kind) => sumOf((r) => r.final.catastrophes?.[kind]);
  const catastrophesTotal = catastrophesPaid("population") + catastrophesPaid("skills") + catastrophesPaid("miracles");
  const reconAnswered = sumOf((r) => r.final.reconEvents?.yes) + sumOf((r) => r.final.reconEvents?.no);
  // Share of every category currency spent that went to the Geneses tab.
  const currencySpent = rules.currencies.reduce((sum, c) => sum + rep.final.spent[c.id], 0);
  const genesisSpent = rules.currencies.reduce((sum, c) => sum + (rep.final.genesisSpent?.[c.id] ?? 0), 0);
  const currencyEarned = rules.currencies.reduce((sum, c) => sum + rep.final.earned[c.id], 0);
  return {
    rep,
    runs: runs.length,
    finished: runs.filter((r) => r.finishedAt !== null).length / runs.length,
    finishMedian: median(runs.map((r) => r.finishedAt ?? Infinity)),
    cardsAt5: median(at5.map((s) => s.cards)),
    epiphaniesAt5: median(at5.map((s) => s.epiphanies)),
    cardsAtEnd: median(runs.map((r) => r.final.cards)),
    epiphaniesAtEnd: median(runs.map((r) => r.final.epiphanies)),
    recordAtEnd: median(runs.map((r) => r.final.record)),
    civsAtEnd: median(runs.map((r) => r.final.civs)),
    epiphanyTimes,
    epiphanyGaps,
    civYearsMedian: median(civYears),
    civYearsP90: civYears.length ? quantile(civYears, 0.9) : null,
    genesisWisdomAtEnd: median(runs.map((r) => r.final.genesisWisdom)),
    upgradesAtEnd: Object.fromEntries(
      (rules.geneses.sold ?? Object.keys(rules.geneses.upgrades ?? {})).map((kind) => [kind, median(runs.map((r) => r.final.genesisUpgrades?.[kind] ?? 0))]),
    ),
    bestEraAtEnd: median(runs.map((r) => r.final.bestEra ?? 0)),
    catastrophesMedian: median(runs.map((r) => (r.final.catastrophes?.population ?? 0) + (r.final.catastrophes?.skills ?? 0) + (r.final.catastrophes?.miracles ?? 0))),
    catastropheSkillShare: catastrophesTotal > 0 ? catastrophesPaid("skills") / catastrophesTotal : 0,
    catastrophePopulationShare: catastrophesTotal > 0 ? catastrophesPaid("population") / catastrophesTotal : 0,
    reconEventYesShare: reconAnswered > 0 ? sumOf((r) => r.final.reconEvents?.yes) / reconAnswered : 0,
    genesisShareOfSpent: currencySpent > 0 ? genesisSpent / currencySpent : 0,
    currencySpentShare: currencyEarned > 0 ? currencySpent / currencyEarned : 0,
    calendarDays: median(runs.map((r) => r.calendarSeconds / 86400)),
    sessions: median(runs.map((r) => r.sessions)),
    milestones: milestoneSummary,
    longestDry: median(runs.map((r) => r.stats.longestDry)),
    longestDryWorst: Math.max(...runs.map((r) => r.stats.longestDry)),
    expandCount: median(runs.map((r) => r.final.expandsBought)),
    thinkerCount: median(runs.map((r) => r.final.thinkersBought)),
    expandGapMedian: median(expandGaps),
    expandGapMin: expandGaps.length ? Math.min(...expandGaps) : null,
    expandTimes,
    bindingCounts,
    earlyBindingCounts,
    // Share of the time cards waited with the next card over the capacity.
    capacityBlockedShare: waited > 0 ? blocked / waited : 0,
    // Share of the Reasoning earned that came from pressing Think.
    clickedShare: median(
      runs.map((r) => (r.final.earned.reasoning > 0 ? r.final.reasoningClicked / r.final.earned.reasoning : 0)),
    ),
    closeCallsPerActiveHour: activeH > 0 ? rep.stats.closeCalls / activeH : 0,
    kindsPerHalfHour: windows.length ? windows.reduce((a, b) => a + b, 0) / windows.length : 0,
    questShare: earnedK > 0 ? rep.final.questKnowledge / earnedK : 0,
    cardKnowledgeShare: earnedK > 0 ? (rep.final.cardKnowledge ?? 0) / earnedK : 0,
    questsDone: rep.stats.questsDone,
    questsMissed: rep.stats.questsMissed,
    reasoningWasteShare:
      rep.final.earned.reasoning + rep.final.reasoningWasted > 0
        ? rep.final.reasoningWasted / (rep.final.earned.reasoning + rep.final.reasoningWasted)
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
        : `${id} never finishes (${s.cardsAtEnd}/${rules.wisdomCards.length} cards${rules.epiphany.count > 0 ? `, ${s.epiphaniesAtEnd}/${rules.epiphany.count} Epiphanies` : ""}${rules.geneses.enabled ? `, record ${Math.round(s.recordAtEnd)} years` : ""} at the end)`,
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
      ? `Regular's rates grow per hour: Knowledge from Autos ×${reg.knowledge?.perHour.toFixed(2) ?? "–"}, Auto Thinkers' Reasoning ×${reg.reasoning?.perHour.toFixed(2) ?? "–"}, currencies ×${reg.currencies?.perHour.toFixed(2) ?? "–"}.`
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
        `${id} ${s.expandCount} Expands${s.expandGapMin !== null ? ` (closest two ${fmtH(s.expandGapMin)} apart)` : ""} and ${s.thinkerCount} Auto Thinkers, cards over capacity ${Math.round(s.capacityBlockedShare * 100)}% of their wait`,
    );
    const share = reg?.capacityBlockedShare ?? 0;
    out.push({
      id: "capacity",
      guideline: "Expands matter after each Epiphany without walling the cards",
      status: status(
        share >= GUIDELINES.capacityBlockedLow && share <= GUIDELINES.capacityBlockedPass,
        share <= GUIDELINES.capacityBlockedWarn,
      ),
      detail: `${parts.join("; ")}. Aim: ${Math.round(GUIDELINES.capacityBlockedLow * 100)}–${Math.round(GUIDELINES.capacityBlockedPass * 100)}% of the regular player's wait.`,
    });
  }

  {
    const parts = Object.entries(summaries).map(
      ([id, s]) => `${id} ${Math.round(s.clickedShare * 100)}% of its Reasoning from Think`,
    );
    const share = reg?.clickedShare ?? 0;
    out.push({
      id: "think",
      guideline: "Think starts the Reasoning economy, Auto Thinkers carry it",
      status: status(share <= GUIDELINES.clickedSharePass, share <= GUIDELINES.clickedShareWarn),
      detail: `${parts.join("; ")} (presses: ${rules.reasoning.clicksPerSecond}/s for ${Math.round(rules.reasoning.clickShare * 100)}% of active time, while Reasoning is what the player waits on).`,
    });
  }

  if (cas && hard) {
    const c = cas.milestones["First Reconstruction"];
    out.push({
      id: "onboarding",
      guideline: "Early game lands for every player",
      status: status((c.p90 ?? Infinity) <= 3600, (c.p90 ?? Infinity) <= 2 * 3600),
      detail: `First Reconstruction: Hardcore ${fmtH(hard.milestones["First Reconstruction"].median)}, Regular ${fmtH(reg?.milestones["First Reconstruction"].median)}, Casual ${fmtH(c.median)} (slowest tenth of Casual runs ${fmtH(c.p90)}).`,
    });
  }

  {
    const share = reg?.openedShare ?? 0;
    out.push({
      id: "articles",
      guideline: `Articles opened approach the ${(rules.totalArticles / 1e6).toFixed(0)}M snapshot`,
      status: status(share >= GUIDELINES.openedPass, share >= GUIDELINES.openedWarn),
      detail: Object.entries(summaries)
        .map(([id, s]) => `${id} ${(s.openedShare * 100).toFixed(1)}% (${Math.round((s.openedShare * rules.totalArticles) / 1000).toLocaleString("en")}k)`)
        .join(", ") + ` by the end; Epiphanies speed Autos ×${rules.epiphany.speed} each and multiply yield ×${rules.epiphany.yield}.`,
    });
  }

  if (rules.epiphany.count > 0) {
    const gaps = reg?.epiphanyGaps ?? [];
    // Leave out the first gap (the first two often come together).
    const early = median(gaps.slice(1, 5));
    const late = median(gaps.slice(-4));
    const ratio = early && late ? late / early : null;
    const parts = Object.entries(summaries).map(
      ([id, s]) => `${id}: ${s.epiphanyTimes.map((t) => fmtH(t)).join(", ") || "none"}`,
    );
    out.push({
      id: "epiphanies",
      guideline: "Each Epiphany lands about as soon as the last",
      status: ratio === null ? "warn" : status(ratio <= GUIDELINES.epiphanyGapPass, ratio <= GUIDELINES.epiphanyGapWarn),
      detail: `Regular's last gaps are ×${ratio?.toFixed(2) ?? "–"} its early ones. Epiphanies at ${parts.join("; ")}.`,
    });
  }

  if (rules.geneses.enabled) {
    const share = (reg?.recordAtEnd ?? 0) / rules.geneses.winYears;
    const parts = Object.entries(summaries).map(
      ([id, s]) =>
        `${id} ${s.civsAtEnd} civilizations lasting ${Math.round(s.civYearsMedian ?? 0)} years (p90 ${Math.round(s.civYearsP90 ?? 0)}), record ${Math.round(s.recordAtEnd).toLocaleString("en")}, ${Math.round(s.genesisWisdomAtEnd).toLocaleString("en")} Wisdom, upgrades ${Object.entries(s.upgradesAtEnd).map(([k, n]) => `${k} ${n}`).join(", ")}`,
    );
    out.push({
      id: "geneses",
      guideline: `A civilization can reach the ${rules.geneses.winYears.toLocaleString("en")}-year win`,
      status: status(share >= GUIDELINES.recordPass, share >= GUIDELINES.recordWarn),
      detail: `By the end (medians): ${parts.join("; ")}.`,
    });
    const events = Object.entries(summaries).map(
      ([id, s]) =>
        `${id} met ${s.catastrophesMedian} catastrophes, paid ${Math.round(s.catastropheSkillShare * 100)}% in skills and ${Math.round(s.catastrophePopulationShare * 100)}% in Population; Yes to ${Math.round(s.reconEventYesShare * 100)}% of Reconstruction events`,
    );
    const skillShare = reg?.catastropheSkillShare ?? 0;
    out.push({
      id: "catastrophes",
      guideline: "Catastrophes are a real choice between skills and Population",
      status: status(skillShare >= 0.25 && skillShare <= 0.85, skillShare >= 0.1 && skillShare <= 0.95),
      detail: `Catastrophes (medians per run): ${events.join("; ")}.`,
    });
    const sink = Object.entries(summaries).map(
      ([id, s]) => `${id} ${Math.round(s.genesisShareOfSpent * 100)}% of category currency spent went to Geneses (spent ${Math.round(s.currencySpentShare * 100)}% of all earned)`,
    );
    out.push({
      id: "sink",
      guideline: "Geneses gives category currencies a second use",
      status: status((reg?.genesisShareOfSpent ?? 0) >= 0.15, (reg?.genesisShareOfSpent ?? 0) >= 0.05),
      detail: `${sink.join("; ")}.`,
    });
  }
  return out;
}

const CURRENCY_NAMES = { knowledge: "Knowledge", reasoning: "Reasoning" };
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
    const reasoningShare = (held.reasoning ?? 0) / heldTotal;
    if (reasoningShare > 0.4) {
      const r = rules.reasoning;
      const overCap = maxBlocked > 0.3 * (held.reasoning ?? 0);
      recs.push({
        severity: "high",
        title: "Reasoning, not currencies, paces the Wisdom track",
        why: `For the regular player Reasoning was the last requirement met on ${reg.cardLog.filter((c) => c.binding === "reasoning").length} of ${reg.cardLog.length} cards and held them back ${Math.round(reasoningShare * 100)}% of the waiting time; cards sat over the capacity for ${fmtH(maxBlocked)}. It ended with ${reg.thinkerCount} Auto Thinkers (${r.thinkerRate}/s each, price ×${r.thinker.mult}) and ${reg.expandCount} Expands, and ${Math.round(reg.clickedShare * 100)}% of its Reasoning came from Think${stalledOn ? `; the run stalls at card ${reg.cardLog.length + 1}, ${stalledOn.skill}` : ""}.`,
        fix: overCap
          ? "The capacity is what holds the cards: shorten the Expand cooldown or raise the step, so a card's price fits soon after it comes up."
          : "The fill rate is what holds the cards: make Auto Thinkers earn more (or cost less as they go), so Reasoning keeps pace with the cards' +step a card.",
        overrides: overCap
          ? { "reasoning.expandCooldown": 30, "reasoning.expandStep": 150 }
          : { "reasoning.thinkerRate": 0.4, "reasoning.thinker.mult": 1.35 },
      });
    }
    // Cards that waited on one resource while another sat far above its price.
    const shifts = [];
    for (const card of reg.cardLog) {
      if (!card.binding || card.heldBack < 600) continue;
      // The currency with the most left over after paying for the card.
      const slack = Object.entries(card.balances)
        .filter(([id]) => id !== card.binding && id !== "reasoning")
        .map(([id, bal]) => [id, bal - (card.cost[id] ?? 0)])
        .sort((a, b) => b[1] - a[1])[0];
      const binding = card.binding === "reasoning" ? card.reasoning : card.cost[card.binding] ?? 0;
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
      why: `Regular player by the end: ${idle.join(", ")}. Category currencies buy only Reconstructions${rules.geneses.enabled ? " and civilizations" : ""}, so once Reasoning binds they pile up and stop being a decision.`,
      fix: rules.geneses.enabled
        ? "Raise the skills' price (geneses.skillPrice) or the cards' currency prices, so currency stays a decision."
        : "Give category currencies a second sink: e.g. category levels priced partly in their own currency, or let each column's currency buy Reasoning for its own cards.",
    });
  }

  const hard = summaries.hardcore;
  if (hard && hard.unspentKnowledge > 10 * (hard.rep.events.filter((e) => e.resource === "knowledge").slice(-1)[0]?.cost ?? 1)) {
    recs.push({
      severity: "medium",
      title: "Knowledge overflows for active players",
      why: `The hardcore player ends holding ${Math.round(hard.unspentKnowledge).toLocaleString("en")} Knowledge, and ${Math.round(hard.questShare * 100)}% of all its Knowledge came from quests.`,
      fix: "Knowledge has no late use worth buying. Give it a sink that matters late (room capacity), or slow the quest faucet (below).",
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

  if (reg.reasoningWasteShare > 0.3) {
    recs.push({
      severity: "medium",
      title: "Reasoning sits at its cap",
      why: `${Math.round(reg.reasoningWasteShare * 100)}% of the regular player's Auto Thinker Reasoning was lost to a full bar (hardcore ${Math.round((hard?.reasoningWasteShare ?? 0) * 100)}%), with ${reg.expandCount} Expands bought. A full bar with nothing to spend on is the stuck feeling the guidelines warn about.`,
      fix: "Let the capacity grow sooner (shorter Expand cooldown, or Expands priced a smaller share of the capacity), or give Reasoning something to do while a card waits on currencies (category levels).",
      overrides: { "reasoning.expandCooldown": 30 },
    });
  }

  if (reg.clickedShare > GUIDELINES.clickedShareWarn) {
    const early = Object.entries(reg.earlyBindingCounts)
      .map(([id, n]) => `${nameOf(rules, id)} ${n}`)
      .join(", ");
    recs.push({
      severity: "medium",
      title: "Pressing Think does most of the work",
      why: `${Math.round(reg.clickedShare * 100)}% of the regular player's Reasoning came from Think (hardcore ${Math.round((hard?.clickedShare ?? 0) * 100)}%); it bought ${reg.thinkerCount} Auto Thinkers. What held its first ten cards: ${early || "–"}.`,
      fix: "Make Auto Thinkers take over sooner: a cheaper first one, a gentler price multiplier, or a higher rate.",
      overrides: { "reasoning.thinker.mult": 1.3, "reasoning.thinkerRate": 0.3 },
    });
  }

  // Features players skip.
  const capacityBought = (summaries.hardcore?.rep ?? reg.rep).snapshots.slice(-1)[0].capacityBought;
  if (capacityBought === 0 && rules.roomCapacity.maxUpgrades > 0) {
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
  if (cas && (cas.milestones["First Reconstruction"].p90 ?? Infinity) > 3600) {
    recs.push({
      severity: "medium",
      title: "The first Reconstruction can hide behind a missing category",
      why: `Fire asks only for ${nameOf(rules, Object.keys(rules.wisdomCards[0].cost)[0])}. A player who doesn't pick that column's category for their first room can't buy any card: the slowest tenth of casual runs wait ${fmtH(cas.milestones["First Reconstruction"].p90)} for it.`,
      fix: "Make the first card cost any currency, or always offer a category of the first card's currency in the first room's choices.",
    });
  }

  const firstEpiphany = reg.milestones["First Epiphany"]?.median ?? null;
  if (firstEpiphany !== null && firstEpiphany > 1.5 * 3600) {
    recs.push({
      severity: "low",
      title: "The first Epiphany comes late",
      why: `Regular player has its first at ${fmtH(firstEpiphany)} of play.`,
      fix: "Cheapen the first Epiphanies, or open the Geneses tab sooner, so the Epiphanies tab pays off within the first hour or so.",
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
