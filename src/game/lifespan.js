// How long a civilization on the Geneses tab lasts: a hard limit from the
// share of Reconstructions owned, cut by how far the roles the player hands
// out are from an ideal split rolled once a game.

// The roles a civilization's people can be given, each paid for in one
// currency. Anyone not given one is a commoner.
export const GENESIS_ROLES = [
  { id: "artists", name: "Artists", currency: "culture" },
  { id: "diplomats", name: "Diplomats", currency: "geography" },
  { id: "anthropologists", name: "Anthropologists", currency: "history" },
  { id: "scientists", name: "Scientists", currency: "stem" },
];

// Every kind of person, by the number that stands for it in colorTurns:
// commoners are 0, then each role in GENESIS_ROLES order.
export const PEOPLE = ["commoners", ...GENESIS_ROLES.map(({ id }) => id)];

// How many people each civilization starts with, shared among the roles;
// the rest are commoners.
export const GENESIS_BUDGET = 10;

// A civilization that lasts this long wins the game.
export const WIN_YEARS = 4000;

// --- How long a civilization lasts -----------------------------------------

// The ideal number of each role, rolled once a game: every role at least 1,
// GENESIS_BUDGET in all, no commoners. Every such split is equally likely
// (6 spare people among 4 roles: 84 splits).
export function rollIdealRoles(random = Math.random) {
  const spare = GENESIS_BUDGET - GENESIS_ROLES.length;
  // Stars and bars: choose where the 3 bars go among spare + 3 places.
  const places = spare + GENESIS_ROLES.length - 1;
  const bars = [];
  while (bars.length < GENESIS_ROLES.length - 1) {
    const place = Math.floor(random() * places);
    if (!bars.includes(place)) bars.push(place);
  }
  bars.sort((a, b) => a - b);
  const edges = [-1, ...bars, places];
  return Object.fromEntries(
    // The spare people between two bars, plus the 1 every role has.
    GENESIS_ROLES.map(({ id }, index) => [id, edges[index + 1] - edges[index]]),
  );
}

export function isIdealRoles(value) {
  if (!value || typeof value !== "object") return false;
  let total = 0;
  for (const { id } of GENESIS_ROLES) {
    if (!Number.isInteger(value[id]) || value[id] < 1) return false;
    total += value[id];
  }
  return total === GENESIS_BUDGET;
}

// The hard limit Reconstructions put on a civilization's length, from the
// share of them owned (0 to 1): 10 years at 10%, doubling every further
// 10% (20 at 20%, 40 at 30%, ... 5,120 at 100%), and between those
// thresholds rising smoothly, so every Reconstruction bought raises it.
// 5 years with none.
export function reconstructionCap(owned, total) {
  const share = total > 0 ? Math.min(1, Math.max(0, owned / total)) : 0;
  return 5 * 2 ** (10 * share);
}

// How many people would have to change role (commoners included) for
// `roles` to match `ideal`: half the total difference, counting commoners,
// whom the ideal has none of. 0 is a perfect match; GENESIS_BUDGET - 1 is
// as far off as a civilization with anyone in a role can be.
export function misplacedPeople(roles, ideal) {
  let difference = 0;
  let given = 0;
  for (const { id } of GENESIS_ROLES) {
    const count = roles[id] ?? 0;
    given += count;
    difference += Math.abs(count - ideal[id]);
  }
  difference += GENESIS_BUDGET - given; // commoners, against an ideal of 0
  return difference / 2;
}

// The most a poor split of roles takes off a civilization's length.
export const MAX_ROLE_PENALTY = 0.8;

// The share of the Reconstructions limit a civilization reaches: 1 for the
// ideal split, losing an equal step for each misplaced person, down to
// 1 - MAX_ROLE_PENALTY (0.2) at the farthest split possible. A civilization
// of only commoners (no roles given) gets that 0.2 too.
export function roleFactor(roles, ideal) {
  const off = misplacedPeople(roles, ideal) / (GENESIS_BUDGET - 1);
  return 1 - MAX_ROLE_PENALTY * Math.min(1, off);
}

// How many years a civilization lasts: the Reconstructions limit, cut by
// how far `roles` is from `ideal`; at least 1, and WIN_YEARS at most (a
// win).
export function civilizationYears({ owned, total, roles, ideal }) {
  const years = Math.round(
    reconstructionCap(owned, total) * roleFactor(roles, ideal),
  );
  return Math.min(WIN_YEARS, Math.max(1, years));
}

// --- What a civilization costs and earns ------------------------------------

// Each person given a role costs ROLE_PRICE of that role's currency,
// whatever the limit.
export const ROLE_PRICE = 10;

export function genesisRolePrice() {
  return ROLE_PRICE;
}

// What `roles` (people per role id) costs, by currency id.
export function genesisCost(roles) {
  const each = genesisRolePrice();
  const cost = {};
  for (const { id, currency } of GENESIS_ROLES) {
    const people = roles?.[id] ?? 0;
    if (people > 0) cost[currency] = (cost[currency] ?? 0) + people * each;
  }
  return cost;
}

// Wisdom a civilization earns: one for each year it lasts, record or not.
export const WISDOM_PER_YEAR = 1;

export function genesisWisdom(years) {
  return Math.max(0, years) * WISDOM_PER_YEAR;
}
