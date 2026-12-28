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

// The board starts COLONY_SIZE cells a side and grows, with the
// Population, to FINAL_COLONY_SIZE (see colonySize), and past that wider
// and a little taller (see fitColonyShape): a growing civilization spreads
// over more of the world. A colony is its cells, row by row, and its
// width: a square's when not given.
export const COLONY_SIZE = 40;
export const FINAL_COLONY_SIZE = 172;

// The board's cells a side `progress` (0 to 1) of the way through the
// eras: growing by the same factor each era, and always even, so a board
// grows by the same number of cells on each side.
export function colonySize(progress = 0) {
  const t = Math.min(1, Math.max(0, progress));
  const raw = COLONY_SIZE * (FINAL_COLONY_SIZE / COLONY_SIZE) ** t;
  return 2 * Math.round(raw / 2);
}

const sizeOf = (cells) => Math.round(Math.sqrt(cells.length));
const widthOf = (cells, width) => width ?? sizeOf(cells);

// How far cell `i` of a board `width` × `height` is from its middle, in
// cells across: a board wider than tall measures its rows' distances
// stretched to match, so what is "as far" makes an ellipse of the board's
// shape.
function reachFrom(i, width, height) {
  const x = i % width;
  const y = (i - x) / width;
  return Math.hypot(
    x - (width - 1) / 2,
    ((y - (height - 1) / 2) * width) / height,
  );
}

// A board holds at most maxCells of its size (Life stays lively only at about a
// third full). A civilization's Population runs from 10 to billions, so
// a small one gets a cell a person, and past where that meets the log curve
// the board follows its order of magnitude: FULL_POPULATION fills it, and
// each tenfold is the same number of cells.
export const FULL_POPULATION = 1e10;
export const FILL = 0.35;
export const maxCells = (size = COLONY_SIZE) => Math.round(size * size * FILL);
export const MAX_CELLS = maxCells(COLONY_SIZE);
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

// How much past the ellipse that holds its target at FILL the director
// lets a colony grow (see stepColony).
const BELONGS_MARGIN = 1.1;

// How full a new colony's blob is.
const SEED_DENSITY = 0.55;

// The cells a civilization with `population` should have on a board
// `size` cells a side: none once it has died out.
export function colonyTarget(population, size = COLONY_SIZE) {
  if (!(population >= 1)) return 0;
  const most = maxCells(size);
  const share = Math.log10(population + 1) / Math.log10(FULL_POPULATION);
  const logCells = Math.round(most * share);
  return Math.max(1, Math.min(most, Math.floor(population), logCells));
}

// The cells shown follow the Population to scale: each cell stands for
// `peoplePerCell` people, so an event that doubles the Population doubles
// the cells and one that halves it halves them. Between events that scale
// drifts back toward colonyTarget's (see relaxPeoplePerCell), with a
// half-life of SCALE_HALF_LIFE seconds of play, so a Population growing
// ×12 an era still fits the board.
export const SCALE_HALF_LIFE = 4;

// The people each cell stands for when the board is at colonyTarget.
export function anchorPeoplePerCell(population, size = COLONY_SIZE) {
  const target = colonyTarget(population, size);
  return target > 0 ? population / target : 1;
}

// `peoplePerCell` after `seconds` more of play, drifting toward the anchor.
export function relaxPeoplePerCell(
  peoplePerCell,
  population,
  size = COLONY_SIZE,
  seconds = 0,
) {
  if (!(population >= 1)) return peoplePerCell;
  const anchor = anchorPeoplePerCell(population, size);
  const share = 1 - 0.5 ** (Math.max(0, seconds) / SCALE_HALF_LIFE);
  return peoplePerCell * (anchor / peoplePerCell) ** share;
}

// The cells shown for `population` at `peoplePerCell`: never more than a
// cell a person or `limit` (what the biggest board holds and still looks
// like Life: see shapeCapacity), and none once it has died out.
export function scaledTarget(population, peoplePerCell, limit = Infinity) {
  if (!(population >= 1)) return 0;
  const most = Math.min(Math.floor(population), limit);
  return Math.max(1, Math.min(most, Math.round(population / peoplePerCell)));
}

// The board's shape follows the cells it shows (see fitColonyShape): the
// colony, about FILL full, should span about COLONY_SPAN of the board each
// way, so a big gain widens it rather than crowding it, and a loss narrows
// it again. It is square, from MIN_COLONY_SIZE to FINAL_COLONY_SIZE cells
// a side, then grows toward the widest and tallest the page allows (given
// in cells), wider and taller together.
export const COLONY_SPAN = 0.8;
export const MIN_COLONY_SIZE = COLONY_SIZE;
// It widens as soon as it is too small, by FIT_MARGIN more than needed,
// and narrows only once it is SHRINK_BELOW too big (by area), so the board
// does not flicker with each year's harvest.
const FIT_MARGIN = 1.1;
const SHRINK_BELOW = 0.5;

const even = (raw) => 2 * Math.ceil(raw / 2);

// The live cells a board `width` × `height` holds at FILL within its
// COLONY_SPAN: more would crowd it to the edges and stop looking like Life.
export function shapeCapacity(width, height) {
  return Math.round(
    FILL * Math.PI * ((width * COLONY_SPAN) / 2) * ((height * COLONY_SPAN) / 2),
  );
}

// The board { width, height } for `target` live cells, no bigger than
// `most` { width, height } (at least FINAL_COLONY_SIZE square).
export function fitColonyShape(target, most = {}) {
  const radius = Math.sqrt(Math.max(0, target) / (FILL * Math.PI));
  const side = Math.max(MIN_COLONY_SIZE, even((2 * radius) / COLONY_SPAN));
  if (side <= FINAL_COLONY_SIZE) return { width: side, height: side };
  const maxWidth = Math.max(FINAL_COLONY_SIZE, most.width ?? FINAL_COLONY_SIZE);
  const maxHeight = Math.max(
    FINAL_COLONY_SIZE,
    most.height ?? FINAL_COLONY_SIZE,
  );
  // Wider and taller together, `t` of the way to the most: the t whose
  // area is side².
  const grow = (t) => ({
    width: FINAL_COLONY_SIZE + t * (maxWidth - FINAL_COLONY_SIZE),
    height: FINAL_COLONY_SIZE + t * (maxHeight - FINAL_COLONY_SIZE),
  });
  let low = 0;
  let high = 1;
  for (let k = 0; k < 30; k++) {
    const mid = (low + high) / 2;
    const { width, height } = grow(mid);
    if (width * height < side * side) low = mid;
    else high = mid;
  }
  const { width, height } = grow(high);
  return {
    width: Math.min(even(width), 2 * Math.floor(maxWidth / 2)),
    height: Math.min(even(height), 2 * Math.floor(maxHeight / 2)),
  };
}

// The shape a board { width, height } should become to show `target`
// cells: bigger at once if it is too small, smaller only if far too big.
export function nextColonyShape(shape, target, most = {}) {
  const needed = fitColonyShape(target, most);
  const area = needed.width * needed.height;
  const now = shape.width * shape.height;
  const tooSmall = needed.width > shape.width || needed.height > shape.height;
  if (tooSmall || area < now * SHRINK_BELOW) {
    return fitColonyShape(target * FIT_MARGIN * FIT_MARGIN, most);
  }
  return shape;
}

// `cells` (`fromWidth` wide) on a board `width` × `height`, in its middle:
// a bigger board around it, or one cut from its middle, or both.
export function resizeColony(cells, width, height = width, fromWidth) {
  const fromW = widthOf(cells, fromWidth);
  const fromH = cells.length / fromW;
  if (width === fromW && height === fromH) return cells;
  const next = new Uint8Array(width * height);
  const offX = Math.floor((width - fromW) / 2);
  const offY = Math.floor((height - fromH) / 2);
  for (let y = 0; y < height; y++) {
    const fy = y - offY;
    if (fy < 0 || fy >= fromH) continue;
    const x0 = Math.max(0, offX);
    const x1 = Math.min(width, fromW + offX);
    if (x1 <= x0) continue;
    const start = fy * fromW + (x0 - offX);
    next.set(cells.subarray(start, start + (x1 - x0)), y * width + x0);
  }
  return next;
}

// `cells` (a square) on a bigger square board `size` cells a side, in its
// middle.
export function growColony(cells, size) {
  if (size <= sizeOf(cells)) return cells;
  return resizeColony(cells, size, size);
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
function neighbours(cells, i, kinds, size) {
  const x = i % size;
  const y = (i - x) / size;
  const rows = cells.length / size;
  let n = 0;
  for (let dy = -1; dy <= 1; dy++) {
    const ny = y + dy;
    if (ny < 0 || ny >= rows) continue;
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      if (nx < 0 || nx >= size) continue;
      const kind = cells[ny * size + nx];
      if (kind) kinds[n++] = kind;
    }
  }
  return n;
}

// How many live neighbours cell `i` has (neighbours without their kinds,
// which is most of what a step asks, and much quicker).
function countAt(cells, i, size) {
  const x = i % size;
  const up = i >= size;
  const down = i < cells.length - size;
  let n = 0;
  if (x > 0) {
    if (cells[i - 1]) n++;
    if (up && cells[i - size - 1]) n++;
    if (down && cells[i + size - 1]) n++;
  }
  if (x < size - 1) {
    if (cells[i + 1]) n++;
    if (up && cells[i - size + 1]) n++;
    if (down && cells[i + size + 1]) n++;
  }
  if (up && cells[i - size]) n++;
  if (down && cells[i + size]) n++;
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

// Up to `count` of the first of `lists`, picked at random, then of the
// next if it runs short, and so on (a partial shuffle: only as many as are
// taken).
function pickSome(lists, count, random) {
  const picked = [];
  for (const list of lists) {
    for (let k = 0; k < list.length && picked.length < count; k++) {
      const j = k + Math.floor(random() * (list.length - k));
      [list[k], list[j]] = [list[j], list[k]];
      picked.push(list[k]);
    }
  }
  return picked;
}

// A new colony of `target` cells on a board `size` cells a side: a ragged
// blob in the middle, cut into wedges of each kind in proportion to
// `weights` (one per kind), so the kinds start out as neighbouring
// territories.
export function seedColony(
  weights,
  target,
  random = Math.random,
  size = COLONY_SIZE,
  height = size,
) {
  const CELLS = size * height;
  const cells = new Uint8Array(CELLS);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const turn = random() * Math.PI * 2;
  const centre = (size - 1) / 2;
  const middle = (height - 1) / 2;
  const kindAt = (x, y) => {
    if (total <= 0) return 1;
    const angle =
      (Math.atan2(y - middle, x - centre) + turn + Math.PI * 4) % (Math.PI * 2);
    let share = (angle / (Math.PI * 2)) * total;
    for (let i = 0; i < weights.length; i++) {
      if (share < weights[i]) return i + 1;
      share -= weights[i];
    }
    return weights.length;
  };
  const order = [];
  for (let i = 0; i < CELLS; i++) {
    order.push([reachFrom(i, size, height) + random() * 3, i]);
  }
  order.sort((a, b) => a[0] - b[0]);
  let placed = 0;
  for (const [, i] of order) {
    if (placed >= target) break;
    if (random() >= SEED_DENSITY) continue;
    const x = i % size;
    cells[i] = kindAt(x, (i - x) / size);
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
export function stepColony(
  cells,
  target,
  weights,
  random = Math.random,
  width,
) {
  const size = widthOf(cells, width);
  const CELLS = cells.length;
  const kinds = new Uint8Array(8);
  const counts = new Uint8Array(CELLS);
  const next = new Uint8Array(CELLS);

  // 1. Life, with each birth taking one of its parents' kinds, leaning
  // toward those the colony has too few of so it keeps the player's mix.
  const lifeLean = kindLean(cells, weights);
  let live = 0;
  for (let i = 0; i < CELLS; i++) {
    const n = countAt(cells, i, size);
    if (cells[i]) {
      if (n === 2 || n === 3) next[i] = cells[i];
    } else if (n === 3) {
      neighbours(cells, i, kinds, size);
      next[i] = inheritedKind(kinds, 3, lifeLean, random);
    }
    if (next[i]) live++;
  }
  if (live === 0) {
    return target > 0
      ? seedColony(weights, Math.min(target, 12), random, size, CELLS / size)
      : next;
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

  for (let i = 0; i < CELLS; i++) counts[i] = countAt(next, i, size);
  // Where the colony belongs: the ellipse of the board's shape that holds
  // `target` at FILL, with a little room. The director keeps to it, so the
  // colony takes the board's shape rather than growing round into its
  // edges.
  const height = CELLS / size;
  const belongs =
    Math.sqrt((Math.max(1, target) * size) / (FILL * Math.PI * height)) *
    BELONGS_MARGIN;
  const inside = (i) => reachFrom(i, size, height) < belongs;
  if (gap > 0) {
    // Births on the colony's edge within where it belongs, where it is
    // sparse first (so it spreads to fill the board's shape rather than
    // thickening where it is), then anywhere in it; cells one neighbour
    // short before any with a live neighbour; past where it belongs only
    // if those run out.
    const crowding = crowdingOf(next, size);
    const lists = [[], [], [], [], []];
    for (let i = 0; i < CELLS; i++) {
      if (next[i] || counts[i] === 0) continue;
      if (!inside(i)) {
        lists[4].push(i);
        continue;
      }
      const x = i % size;
      const sparse = crowding(x, (i - x) / size) < FILL;
      lists[(sparse ? 0 : 2) + (counts[i] === 2 ? 0 : 1)].push(i);
    }
    const chosen = pickSome(lists, change, random);
    // Each birth leans as Life's do; now and then it is any kind, so one
    // that has died out can come back.
    const lean = kindLean(next, weights);
    for (const i of chosen) {
      const n = neighbours(next, i, kinds, size);
      next[i] =
        n === 0 || random() < RETURN_CHANCE
          ? pickKind(lean, random)
          : inheritedKind(kinds, n, lean, random);
    }
  } else {
    // Deaths beyond where the colony belongs first, then among the crowded
    // and the alone, then anyone.
    const strays = [];
    const doomed = [];
    const rest = [];
    for (let i = 0; i < CELLS; i++) {
      if (!next[i]) continue;
      if (!inside(i)) strays.push(i);
      else if (counts[i] >= 4 || counts[i] <= 1) doomed.push(i);
      else rest.push(i);
    }
    const chosen = pickSome([strays, doomed, rest], change, random);
    for (const i of chosen) next[i] = 0;
  }
  return next;
}

// `cells` cut at once to `target` live cells, as when a catastrophe or a
// missed Reconstruction takes people: those farthest from the middle of
// the board die first (with a little randomness, so the edge stays
// ragged), leaving the survivors gathered in the middle.
export function cullColony(cells, target, random = Math.random, width) {
  const size = widthOf(cells, width);
  const height = cells.length / size;
  const live = [];
  for (let i = 0; i < cells.length; i++) {
    if (!cells[i]) continue;
    live.push([reachFrom(i, size, height) + random() * 3, i]);
  }
  if (live.length <= target) return cells;
  live.sort((a, b) => a[0] - b[0]);
  const next = new Uint8Array(cells);
  for (let k = Math.max(0, target); k < live.length; k++) next[live[k][1]] = 0;
  return next;
}

// The colony spread out (on a win) from `from` to `to` cells from the
// middle of the board: the empty cells in that ring come alive at
// `density`, each a kind leaning toward those the colony has too few of
// (see kindLean), for Life to take on from there. With `holes`, empty
// patches within `from` (under HOLE of `density` alive around them) fill
// in too: once, as the finale starts, so no part of the colony starts bare.
// Not every turn, or the thinning Life does would be refilled into soup.
const HOLE = 0.25;

export function spreadColony(
  cells,
  from,
  to,
  weights,
  random = Math.random,
  density = FILL,
  holes = false,
) {
  const size = sizeOf(cells);
  const centre = (size - 1) / 2;
  const next = new Uint8Array(cells);
  const lean = kindLean(cells, weights);
  const crowding = holes ? crowdingOf(cells, size) : null;
  for (let i = 0; i < cells.length; i++) {
    if (next[i]) continue;
    const x = i % size;
    const y = (i - x) / size;
    const distance = Math.hypot(x - centre, y - centre);
    if (distance >= to) continue;
    const reach = distance + random() * 3;
    if (reach >= to) continue;
    if (reach < from && (!holes || crowding(x, y) >= density * HOLE)) {
      continue;
    }
    if (random() < density) next[i] = pickKind(lean, random);
  }
  return next;
}

// How far around a cell bloomColony (and the director's births) judge how
// crowded it is: a square BLOOM_WINDOW cells either side.
const BLOOM_WINDOW = 3;

// How crowded the square around each cell of `cells` (`size` wide) is: a
// function of (x, y) giving the share of it alive, from a summed-area
// table.
function crowdingOf(cells, size) {
  const height = cells.length / size;
  const sums = new Int32Array((size + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < size; x++) {
      row += cells[y * size + x] ? 1 : 0;
      sums[(y + 1) * (size + 1) + x + 1] = sums[y * (size + 1) + x + 1] + row;
    }
  }
  return (x, y) => {
    const x0 = Math.max(0, x - BLOOM_WINDOW);
    const y0 = Math.max(0, y - BLOOM_WINDOW);
    const x1 = Math.min(size, x + BLOOM_WINDOW + 1);
    const y1 = Math.min(height, y + BLOOM_WINDOW + 1);
    const live =
      sums[y1 * (size + 1) + x1] -
      sums[y0 * (size + 1) + x1] -
      sums[y1 * (size + 1) + x0] +
      sums[y0 * (size + 1) + x0];
    return live / ((x1 - x0) * (y1 - y0));
  };
}

// `cells` grown at once to `target` live cells, as when a Reconstruction
// doubles the Population. The newcomers settle across the whole disc the
// bigger colony should fill (at about FILL), more of them where it is
// sparse and none where it is already as crowded as FILL: they fill the
// colony's gaps as well as widen it, the way it would have grown.
export function bloomColony(
  cells,
  target,
  weights,
  random = Math.random,
  width,
) {
  const gap = target - liveCount(cells);
  if (gap <= 0) return cells;
  const size = widthOf(cells, width);
  const height = cells.length / size;

  const crowding = crowdingOf(cells, size);

  // The ellipse (the board's shape) the colony should fill at FILL, its
  // `radius` across, widened until it has room enough for everyone (or the
  // board runs out).
  let radius = Math.sqrt((target * size) / (FILL * Math.PI * height));
  let picked = [];
  for (let tries = 0; tries < 6; tries++) {
    // Each open cell in the disc gets a random key, weighted by how short
    // of FILL its neighbourhood is (Efraimidis–Spirakis): the `gap` with
    // the highest keys are a weighted pick without repeats.
    const open = [];
    for (let i = 0; i < cells.length; i++) {
      if (cells[i]) continue;
      const x = i % size;
      const y = (i - x) / size;
      // A ragged edge rather than a perfect circle.
      const reach = reachFrom(i, size, height) + random() * 3;
      if (reach >= radius) continue;
      const room = FILL - crowding(x, y);
      if (room <= 0) continue;
      open.push([random() ** (1 / room), i]);
    }
    open.sort((p, q) => q[0] - p[0]);
    picked = open.slice(0, gap);
    if (picked.length >= gap || radius > size) break;
    radius *= 1.15;
  }

  const next = new Uint8Array(cells);
  const lean = kindLean(cells, weights);
  for (const [, i] of picked) next[i] = pickKind(lean, random);
  return next;
}
