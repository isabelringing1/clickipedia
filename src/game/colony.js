// The living colony drawn behind a civilization on the Geneses tab: Conway's
// Game of Life, with each cell one kind of person (a skill's color), steered
// by a "director" so the number of live cells follows the civilization's
// Population (see colonyTarget).
//
// Each step:
// 1. Life plays one turn (B3/S23, cells past the edge always dead). A cell
//    born takes the kind most of its three parents have (any of the three
//    when they all differ), so the kinds grow into territories that push
//    against each other, merge and break apart.
// 2. If the live cells are more than TOLERANCE away from the target (any
//    gap at all up to EXACT_CELLS), the
//    director closes CORRECTION of the gap (and at least enough to be back
//    within TOLERANCE), only where Life nearly did the same: a birth on an
//    empty cell with 2 live neighbours (one short of being born), or a
//    death of a cell that is crowded (4+) or alone (0–1).
//    Its births lean toward the kinds the colony has too few of, for the
//    skills given out, so the mix of colors stays near the player's.
//    Close to the target Life plays untouched, so the colony still ebbs,
//    flows and fractures by itself.

export const COLONY_SIZE = 40;
const CELLS = COLONY_SIZE * COLONY_SIZE;

// The board holds at most MAX_CELLS (Life stays lively only at about a
// third full). A civilization's Population runs from 10 to billions, so
// a small one gets a cell a person, and past where that meets the log curve
// the board follows its order of magnitude: FULL_POPULATION fills it, and
// each tenfold is the same number of cells.
export const FULL_POPULATION = 1e10;
export const MAX_CELLS = Math.round(CELLS * 0.35);
// Up to this many cells the director keeps the count exact, so a cell a
// person reads true (it is about where the two curves meet).
export const EXACT_CELLS = 120;

// How far the live cells may stray from the target (a share of it, and at
// least MIN_TOLERANCE cells) before the director steps in, and how much of
// the rest of the gap it closes each step.
export const TOLERANCE = 0.12;
export const MIN_TOLERANCE = 1;
export const CORRECTION = 0.3;

// The chance a birth the director adds is any kind (leaning toward the
// scarce ones) rather than one of its neighbours'.
const RETURN_CHANCE = 0.05;

// How full a new colony's blob is.
const SEED_DENSITY = 0.55;

// The cells a civilization with `population` should have: none once it
// has died out.
export function colonyTarget(population) {
  if (!(population >= 1)) return 0;
  const share = Math.log10(population + 1) / Math.log10(FULL_POPULATION);
  const logCells = Math.round(MAX_CELLS * share);
  return Math.max(1, Math.min(MAX_CELLS, Math.floor(population), logCells));
}

// A kind (1 to weights.length) picked in proportion to `weights`.
function pickKind(weights, random) {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (total <= 0) return 1;
  let roll = random() * total;
  for (let i = 0; i < weights.length; i++) {
    if (roll < weights[i]) return i + 1;
    roll -= weights[i];
  }
  return weights.length;
}

// The live neighbours of cell `i` in `cells`: how many, and their kinds
// (written into `kinds`, which needs room for 8).
function neighbours(cells, i, kinds) {
  const x = i % COLONY_SIZE;
  const y = (i - x) / COLONY_SIZE;
  let n = 0;
  for (let dy = -1; dy <= 1; dy++) {
    const ny = y + dy;
    if (ny < 0 || ny >= COLONY_SIZE) continue;
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      if (nx < 0 || nx >= COLONY_SIZE) continue;
      const kind = cells[ny * COLONY_SIZE + nx];
      if (kind) kinds[n++] = kind;
    }
  }
  return n;
}

// How much each kind should be favoured where it is born: its share of
// the skills given out (`weights`) over how many cells of it `cells` has.
function kindLean(cells, weights) {
  const have = new Array(weights.length).fill(0);
  for (let i = 0; i < cells.length; i++) if (cells[i]) have[cells[i] - 1]++;
  return weights.map((weight, k) => weight / (have[k] + 1));
}

// A newborn's kind: one of its `n` parents' (the first n of `kinds`), in
// proportion to how many parents have it, times its `lean`.
function inheritedKind(kinds, n, lean, random) {
  const odds = lean.map((weight, k) => {
    let count = 0;
    for (let b = 0; b < n; b++) if (kinds[b] === k + 1) count++;
    return weight * count;
  });
  // A parent whose kind has no weight (none were given out) still passes
  // it on.
  return odds.some((odd) => odd > 0)
    ? pickKind(odds, random)
    : kinds[Math.floor(random() * n)];
}

function shuffle(list, random) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// A new colony of `target` cells: a ragged blob in the middle, cut into
// wedges of each kind in proportion to `weights` (one per kind), so the
// kinds start out as neighbouring territories.
export function seedColony(weights, target, random = Math.random) {
  const cells = new Uint8Array(CELLS);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const turn = random() * Math.PI * 2;
  const centre = (COLONY_SIZE - 1) / 2;
  const kindAt = (x, y) => {
    if (total <= 0) return 1;
    const angle =
      (Math.atan2(y - centre, x - centre) + turn + Math.PI * 4) % (Math.PI * 2);
    let share = (angle / (Math.PI * 2)) * total;
    for (let i = 0; i < weights.length; i++) {
      if (share < weights[i]) return i + 1;
      share -= weights[i];
    }
    return weights.length;
  };
  const order = [];
  for (let i = 0; i < CELLS; i++) {
    const x = i % COLONY_SIZE;
    const y = (i - x) / COLONY_SIZE;
    order.push([Math.hypot(x - centre, y - centre) + random() * 3, i]);
  }
  order.sort((a, b) => a[0] - b[0]);
  let placed = 0;
  for (const [, i] of order) {
    if (placed >= target) break;
    if (random() >= SEED_DENSITY) continue;
    const x = i % COLONY_SIZE;
    cells[i] = kindAt(x, (i - x) / COLONY_SIZE);
    placed++;
  }
  return cells;
}

export function liveCount(cells) {
  let count = 0;
  for (let i = 0; i < cells.length; i++) if (cells[i]) count++;
  return count;
}

// The colony one step on, steered toward `target` live cells. `weights`
// gives a colony that has died out (with a target above 0) a new seed.
export function stepColony(cells, target, weights, random = Math.random) {
  const kinds = new Uint8Array(8);
  const counts = new Uint8Array(CELLS);
  const next = new Uint8Array(CELLS);

  // 1. Life, with each birth taking one of its parents' kinds, leaning
  // toward those the colony has too few of so it keeps the player's mix.
  const lifeLean = kindLean(cells, weights);
  let live = 0;
  for (let i = 0; i < CELLS; i++) {
    const n = neighbours(cells, i, kinds);
    if (cells[i]) {
      if (n === 2 || n === 3) next[i] = cells[i];
    } else if (n === 3) {
      next[i] = inheritedKind(kinds, 3, lifeLean, random);
    }
    if (next[i]) live++;
  }
  if (live === 0) {
    return target > 0 ? seedColony(weights, Math.min(target, 12), random) : next;
  }

  // 2. The director, only once the colony strays too far.
  const tolerance =
    target <= EXACT_CELLS ? 0 : Math.max(MIN_TOLERANCE, target * TOLERANCE);
  const gap = target - live;
  if (Math.abs(gap) <= tolerance && target > 0) return next;
  // When the civilization has died, the colony drains away completely.
  // Otherwise it closes CORRECTION of the gap, and always at least enough
  // to be back within the tolerance, so the cells shown stay true to the
  // Population.
  const change =
    target === 0
      ? Math.max(1, Math.ceil(live * CORRECTION))
      : Math.max(
          Math.ceil(Math.abs(gap) * CORRECTION),
          Math.ceil(Math.abs(gap) - tolerance),
        );
  if (change <= 0) return next;

  for (let i = 0; i < CELLS; i++) counts[i] = neighbours(next, i, kinds);
  if (gap > 0) {
    // Births on the colony's edge: cells one neighbour short first, then
    // any with a live neighbour.
    const near = [];
    const edge = [];
    for (let i = 0; i < CELLS; i++) {
      if (next[i]) continue;
      if (counts[i] === 2) near.push(i);
      else if (counts[i] >= 1) edge.push(i);
    }
    const chosen = [...shuffle(near, random), ...shuffle(edge, random)].slice(
      0,
      change,
    );
    // Each birth leans as Life's do; now and then it is any kind, so one
    // that has died out can come back.
    const lean = kindLean(next, weights);
    for (const i of chosen) {
      const n = neighbours(next, i, kinds);
      next[i] =
        n === 0 || random() < RETURN_CHANCE
          ? pickKind(lean, random)
          : inheritedKind(kinds, n, lean, random);
    }
  } else {
    // Deaths among the crowded and the alone first, then anyone.
    const doomed = [];
    const rest = [];
    for (let i = 0; i < CELLS; i++) {
      if (!next[i]) continue;
      if (counts[i] >= 4 || counts[i] <= 1) doomed.push(i);
      else rest.push(i);
    }
    const chosen = [...shuffle(doomed, random), ...shuffle(rest, random)].slice(
      0,
      change,
    );
    for (const i of chosen) next[i] = 0;
  }
  return next;
}
