// How a sensible player answers the Geneses tab's events, for the journey
// model: Yes to an owned Reconstruction; a catastrophe paid in the skill it
// has most to spare, else a Miracle, else Population; and the Gift it
// values most of those offered (a skill first once it runs low).
import {
  CATASTROPHE_SKILL_COST,
  MIRACLE_OPTION,
  catastropheOptions,
  scaled,
} from "../../src/game/civilization.js";

// Gifts, most wanted first.
const GIFT_PRIORITY = [
  "goldenAge",
  "miracle",
  "preservation",
  "plague",
  "famine",
  "disaster",
  "war",
  "boom",
  "allSkills",
  "harvest",
];

// The answer to `civ`'s waiting event, owning the first `owned`
// Reconstructions.
export function chooseAnswer(civ, owned) {
  const event = civ.pendingEvent;
  if (!event) return null;
  if (event.kind === "reconstruction") return event.index < owned;
  if (event.kind === "catastrophe") {
    const options = catastropheOptions(civ, event.id);
    const skills = options
      .filter((o) => o.skill && o.affordable)
      .sort((a, b) => civ.skills[b.skill] - b.amount - (civ.skills[a.skill] - a.amount));
    if (skills.length) return skills[0].id;
    if (options.find((o) => o.id === MIRACLE_OPTION)?.affordable) return MIRACLE_OPTION;
    return "population";
  }
  if (event.kind === "gift") {
    const ranked = [...event.choices].sort((a, b) => rank(civ, a) - rank(civ, b));
    return ranked[0];
  }
  return null;
}

// A skill gift ranks by how little of that skill the civilization holds,
// first of all once it could pay for fewer than two catastrophes.
function rank(civ, id) {
  const held = civ.skills[id];
  if (held !== undefined && held < 2 * scaled(CATASTROPHE_SKILL_COST, civ.era)) return -1 + held / 1e6;
  const index = GIFT_PRIORITY.indexOf(id);
  if (index >= 0) return index;
  return GIFT_PRIORITY.length + (civ.skills[id] ?? 0) / 1e6;
}
