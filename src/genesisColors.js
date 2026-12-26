import { GENESIS_SKILLS } from "./game/civilization.js";

// Each kind of square on the Geneses board: unassigned skills in the game's
// light border gray, then each skill halfway between its currency's Rooms
// highlight (CURRENCIES' color) and that color darkened as the currency
// underlines are (.currency-underline in App.css), soft but still clear on
// white.
const SKILL_COLORS = {
  unassigned: [162, 169, 177], // #a2a9b1
  collaboration: [196, 165, 234], // Culture, #c4a5ea
  navigation: [159, 192, 228], // Geography, #9fc0e4
  oralTradition: [222, 188, 152], // H&S, #debc98
  science: [135, 218, 184], // STEM, #87dab8
};

// By the number that stands for each kind: unassigned 0, then each skill in
// GENESIS_SKILLS order.
export const KIND_COLORS = [
  SKILL_COLORS.unassigned,
  ...GENESIS_SKILLS.map(({ id }) => SKILL_COLORS[id]),
];
