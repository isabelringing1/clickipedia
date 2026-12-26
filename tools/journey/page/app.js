// The journey model's visual tool: runs the model in the page (the same
// engine and rules as `npm run journey`), then draws the runs against one
// scrubbable time cursor. Bundled into one HTML file by ../build.mjs.

import { PROFILES, analyze, defaultRules, deps, simulate, withOverrides } from "../journey.js";
import { GAME_OVERRIDES } from "../rules.js";
import { fmtH, milestones } from "../analyze.js";

const $ = (id) => document.getElementById(id);
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const SCENARIOS = {
  shipped: { name: "The game: civilizations grant Wisdom for Geneses upgrades", overrides: {} },
  noCatastrophes: {
    name: "Geneses without catastrophes",
    overrides: { "geneses.catastropheRate": 0 },
  },
  before: {
    name: "The game before Geneses (Reconstructions grant Wisdom, +10% Vital Articles)",
    overrides: GAME_OVERRIDES,
  },
  fewClicks: {
    name: "Rarely presses Think (a tenth of its active time)",
    overrides: { "reasoning.clickShare": 0.1 },
  },
  alwaysClick: {
    name: "Presses Think up to capacity, half of its active time",
    overrides: { "reasoning.clickUntil": "cap", "reasoning.clickShare": 0.5 },
  },
  custom: { name: "Custom (the levers below)", overrides: null },
};

const LEVERS = [
  ["auto.start", "Auto: price of #3", "Knowledge; #1 and #2 are set"],
  ["auto.mult", "Auto: price × each", ""],
  ["room.start", "Room: first price", "Knowledge"],
  ["room.mult", "Room: price × each", ""],
  ["room.baseLimit", "Room: Autos it holds", ""],
  ["roomCapacity.start", "Room Capacity: first price", "Knowledge, per room"],
  ["roomCapacity.mult", "Room Capacity: price × each", ""],
  ["reasoning.clicksPerSecond", "Think: presses per second", "while pressing; 0 = never"],
  ["reasoning.clickShare", "Think: share of active time pressing", "only while Reasoning is what it waits on"],
  ["reasoning.clickUntil", "Think: presses up to", "the next card's Reasoning, or capacity", ["card", "cap"]],
  ["reasoning.thinkAmount", "Think: Reasoning per press", ""],
  ["reasoning.startMax", "Reasoning: starting capacity", ""],
  ["reasoning.expandMode", "Expand: capacity grows by", "a step (add) or a factor (multiply)", ["add", "multiply"]],
  ["reasoning.expandStep", "Expand: + capacity each", "when adding"],
  ["reasoning.expandMult", "Expand: capacity × each", "when multiplying"],
  ["reasoning.expand.start", "Expand: first price", "Knowledge"],
  ["reasoning.expand.mult", "Expand: price × each", ""],
  ["reasoning.expandCooldown", "Expand: cooldown", "seconds before the next is offered"],
  ["reasoning.thinkerRate", "Auto Thinker: Reasoning per second", "each, before the Epiphanies' boost"],
  ["reasoning.thinker.start", "Auto Thinker: first price", "Knowledge"],
  ["reasoning.thinker.mult", "Auto Thinker: price × each", ""],
  ["reasoning.revealShare", "Reasoning upgrades: shown from", "share of their price held in Reasoning"],
  ["reasoning.unlockCards", "Reasoning: appears after", "Reconstructions bought"],
  ["reasoning.thinkerRevealReasoning", "Auto Thinker: shown from", "Reasoning first held (0: by Knowledge share)"],
  ["levelMode", "Category level output", "level L earns L, or mult^(L−1)", ["add", "multiply"]],
  ["levelMult", "Category level: × per level", "when multiplying"],
  ["level.mode", "Category level: price grows", "by a step or a factor", ["linear", "geometric"]],
  ["level.start", "Category level: first price", "Reasoning"],
  ["level.step", "Category level: price + each", "per column, when linear"],
  ["level.mult", "Category level: price × each", "per column, when geometric"],
  ["wisdomReasoning.mode", "Wisdom cards: Reasoning prices grow", "by a step or a factor", ["linear", "geometric"]],
  ["wisdomReasoning.start", "Wisdom cards: first Reasoning price", ""],
  ["wisdomReasoning.step", "Wisdom cards: Reasoning + each card", "when linear"],
  ["wisdomReasoning.mult", "Wisdom cards: Reasoning × each card", "when geometric"],
  ["wisdomReasoningScale", "Wisdom cards: Reasoning prices ×", "every card"],
  ["wisdomCurrency.mode", "Wisdom cards: currency prices", "the game's list, or a curve", ["game", "curve"]],
  ["wisdomCurrency.start", "Currency curve: first card's total", "when a curve"],
  ["wisdomCurrency.mult", "Currency curve: × each card", "when a curve (game ≈ 1.21)"],
  ["wisdomCurrencyScale", "Wisdom cards: currency prices ×", "every card"],
  ["cardWisdom", "Wisdom cards grant Wisdom", "the game before Geneses", [false, true]],
  ["wisdomRewardScale", "Wisdom cards: Wisdom reward ×", "every card, when they grant it"],
  ["cardKnowledge.start", "Wisdom cards: first Knowledge reward", "0 = none"],
  ["cardKnowledge.mult", "Wisdom cards: Knowledge reward × each card", ""],
  ["epiphany.yield", "Epiphany: × what each article yields", "Knowledge and currency, compounding"],
  ["epiphany.speed", "Epiphany: × how fast Autos open articles", "compounding"],
  ["epiphany.reasoning", "Epiphany: × Auto Thinkers' Reasoning", "compounding; not capacity"],
  ["epiphany.costs", "Epiphanies: Wisdom prices", "comma separated, in order", "list"],
  ["geneses.enabled", "Geneses tab", "civilizations grant Wisdom; winning ends the game", [true, false]],
  ["geneses.skillPrice", "Geneses: skill price", "of its currency, per skill, at first"],
  ["geneses.wisdomPerYear", "Geneses: Wisdom per year lasted", ""],
  ["geneses.eventChance", "Geneses: Reconstruction event chance", "on its year, 0 to 1"],
  ["geneses.eventChance", "Geneses: Reconstruction events", "share of each era's, 0 to 1"],
  ["geneses.catastropheRate", "Geneses: catastrophe rate", "1 = two an era"],
  ["epiphany.count", "Epiphanies", "0 = none; the game has 10"],
  ["quests.rewardMinutes", "Quest reward", "0 = an eighth of every article opened; else minutes of Autos' Knowledge"],
  ["totalArticles", "Articles in the snapshot", ""],
];

const get = (obj, path) => path.split(".").reduce((o, k) => o?.[k], obj);
const BASE = defaultRules();

// --- levers ----------------------------------------------------------------
function renderLevers(overrides) {
  const rules = withOverrides(BASE, overrides);
  $("levers").innerHTML = LEVERS.map(([path, label, hint, kind]) => {
    const value = get(rules, path);
    const changed = JSON.stringify(value) !== JSON.stringify(get(BASE, path));
    const id = `lv-${path.replace(/\./g, "-")}`;
    const input = Array.isArray(kind)
      ? `<select id="${id}" data-path="${path}">${kind.map((k) => `<option${k === value ? " selected" : ""}>${String(k)}</option>`).join("")}</select>`
      : kind === "list"
        ? `<input id="${id}" data-path="${path}" data-list value="${esc(value.join(", "))}">`
        : `<input id="${id}" data-path="${path}" type="number" step="any" value="${esc(value)}">`;
    return `<label class="${changed ? "changed" : ""}" for="${id}">${esc(label)}${hint ? `<span>${esc(hint)}</span>` : ""}${input}</label>`;
  }).join("");
}

function readLevers() {
  const overrides = {};
  for (const el of $("levers").querySelectorAll("[data-path]")) {
    const path = el.dataset.path;
    let value;
    if (el.tagName === "SELECT") value = el.value === "true" ? true : el.value === "false" ? false : el.value;
    else if ("list" in el.dataset) value = el.value.split(/[,\s]+/).filter(Boolean).map(Number);
    else value = Number(el.value);
    if (JSON.stringify(value) !== JSON.stringify(get(BASE, path))) overrides[path] = value;
  }
  return overrides;
}

function command(overrides) {
  const parts = [`npm run journey --`, `--players=${$("players").value}`, `--hours=${$("hours").value}`];
  for (const [k, v] of Object.entries(overrides)) {
    parts.push(typeof v === "string" ? `${k}=${v}` : `'${k}=${JSON.stringify(v)}'`);
  }
  return parts.join(" ");
}

// --- running ---------------------------------------------------------------
let result = null;
let cursor = 7200;
let mode = "balance";

async function run(overrides) {
  const players = Math.max(1, Math.min(25, Number($("players").value) || 5));
  const hours = Math.max(1, Math.min(30, Number($("hours").value) || 12));
  $("run").disabled = true;
  const rules = withOverrides(BASE, overrides);
  // Epiphany costs must cover every Epiphany.
  if (rules.epiphany.costs.length < rules.epiphany.count) {
    rules.epiphany.costs = [...rules.epiphany.costs, ...Array(rules.epiphany.count - rules.epiphany.costs.length).fill(rules.epiphany.costs.at(-1) ?? 10)];
  }
  const runsByProfile = {};
  const total = PROFILES.length * players;
  let done = 0;
  for (const profile of PROFILES) {
    runsByProfile[profile.id] = [];
    for (let seed = 1; seed <= players; seed += 1) {
      $("status").textContent = `Playing ${profile.name} ${seed}/${players} (${Math.round((done / total) * 100)}%)…`;
      await new Promise((r) => setTimeout(r, 0));
      runsByProfile[profile.id].push(simulate(rules, profile, deps, { seed, maxHours: hours, snapshotEvery: 30 }));
      done += 1;
    }
  }
  const analysis = analyze(rules, runsByProfile);
  result = { rules, runsByProfile, analysis, hours, overrides };
  $("t").max = hours * 3600;
  cursor = Math.min(cursor, hours * 3600);
  $("t").value = cursor;
  const fails = analysis.checks.filter((c) => c.status === "fail").length;
  $("status").textContent = `${players} runs per player, ${hours}h each. ${analysis.checks.length - fails} of ${analysis.checks.length} guidelines met or close.`;
  $("run").disabled = false;
  renderAll();
}

// --- drawing ---------------------------------------------------------------
const compact = (v) => {
  if (!Number.isFinite(v)) return "–";
  const a = Math.abs(v);
  if (a >= 1e9) return `${+(v / 1e9).toFixed(a >= 1e10 ? 0 : 1)}B`;
  if (a >= 1e6) return `${+(v / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M`;
  if (a >= 1e3) return `${+(v / 1e3).toFixed(a >= 1e4 ? 0 : 1)}k`;
  if (a >= 10) return `${Math.round(v)}`;
  if (a >= 1) return `${+v.toFixed(1)}`;
  return a === 0 ? "0" : `${+v.toFixed(2)}`;
};

function panels(rules) {
  const pick = (balance, rate, earned) => (s) => (mode === "balance" ? balance(s) : mode === "rate" ? rate(s) : earned(s));
  return [
    { id: "knowledge", name: "Knowledge", log: true, read: pick((s) => s.knowledge, (s) => s.rates.knowledge, (s) => s.earned.knowledge) },
    { id: "reasoning", name: "Reasoning", log: true, read: pick((s) => s.reasoning, (s) => s.rates.reasoning, (s) => s.earned.reasoning) },
    ...rules.currencies.map((c) => ({
      id: c.id,
      name: c.name,
      log: true,
      read: pick((s) => s.cur[c.id], (s) => s.rates[c.id], (s) => s.earned[c.id]),
    })),
    { id: "cards", name: "Reconstructions bought", log: false, fixed: true, max: rules.wisdomCards.length, read: (s) => s.cards },
    ...(rules.geneses.enabled
      ? [{ id: "record", name: "Geneses record (years)", log: true, read: (s) => s.record }]
      : []),
    { id: "mult", name: "Yield × speed (Epiphanies)", log: true, read: (s) => s.mult, fmt: (v) => `×${compact(v)}` },
  ];
}

const reps = () =>
  PROFILES.map((p) => ({ p, run: representative(result.runsByProfile[p.id]) }));
function representative(runs) {
  const key = (r) => (r.finishedAt ?? 1e9) - r.final.cards * 1000;
  return [...runs].sort((a, b) => key(a) - key(b))[Math.floor((runs.length - 1) / 2)];
}

function snapAt(run, t) {
  const snaps = run.snapshots;
  let lo = 0;
  let hi = snaps.length - 1;
  if (t >= snaps[hi].t) return snaps[hi];
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (snaps[mid].t <= t) lo = mid;
    else hi = mid - 1;
  }
  return snaps[lo];
}

const PAD = { l: 38, r: 8, t: 6, b: 18 };
const figs = [];

function buildCharts() {
  const ps = panels(result.rules);
  $("charts").innerHTML = ps
    .map((p) => `<div class="panel"><h3>${esc(p.name)}<small id="v-${p.id}"></small></h3><div class="fig" data-panel="${p.id}"><svg role="img" aria-label="${esc(p.name)} over played time"></svg></div></div>`)
    .join("");
  figs.length = 0;
  for (const el of $("charts").querySelectorAll(".fig")) figs.push(el);
  for (const fig of figs) {
    fig.addEventListener("pointermove", (e) => hover(fig, e));
    fig.addEventListener("pointerdown", (e) => hover(fig, e, true));
    fig.addEventListener("pointerleave", () => ($("tip").style.display = "none"));
  }
  chartObserver.disconnect();
  for (const fig of figs) chartObserver.observe(fig);
  chartObserver.observe($("strip"));
}

const xOf = (t, W) => PAD.l + (t / (result.hours * 3600)) * (W - PAD.l - PAD.r);
const tOf = (x, W) => ((x - PAD.l) / (W - PAD.l - PAD.r)) * result.hours * 3600;

function hourTicks(W) {
  const step = W < 360 ? 4 : W < 560 ? 2 : 1;
  const out = [];
  for (let h = 0; h <= result.hours; h += step) out.push(h);
  return out;
}

function drawChart(fig) {
  const svg = fig.firstElementChild;
  const W = fig.clientWidth;
  const H = fig.clientHeight;
  if (!W || !result) return;
  const panel = panels(result.rules).find((p) => p.id === fig.dataset.panel);
  const series = reps().map(({ p, run }) => ({ p, pts: run.snapshots.map((s) => [s.t, panel.read(s) ?? 0]) }));
  const values = series.flatMap((s) => s.pts.map((pt) => pt[1]));
  let hi = Math.max(...values, panel.max ?? 0, 1e-9);
  let lo = 0;
  let y;
  let ticks;
  if (panel.log) {
    const positive = values.filter((v) => v > 0);
    hi = 10 ** Math.ceil(Math.log10(Math.max(hi, 1)));
    lo = Math.max(10 ** Math.floor(Math.log10(Math.min(...positive, hi))), hi / 1e7);
    const span = Math.log10(hi) - Math.log10(lo);
    y = (v) => H - PAD.b - ((Math.log10(Math.max(v, lo)) - Math.log10(lo)) / span) * (H - PAD.t - PAD.b);
    const every = span > 6 ? 2 : 1;
    ticks = [];
    for (let e = Math.log10(lo); e <= Math.log10(hi) + 1e-9; e += every) ticks.push(10 ** e);
  } else {

    y = (v) => H - PAD.b - ((v - lo) / (hi - lo || 1)) * (H - PAD.t - PAD.b);
    ticks = [lo, lo + (hi - lo) / 2, hi];
  }
  const fmt = panel.fmt ?? compact;
  const out = [];
  for (const v of ticks) {
    out.push(`<line x1="${PAD.l}" x2="${W - PAD.r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--grid)"/>`);
    out.push(`<text x="${PAD.l - 5}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="var(--mute)">${esc(fmt(v))}</text>`);
  }
  for (const h of hourTicks(W)) {
    out.push(`<text x="${xOf(h * 3600, W)}" y="${H - 3}" text-anchor="middle" font-size="11" fill="var(--mute)">${h}h</text>`);
  }
  // Every guideline hour target, faintly.
  out.push(`<line x1="${xOf(5 * 3600, W)}" x2="${xOf(5 * 3600, W)}" y1="${PAD.t}" y2="${H - PAD.b}" stroke="var(--rule)" stroke-dasharray="3 3"/>`);
  for (const { p, pts } of series) {
    // One point a pixel at most.
    const step = Math.max(1, Math.floor(pts.length / (W - PAD.l)));
    let d = "";
    for (let i = 0; i < pts.length; i += step) d += `${i ? "L" : "M"}${xOf(pts[i][0], W).toFixed(1)},${y(pts[i][1]).toFixed(1)}`;
    const last = pts[pts.length - 1];
    d += `L${xOf(last[0], W).toFixed(1)},${y(last[1]).toFixed(1)}`;
    out.push(`<path d="${d}" fill="none" stroke="var(--p-${p.id})" stroke-width="2" stroke-linejoin="round"/>`);
  }
  const cx = xOf(cursor, W);
  out.push(`<line x1="${cx}" x2="${cx}" y1="${PAD.t}" y2="${H - PAD.b}" stroke="var(--ink)" stroke-width="1"/>`);
  for (const { p, run } of reps()) {
    const v = panel.read(snapAt(run, cursor));
    out.push(`<circle cx="${cx}" cy="${y(v)}" r="4" fill="var(--p-${p.id})" stroke="var(--bg)" stroke-width="2"/>`);
  }
  svg.innerHTML = out.join("");
}

function drawStrip() {
  const box = $("strip");
  const svg = box.querySelector("svg") ?? box.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "svg"));
  const W = box.clientWidth;
  if (!W || !result) return;
  const row = 26;
  const out = [`<defs><pattern id="hatch" width="5" height="5" patternTransform="rotate(45)" patternUnits="userSpaceOnUse"><line x1="0" y1="0" x2="0" y2="5" stroke="var(--rule)" stroke-width="2"/></pattern></defs>`];
  reps().forEach(({ p, run }, i) => {
    const yc = 12 + i * row;
    out.push(`<text x="0" y="${yc + 4}" font-size="11" fill="var(--ink)">${esc(p.name.slice(0, 4))}</text>`);
    out.push(`<line x1="${PAD.l}" x2="${W - PAD.r}" y1="${yc}" y2="${yc}" stroke="var(--grid)"/>`);
    for (const dry of run.dryStretches) {
      const x0 = xOf(Math.max(0, dry.end - dry.active), W);
      out.push(`<rect x="${x0}" y="${yc - 8}" width="${Math.max(2, xOf(dry.end, W) - x0)}" height="16" fill="url(#hatch)"><title>${fmtH(dry.active)} active without buying</title></rect>`);
    }
    for (const e of run.events) {
      const x = xOf(e.t, W).toFixed(1);
      if (e.kind === "card") out.push(`<line x1="${x}" x2="${x}" y1="${yc - 6}" y2="${yc + 6}" stroke="var(--p-${p.id})" stroke-width="1.5"><title>${esc(`Card ${e.index}: ${e.label} at ${fmtH(e.t)}`)}</title></line>`);
      if (e.kind === "civ") out.push(`<circle cx="${x}" cy="${yc + 7}" r="2" fill="var(--mute)"><title>${esc(`${e.label} at ${fmtH(e.t)}`)}</title></circle>`);
      if (e.kind === "epiphany") out.push(`<path d="M${x},${yc - 7}l6,7l-6,7l-6,-7z" fill="var(--p-${p.id})" stroke="var(--bg)" stroke-width="1.5"><title>${esc(`${e.label} at ${fmtH(e.t)}`)}</title></path>`);
      if (e.kind === "expand") out.push(`<text x="${x}" y="${yc - 9}" text-anchor="middle" font-size="12" fill="var(--ink)">★<title>${esc(`${e.label} at ${fmtH(e.t)}`)}</title></text>`);
    }
  });
  const cx = xOf(cursor, W);
  out.push(`<line x1="${cx}" x2="${cx}" y1="0" y2="${row * 3}" stroke="var(--ink)"/>`);
  for (const h of hourTicks(W)) out.push(`<text x="${xOf(h * 3600, W)}" y="${row * 3 + 14}" text-anchor="middle" font-size="11" fill="var(--mute)">${h}h</text>`);
  svg.innerHTML = out.join("");
}

function hover(fig, e, commit = false) {
  if (!result) return;
  const rect = fig.getBoundingClientRect();
  const t = Math.max(0, Math.min(result.hours * 3600, tOf(e.clientX - rect.left, rect.width)));
  const panel = panels(result.rules).find((p) => p.id === fig.dataset.panel);
  const fmt = panel.fmt ?? compact;
  const tip = $("tip");
  tip.innerHTML = `<b>${fmtH(t)}</b> · ${esc(panel.name)}<br>${reps()
    .map(({ p, run }) => `<span class="dot" style="background:var(--p-${p.id})"></span>${esc(p.name)} ${esc(fmt(panel.read(snapAt(run, t))))}`)
    .join("<br>")}`;
  tip.style.display = "block";
  const x = Math.min(window.innerWidth - tip.offsetWidth - 8, e.clientX + 14);
  tip.style.left = `${x + window.scrollX}px`;
  tip.style.top = `${e.clientY + window.scrollY + 14}px`;
  if (commit || e.buttons) setCursor(Math.round(t / 30) * 30);
}

function setCursor(t) {
  cursor = t;
  $("t").value = t;
  $("tout").textContent = fmtH(t);
  for (const fig of figs) drawChart(fig);
  drawStrip();
  renderNow();
}

function renderNow() {
  const rows = reps().map(({ p, run }) => ({ p, s: snapAt(run, cursor), done: run.finishedAt !== null && run.finishedAt <= cursor }));
  const r = result.rules;
  const line = (label, f) => `<tr><th>${esc(label)}</th>${rows.map((x) => `<td class="n">${f(x)}</td>`).join("")}</tr>`;
  const rate = (v) => `<br><small style="color:var(--mute)">${v > 0 ? `+${compact(v)}/s` : ""}</small>`;
  $("now").innerHTML = `<caption>At ${fmtH(cursor)} of play</caption>
<tr><th></th>${rows.map(({ p }) => `<th class="n"><span class="dot" style="background:var(--p-${p.id})"></span>${esc(p.name)}</th>`).join("")}</tr>
${line("Status", ({ s, done }) => (done ? "Finished" : s.mode === "active" ? "Playing" : s.mode === "away" ? "AFK" : "–"))}
${line("Reconstructions", ({ s }) => `${s.cards}/${r.wisdomCards.length}`)}
${r.geneses.enabled ? line("Civilizations / record", ({ s }) => `${s.civs} / ${compact(s.record)}<small> yrs</small>`) : ""}
${r.epiphany.count > 0 ? line("Epiphanies", ({ s }) => `${s.epiphanies}/${r.epiphany.count}<br><small>×${compact(s.mult)}</small>`) : ""}
${line("Wisdom held", ({ s }) => compact(s.wisdom))}
${line("Knowledge", ({ s }) => compact(s.knowledge) + rate(s.rates.knowledge))}
${line("Reasoning", ({ s }) => `${compact(s.reasoning)}<small>/${compact(s.reasoningMax)}</small>` + rate(s.rates.reasoning))}
${r.currencies.map((c) => line(c.name, ({ s }) => `${compact(s.cur[c.id])}<small> L${s.levels[c.id]}</small>` + rate(s.rates[c.id]))).join("")}
${line("Autos / rooms", ({ s }) => `${s.autos} / ${s.rooms}`)}
${line("Expands / Auto Thinkers", ({ s }) => `${s.expandsBought} / ${s.thinkersBought}`)}
${line("Calendar day", ({ s }) => `${(s.clock / 86400 + 1).toFixed(1)}`)}`;
  for (const p of panels(r)) {
    const el = $(`v-${p.id}`);
    if (el) el.textContent = `at ${fmtH(cursor)}`;
  }
}

function renderFindings() {
  const { analysis, rules } = result;
  $("checks").innerHTML = analysis.checks
    .map((c) => `<li><span class="badge ${c.status}">${c.status === "pass" ? "✓ Pass" : c.status === "warn" ? "! Close" : "✕ Miss"}</span><div><b>${esc(c.guideline)}.</b> ${esc(c.detail)}</div></li>`)
    .join("");
  $("recs").innerHTML =
    analysis.recommendations
      .map(
        (rec, i) => `<li class="${rec.severity}"><b>${esc(rec.title)}</b><p>${esc(rec.why)}</p><p><i>Fix:</i> ${esc(rec.fix)}</p>${
          rec.overrides ? `<button class="ghost" type="button" data-try="${i}">Try it: ${esc(Object.entries(rec.overrides).map(([k, v]) => `${k}=${v}`).join(", "))}</button>` : ""
        }</li>`,
      )
      .join("") || `<li>Nothing stands out.</li>`;
  for (const b of $("recs").querySelectorAll("[data-try]")) {
    b.addEventListener("click", () => {
      const rec = analysis.recommendations[Number(b.dataset.try)];
      const overrides = { ...result.overrides, ...rec.overrides };
      $("scenario").value = "custom";
      renderLevers(overrides);
      run(overrides);
    });
  }
  const ids = PROFILES.map((p) => p.id);
  const names = Object.keys(milestones(result.runsByProfile[ids[0]][0], rules));
  $("miles").innerHTML = `<tr><th>Milestone</th>${PROFILES.map((p) => `<th class="n"><span class="dot" style="background:var(--p-${p.id})"></span>${esc(p.name)}</th>`).join("")}</tr>${names
    .map((name) => {
      const cells = ids.map((id) => {
        const m = analysis.summaries[id].milestones[name];
        if (!m || m.reached === 0) return "–";
        const main = m.median !== null ? fmtH(m.median) : `${Math.round(m.reached * 100)}% reach`;
        return `${main}<br><small style="color:var(--mute)">${m.p10 !== null ? fmtH(m.p10) : ""}–${m.p90 !== null ? fmtH(m.p90) : "…"}</small>`;
      });
      return `<tr><td>${esc(name)}</td>${cells.map((c) => `<td class="n">${c}</td>`).join("")}</tr>`;
    })
    .join("")}`;
  const log = analysis.summaries.regular.cardLog;
  const most = Math.max(1, ...log.map((c) => c.heldBack));
  const curName = (id) => (id === "reasoning" ? "Reasoning" : rules.currencies.find((c) => c.id === id)?.name ?? "–");
  $("cards").innerHTML = `<tr><th class="n">#</th><th>Card</th><th class="n">Bought</th><th>Last met</th><th>Held back</th></tr>${log
    .map(
      (c) => `<tr><td class="n">${c.index}</td><td>${esc(c.skill)}</td><td class="n">${fmtH(c.t)}</td><td>${esc(curName(c.binding))}${c.blockedByMax > 0 ? " <small>(over capacity)</small>" : ""}</td><td style="white-space:nowrap"><span class="bar" style="width:${Math.round((c.heldBack / most) * 90)}px;background:var(--p-regular)"></span>${fmtH(c.heldBack)}</td></tr>`,
    )
    .join("")}`;
  $("profiles").innerHTML = `<div class="profiles">${PROFILES.map((p) => {
    const s = analysis.summaries[p.id];
    return `<div><b><span class="dot" style="background:var(--p-${p.id})"></span>${esc(p.name)}</b><p>${esc(p.about)}</p><p class="note">${s.sessions} sessions over ${s.calendarDays.toFixed(1)} days · ${s.questsDone} quests found, ${s.questsMissed} missed · ${Math.round(s.cardKnowledgeShare * 100)}% of Knowledge from Reconstructions${rules.geneses.enabled ? ` · civilizations last ${Math.round(s.civYearsMedian ?? 0)} years (median), record ${Math.round(s.recordAtEnd).toLocaleString("en")} · ${Math.round(s.catastropheSkillShare * 100)}% of catastrophes paid in skills` : ""}</p></div>`;
  }).join("")}</div>`;
}

function renderAll() {
  $("legend").innerHTML = PROFILES.map((p) => `<span><i class="sw" style="background:var(--p-${p.id})"></i>${esc(p.name)}</span>`).join("") + `<span><i class="sw" style="background:var(--rule)"></i>5h target</span>`;
  buildCharts();
  renderFindings();
  setCursor(cursor);
}

const chartObserver = new ResizeObserver(() => {
  if (!result) return;
  for (const fig of figs) drawChart(fig);
  drawStrip();
});

// --- wiring ----------------------------------------------------------------
$("scenario").innerHTML = Object.entries(SCENARIOS).map(([id, s]) => `<option value="${id}">${esc(s.name)}</option>`).join("");
$("scenario").value = "shipped";
renderLevers({});
$("scenario").addEventListener("change", () => {
  const s = SCENARIOS[$("scenario").value];
  if (s.overrides) {
    renderLevers(s.overrides);
    run(s.overrides);
  }
});
$("levers").addEventListener("change", () => {
  $("scenario").value = "custom";
  renderLevers(readLevers());
});
$("run").addEventListener("click", () => {
  const s = SCENARIOS[$("scenario").value];
  run(s.overrides ?? readLevers());
});
$("copy").addEventListener("click", async () => {
  const text = command(readLevers());
  try {
    await navigator.clipboard.writeText(text);
    $("status").textContent = "Command copied.";
  } catch {
    $("status").textContent = text;
  }
});
$("t").addEventListener("input", () => setCursor(Number($("t").value)));
for (const b of document.querySelectorAll(".modes button")) {
  b.addEventListener("click", () => {
    mode = b.dataset.mode;
    for (const o of document.querySelectorAll(".modes button")) o.setAttribute("aria-pressed", String(o === b));
    for (const fig of figs) drawChart(fig);
  });
}
let playing = null;
$("play").addEventListener("click", () => {
  if (playing) {
    clearInterval(playing);
    playing = null;
    $("play").textContent = "▶";
    return;
  }
  if (cursor >= result.hours * 3600) setCursor(0);
  $("play").textContent = "❚❚";
  playing = setInterval(() => {
    const next = cursor + 120;
    setCursor(Math.min(next, result.hours * 3600));
    if (next >= result.hours * 3600) $("play").click();
  }, 40);
});
run({});
