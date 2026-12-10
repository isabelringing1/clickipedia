// `npm run journey -- [--players=<n>] [--hours=<n>] [--profile=hardcore,regular,casual] [<lever>=<value> …]`
// plays the modeled players through the economy, prints the report and
// writes tools/journey/out/report.md and report.json. A lever is a path in
// ./rules.js's rules, e.g. `effort.max.mult=3` or `vital.boost=0.1`; its
// value is read as JSON (numbers, true/false, "strings").

import { mkdirSync, writeFileSync } from "node:fs";
import process from "node:process";
import { PROFILES, runJourney } from "./journey.js";
import { fmtH, milestones } from "./analyze.js";

const options = { players: 9, hours: 12, overrides: {}, profiles: PROFILES };
for (const arg of process.argv.slice(2)) {
  const flag = /^--(players|hours|profile|out)=(.+)$/.exec(arg);
  if (flag) {
    if (flag[1] === "profile") {
      options.profiles = flag[2].split(",").map((id) => {
        const p = PROFILES.find((x) => x.id === id);
        if (!p) throw new Error(`journey: no profile ${id} (${PROFILES.map((x) => x.id).join(", ")})`);
        return p;
      });
    } else if (flag[1] === "out") options.out = flag[2];
    else options[flag[1]] = Number(flag[2]);
    continue;
  }
  const lever = /^([a-zA-Z0-9_.]+)=(.+)$/.exec(arg);
  if (!lever) throw new Error(`journey: ${arg} → give --players=, --hours=, --profile= or <lever>=<value>`);
  let value;
  try {
    value = JSON.parse(lever[2]);
  } catch {
    value = lever[2];
  }
  options.overrides[lever[1]] = value;
}

const started = Date.now();
const { rules, runsByProfile, analysis } = runJourney(options);
const ids = Object.keys(runsByProfile);
const lines = [];
const say = (line = "") => lines.push(line);

say(`# Clickipedia journey`);
say();
say(`${options.players} players per profile, up to ${options.hours}h of open play each${Object.keys(options.overrides).length ? `, levers: ${Object.entries(options.overrides).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(" ")}` : ""}.`);
say();
say(`## Guidelines`);
say();
for (const c of analysis.checks) say(`- **${c.status.toUpperCase()}** ${c.guideline}: ${c.detail}`);
say();
say(`## Milestones (median played time; p10–p90)`);
say();
say(`| Milestone | ${ids.join(" | ")} |`);
say(`|---|${ids.map(() => "---").join("|")}|`);
const names = Object.keys(milestones(runsByProfile[ids[0]][0], rules));
for (const name of names) {
  const cells = ids.map((id) => {
    const m = analysis.summaries[id].milestones[name];
    if (!m || m.reached === 0) return "–";
    const range = m.p10 !== null ? ` (${fmtH(m.p10)}–${m.p90 !== null ? fmtH(m.p90) : "…"})` : "";
    return `${m.median !== null ? fmtH(m.median) : `${Math.round(m.reached * 100)}% reach`}${range}`;
  });
  say(`| ${name} | ${cells.join(" | ")} |`);
}
say();
say(`## Players`);
say();
for (const id of ids) {
  const s = analysis.summaries[id];
  const r = s.rep;
  say(`- **${id}**: ${s.cardsAt5} cards and ${s.vitalsAt5} Vital Articles at 5h; ${s.cardsAtEnd} cards, ${s.vitalsAtEnd} Vital Articles at the end; ${s.sessions} sessions over ${s.calendarDays.toFixed(1)} days. Ends with ${r.final.autos} Autos in ${r.final.rooms} rooms, levels ${JSON.stringify(r.final.levels)}, ${r.final.effortMaxBought} Max Effort and ${r.final.effortGainBought} Effort Gain upgrades. Quests: ${s.questsDone} found, ${s.questsMissed} missed, ${Math.round(s.questShare * 100)}% of Knowledge.`);
}
say();
say(`## Recommendations`);
say();
for (const rec of analysis.recommendations) {
  say(`- **[${rec.severity}] ${rec.title}.** ${rec.why} *Fix:* ${rec.fix}${rec.overrides ? ` Try: \`${Object.entries(rec.overrides).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(" ")}\`` : ""}`);
}
say();
say(`## Wisdom cards, regular player (what held each back)`);
say();
const reg = analysis.summaries.regular ?? analysis.summaries[ids[0]];
say(reg.cardLog.map((c) => `${c.index}. ${c.skill} ${fmtH(c.t)} (${c.binding ?? "–"} +${fmtH(c.heldBack)})`).join(" · "));
say();
say(`(${((Date.now() - started) / 1000).toFixed(1)}s)`);

const markdown = lines.join("\n");
process.stdout.write(markdown + "\n");
const dir = (options.out ?? "tools/journey/out").replace(/\/$/, "");
mkdirSync(dir, { recursive: true });
writeFileSync(`${dir}/report.md`, markdown);
writeFileSync(
  `${dir}/report.json`,
  JSON.stringify(
    {
      overrides: options.overrides,
      checks: analysis.checks,
      recommendations: analysis.recommendations,
      summaries: Object.fromEntries(
        Object.entries(analysis.summaries).map(([id, s]) => {
          const { rep, ...rest } = s;
          return [id, { ...rest, final: rep.final, events: rep.events }];
        }),
      ),
    },
    null,
    1,
  ),
);
process.stdout.write(`\njourney: ${dir}/report.md\n`);
