// The journey model's entry, shared by the command line (./cli.js) and the
// visual tool (./page/): plays each profile with a handful of seeds under the
// game's rules (with any lever overrides) and analyzes the runs.

import { rollCategoryChoices } from "../../src/game/categoryChoices.js";
import { randomQuestReward } from "../../src/game/quests.js";
import {
  advanceYear,
  resolveEvent,
  startCivilization,
} from "../../src/game/civilization.js";
import { chooseAnswer } from "./genesisPolicy.js";
import { defaultRules, withOverrides } from "./rules.js";
import { PROFILES } from "./profiles.js";
import { simulate } from "./engine.js";
import { analyze } from "./analyze.js";

export const deps = {
  rollCategoryChoices,
  randomQuestReward,
  startCivilization,
  advanceYear,
  resolveEvent,
  chooseAnswer,
};
export { defaultRules, withOverrides, PROFILES, simulate, analyze };

export function runJourney({
  overrides = {},
  profiles = PROFILES,
  players = 9,
  hours = 12,
  snapshotEvery = 15,
} = {}) {
  const rules = withOverrides(defaultRules(), overrides);
  const runsByProfile = {};
  for (const profile of profiles) {
    runsByProfile[profile.id] = Array.from({ length: players }, (_, i) =>
      simulate(rules, profile, deps, { seed: i + 1, maxHours: hours, snapshotEvery }),
    );
  }
  return { rules, runsByProfile, analysis: analyze(rules, runsByProfile) };
}
