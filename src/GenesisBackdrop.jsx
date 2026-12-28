import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ERAS,
  GENESIS_SKILLS,
  POPULATION_SCALE_GROWTH,
  POPULATION_SCALE_START,
} from "./game/civilization.js";
import {
  colonySize,
  bloomColony,
  anchorPeoplePerCell,
  colonyTarget,
  COLONY_SIZE,
  FINAL_COLONY_SIZE,
  cullColony,
  nextColonyShape,
  resizeColony,
  shapeCapacity,
  liveCount,
  relaxPeoplePerCell,
  scaledTarget,
  seedColony,
  stepColony,
} from "./game/colony.js";
import { KIND_COLORS } from "./genesisColors.js";

// The board behind a running civilization: a living colony (see colony.js),
// all in gray, whose live cells follow the civilization's Population. It
// takes a step each year, so it waits with the civilization (on an event),
// and once the Population dies out it drains away at
// DRAIN_STEPS_PER_SECOND.
//
// The cells follow the Population to scale (see scaledTarget), so a
// Reconstruction's doubling doubles them, the scale drifting back
// (relaxPeoplePerCell) as the years play toward the Population's own
// (see scaleSize). The board fits the cells it shows (see
// nextColonyShape): more of them make it a bigger square, from BOARD_PX to
// FINAL_BOARD_PX, with smaller cells; past that, cells as they are, it
// grows wider toward the side menus and a little taller, up to
// FINAL_HEIGHT_PX. Fewer cells shrink it again. The cells it shows stop at
// what its biggest shape holds (see shapeCapacity), so a huge Population
// never crowds it.
export const BOARD_PX = 400;
// The widest the square board fits between the side menus of a 1024px
// window, and how tall the board grows past it at most.
const FINAL_BOARD_PX = 520;
const FINAL_HEIGHT_PX = 600;
// A cell's size once the board is past its biggest square.
const FINAL_CELL_PX = FINAL_BOARD_PX / FINAL_COLONY_SIZE;
// The room kept between the board and the side menus.
const MENU_MARGIN_PX = 16;
// The gap between cells, a share of a cell.
const GAP = 0.1;

// The cells a side whose log curve the scale for `population` follows
// (see anchorPeoplePerCell): the Population alone sets it, as far through
// the eras as a civilization of that size typically is (see
// populationScale), so the board changes only as the Population does.
const scaleSize = (population) => {
  const eras =
    Math.log(Math.max(1, population) / POPULATION_SCALE_START) /
    Math.log(POPULATION_SCALE_GROWTH);
  return colonySize(Math.min(1, Math.max(0, eras / (ERAS.length - 1))));
};

// The board's width in pixels for `size` cells a side: wider with more
// cells, by the same steps as they grow, up to FINAL_BOARD_PX.
function boardPx(size) {
  const progress =
    Math.log(size / COLONY_SIZE) / Math.log(FINAL_COLONY_SIZE / COLONY_SIZE);
  const clamped = Math.min(1, Math.max(0, progress));
  return Math.round(BOARD_PX + (FINAL_BOARD_PX - BOARD_PX) * clamped);
}

// What a board `width` × `height` cells shows as: its size in pixels and a
// cell's.
function viewFor(width, height) {
  if (width <= FINAL_COLONY_SIZE && height <= FINAL_COLONY_SIZE) {
    const px = boardPx(width);
    return { width: px, height: px, cellPx: px / width };
  }
  return {
    width: Math.round(width * FINAL_CELL_PX),
    height: Math.round(height * FINAL_CELL_PX),
    cellPx: FINAL_CELL_PX,
  };
}

// The biggest board { width, height } in cells the page has room for
// around `canvas`: as wide as the space between the side menus, and as
// tall as FINAL_HEIGHT_PX or the room above the civilization's status.
function mostShape(canvas) {
  const rect = canvas?.getBoundingClientRect();
  if (!rect) return { width: FINAL_COLONY_SIZE, height: FINAL_COLONY_SIZE };
  const centre = (rect.left + rect.right) / 2;
  const left = document.querySelector(".global-menu")?.getBoundingClientRect();
  const right = document.querySelector(".shared-menu")?.getBoundingClientRect();
  const half = Math.min(
    centre - (left ? left.right : 0),
    (right ? right.left : window.innerWidth) - centre,
  );
  const widthPx = 2 * (half - MENU_MARGIN_PX);
  const stage = canvas.closest(".genesis-stage");
  const status = stage?.querySelector(".genesis-status");
  const bottom =
    canvas.closest(".view-viewport")?.getBoundingClientRect().bottom ??
    window.innerHeight;
  const heightPx = Math.min(
    FINAL_HEIGHT_PX,
    bottom - rect.top - (status?.offsetHeight ?? 0) - MENU_MARGIN_PX,
  );
  return {
    width: Math.max(FINAL_COLONY_SIZE, Math.floor(widthPx / FINAL_CELL_PX)),
    height: Math.max(FINAL_COLONY_SIZE, Math.floor(heightPx / FINAL_CELL_PX)),
  };
}
export const DRAIN_STEPS_PER_SECOND = 8;
// The most steps taken at once, should many years pass between redraws: in
// the later eras, which run at over a hundred years a second, the colony
// steps once a redraw (at most 20 a second) rather than once a year.
const MAX_STEPS_AT_ONCE = 1;
// The most play one step counts toward the scale's drift (see
// relaxPeoplePerCell), so a long pause between presses of A does not undo
// an event's change at once.
const MAX_RELAX_SECONDS = 1;
// Every cell is drawn in the gray of unassigned skills, whatever its kind.
const CELL_COLOR = KIND_COLORS[0];
// A cell that died last step shows faintly in its color (1 is the full
// color, 0 white).
const JUST_DIED_INTENSITY = 0.3;
// The people an event takes (a catastrophe paid in Population, a missed
// Reconstruction) die at once, and show as just died for FALLEN_MS
// whatever the era's speed.
const FALLEN_MS = 1500;

// The finale, on a win: everything else fades to white over
// FINALE_FADE_MS while the board widens (its cells as they are) over
// FINALE_GROW_MS until it fills the window, the colony spreading out with
// it, FINALE_STEPS_PER_SECOND; then onFinaleEnd.
const FINALE_FADE_MS = 4000;
const FINALE_GROW_MS = 7000;
const FINALE_END_MS = 7600;
const FINALE_STEPS_PER_SECOND = 8;
// The CSS ease-in-out the board widens by, near enough, for the colony to
// keep pace with it.
const easeInOut = (t) => t * t * (3 - 2 * t);

// `color` faded toward white: 1 is the full color, 0 white.
function shade(color, intensity) {
  const mix = (channel) => Math.round(255 + (channel - 255) * intensity);
  return `rgb(${mix(color[0])}, ${mix(color[1])}, ${mix(color[2])})`;
}

// One weight per cell kind: none for unassigned skills (KIND_COLORS[0]),
// then each skill's count. A cell holding kind k is of KIND_COLORS[k - 1]'s
// kind, though all are drawn in CELL_COLOR.
function kindWeights(skills) {
  return [0, ...GENESIS_SKILLS.map(({ id }) => skills?.[id] ?? 0)];
}

// How far from the middle of the board most of `cells` live (85% of them
// within it), in cells: where the finale's spread starts, so no empty ring
// is left between the colony and the newcomers.
function colonyReach(cells) {
  // A square (the finale's board).
  const size = Math.round(Math.sqrt(cells.length));
  const centre = (size - 1) / 2;
  const reaches = [];
  for (let i = 0; i < cells.length; i++) {
    if (!cells[i]) continue;
    const x = i % size;
    reaches.push(Math.hypot(x - centre, (i - x) / size - centre));
  }
  if (reaches.length === 0) return 0;
  reaches.sort((a, b) => a - b);
  return reaches[Math.floor(reaches.length * 0.85)];
}

export default function GenesisBackdrop({
  year,
  population,
  skills,
  // Whether an event waits on the player: the time it waits does not count
  // toward the scale's drift (see relaxPeoplePerCell).
  waiting = false,
  finale = false,
  onFinaleEnd,
  random = Math.random,
}) {
  const finaleCanvasRef = useRef(null);
  const onFinaleEndRef = useRef(onFinaleEnd);
  onFinaleEndRef.current = onFinaleEnd;
  const canvasRef = useRef(null);
  // The people each cell stands for (see scaledTarget), and the cells the
  // Population should have at that scale now.
  const peoplePerCellRef = useRef(null);
  if (peoplePerCellRef.current === null) {
    peoplePerCellRef.current = anchorPeoplePerCell(
      population,
      scaleSize(population),
    );
  }
  const populationRef = useRef(population);
  populationRef.current = population;
  // The biggest board there is room for, kept from the last time the
  // board fit itself (see colony.fit).
  const mostRef = useRef({ width: FINAL_COLONY_SIZE, height: FINAL_COLONY_SIZE });
  const targetNow = () =>
    scaledTarget(
      populationRef.current,
      peoplePerCellRef.current,
      shapeCapacity(mostRef.current.width, mostRef.current.height),
    );
  const targetRef = useRef(targetNow);
  targetRef.current = targetNow;
  // The skills are fixed for a civilization, which mounts a new backdrop.
  const weightsRef = useRef(kindWeights(skills));
  const randomRef = useRef(random);
  randomRef.current = random;

  // The colony now and as it was a step ago (its just-died cells fade),
  // the year it has reached, and how it draws itself.
  const colonyRef = useRef(null);

  useEffect(() => {
    const ratio = window.devicePixelRatio || 1;

    mostRef.current = mostShape(canvasRef.current);
    const shape = nextColonyShape(
      { width: COLONY_SIZE, height: COLONY_SIZE },
      targetRef.current(),
      mostRef.current,
    );
    const colony = {
      cells: seedColony(
        weightsRef.current,
        targetRef.current(),
        randomRef.current,
        shape.width,
        shape.height,
      ),
      // The board's width in cells (its height is the rest).
      width: shape.width,
      previous: null,
      year,
      // What is shown: the board's size and a cell's, in pixels.
      view: viewFor(shape.width, shape.height),
      canvasSize: "",
      // Where it draws: the board, or the finale's (see finale below).
      canvas: canvasRef.current,
      context: canvasRef.current.getContext("2d"),
    };
    colony.previous = new Uint8Array(colony.cells.length);
    // The cells an event killed, shown as just died until fallenTimer.
    colony.fallen = new Uint8Array(colony.cells.length);
    colony.fallenTimer = 0;
    colony.draw = () => {
      const { cells, previous, fallen, view, canvas, context } = colony;
      const boardWidth = Math.round(view.width);
      const boardHeight = Math.round(view.height);
      if (colony.canvasSize !== `${boardWidth}x${boardHeight}`) {
        colony.canvasSize = `${boardWidth}x${boardHeight}`;
        canvas.width = boardWidth * ratio;
        canvas.height = boardHeight * ratio;
        canvas.style.width = `${boardWidth}px`;
        canvas.style.height = `${boardHeight}px`;
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.fillStyle = "white";
      context.fillRect(0, 0, boardWidth, boardHeight);
      const size = colony.width;
      const rows = cells.length / size;
      const cell = view.cellPx;
      const offsetX = (boardWidth - size * cell) / 2;
      const offsetY = (boardHeight - rows * cell) / 2;
      const drawn = cell * (1 - GAP);
      // The cells of one shade at a time: the live, then the just died.
      const color = CELL_COLOR;
      const fill = (shown, style) => {
        context.fillStyle = style;
        for (let i = 0; i < cells.length; i++) {
          if (!shown(i)) continue;
          const x = offsetX + (i % size) * cell;
          const y = offsetY + Math.floor(i / size) * cell;
          context.fillRect(x, y, drawn, drawn);
        }
      };
      fill((i) => cells[i], `rgb(${color[0]}, ${color[1]}, ${color[2]})`);
      fill(
        (i) => !cells[i] && (previous[i] || fallen[i]),
        shade(color, JUST_DIED_INTENSITY),
      );
    };
    colony.step = (steps = 1) => {
      // The finale plays the colony itself.
      if (colony.finaleStart) return;
      // A board too small for its cells widens, and one far too big
      // narrows (not while an event's dead still show).
      // A colony dying out keeps its board as it drains.
      const target = targetRef.current();
      if (colony.target === undefined && target > 0) {
        colony.fit(target, !colony.fallenShown);
      }
      for (let i = 0; i < steps; i++) {
        colony.previous = colony.cells;
        colony.cells = stepColony(
          colony.cells,
          colony.target ?? targetRef.current(),
          weightsRef.current,
          randomRef.current,
          colony.width,
        );
      }
      colony.draw();
    };
    // Fits the board to `target` cells (see nextColonyShape) at once, the
    // colony kept in its middle; only bigger unless `narrow`.
    colony.fit = (target, narrow = true) => {
      mostRef.current = mostShape(colony.canvas);
      const from = {
        width: colony.width,
        height: colony.cells.length / colony.width,
      };
      const shape = nextColonyShape(from, target, mostRef.current);
      if (shape.width === from.width && shape.height === from.height) return;
      const smaller = shape.width * shape.height < from.width * from.height;
      if (smaller && !narrow) return;
      const resize = (cells) =>
        resizeColony(cells, shape.width, shape.height, from.width);
      colony.cells = resize(colony.cells);
      colony.previous = resize(colony.previous);
      colony.fallen = resize(colony.fallen);
      colony.width = shape.width;
      colony.view = viewFor(shape.width, shape.height);
    };
    // Kills all but `target` cells at once, the survivors left in the
    // middle, and shows the dead for FALLEN_MS.
    colony.cull = (target) => {
      const before = colony.cells;
      colony.cells = cullColony(
        before,
        target,
        randomRef.current,
        colony.width,
      );
      if (colony.cells === before) return;
      const fallen = new Uint8Array(before.length);
      for (let i = 0; i < before.length; i++) {
        if (before[i] && !colony.cells[i]) fallen[i] = before[i];
      }
      colony.fallen = fallen;
      colony.fallenShown = true;
      // The step before no longer shows: the culled would linger in it.
      colony.previous = new Uint8Array(before.length);
      clearTimeout(colony.fallenTimer);
      colony.fallenTimer = setTimeout(() => {
        colony.fallenShown = false;
        colony.fallen = new Uint8Array(colony.cells.length);
        colony.draw();
      }, FALLEN_MS);
      colony.draw();
    };
    // Grows (or shrinks) the colony at once to `target`, as an event's
    // people arrive (see bloomColony) or die (see cull).
    colony.bloom = (target) => {
      // Room first: the board widens for the newcomers.
      colony.fit(target, false);
      colony.cells = bloomColony(
        colony.cells,
        target,
        weightsRef.current,
        randomRef.current,
        colony.width,
      );
      colony.draw();
    };
    colonyRef.current = colony;
    colony.draw();
    return () => clearTimeout(colony.fallenTimer);
    // Only on mount: each civilization mounts a new backdrop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // People lost or gained while the years stand still are an event's (a
  // catastrophe paid in Population, a Reconstruction): the board loses
  // them, or takes them in, at once.
  const lastRef = useRef({ year, population });
  useEffect(() => {
    const last = lastRef.current;
    lastRef.current = { year, population };
    if (year !== last.year || finale) return;
    if (population < last.population)
      colonyRef.current?.cull(targetRef.current());
    if (population > last.population)
      colonyRef.current?.bloom(targetRef.current());
  }, [year, population, finale]);

  // A step for each year that has passed (up to MAX_STEPS_AT_ONCE).
  useEffect(() => {
    const colony = colonyRef.current;
    if (!colony || year <= colony.year) return;
    const steps = Math.min(MAX_STEPS_AT_ONCE, year - colony.year);
    colony.year = year;
    // The scale drifts back toward the board's own for the time played
    // since the last step (not counting a wait on an event).
    const now = performance.now();
    const seconds = Math.min(
      MAX_RELAX_SECONDS,
      (now - (colony.relaxedAt ?? now)) / 1000,
    );
    colony.relaxedAt = now;
    peoplePerCellRef.current = relaxPeoplePerCell(
      peoplePerCellRef.current,
      populationRef.current,
      scaleSize(populationRef.current),
      seconds,
    );
    colony.step(steps);
  }, [year]);

  // The drift resumes from when the event was answered, so the board looks
  // the same after one that changed no Population (a new era's Gifts, a
  // catastrophe paid in skills) as before it.
  useEffect(() => {
    const colony = colonyRef.current;
    if (colony && !waiting && colony.relaxedAt !== undefined) {
      colony.relaxedAt = performance.now();
    }
  }, [waiting]);

  // Once the civilization has died, the colony drains away by itself (the
  // years have stopped), ending on an empty board.
  const draining = colonyTarget(population) === 0;
  useEffect(() => {
    if (!draining) return undefined;
    const colony = colonyRef.current;
    const timer = setInterval(() => {
      if (liveCount(colony.cells) === 0 && liveCount(colony.previous) === 0) {
        clearInterval(timer);
        return;
      }
      colony.step();
    }, 1000 / DRAIN_STEPS_PER_SECOND);
    return () => clearInterval(timer);
  }, [draining]);

  // The finale's layout, measured as it starts: a board around this one,
  // its cells where they are, big enough to fill the window. Shown at
  // first only where this one is (its clip), and widened to the window.
  const [finaleLayout, setFinaleLayout] = useState(null);
  useLayoutEffect(() => {
    if (!finale || finaleLayout) return;
    const colony = colonyRef.current;
    const rect = canvasRef.current.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const height = document.documentElement.clientHeight;
    const cell = colony.view.cellPx;
    const boardWidth = colony.width;
    const boardHeight = colony.cells.length / boardWidth;
    // The board's cells keep their place on a square around it, big enough
    // to reach every side of the window.
    const padX =
      Math.ceil(Math.max(rect.left, width - rect.right) / cell) + 2;
    const padY =
      Math.ceil(Math.max(rect.top, height - rect.bottom) / cell) + 2;
    const size = Math.max(boardWidth + 2 * padX, boardHeight + 2 * padY);
    const offX = Math.floor((size - boardWidth) / 2);
    const offY = Math.floor((size - boardHeight) / 2);
    const left = rect.left - offX * cell;
    const top = rect.top - offY * cell;
    const span = size * cell;
    const cells = resizeColony(colony.cells, size, size, boardWidth);
    setFinaleLayout({
      size,
      cell,
      left,
      top,
      // Where the board was, within the square.
      boardWidth,
      from: {
        top: offY * cell,
        right: (size - boardWidth - offX) * cell,
        bottom: (size - boardHeight - offY) * cell,
        left: offX * cell,
      },
      to: {
        top: -top,
        right: left + span - width,
        bottom: top + span - height,
        left: -left,
      },
      // The colony's reach, in cells from the middle: where most of it
      // lives now (see colonyReach), and the window's farthest corner.
      fromReach: colonyReach(cells),
      toReach:
        Math.max(
          ...[
            [0, 0],
            [width, 0],
            [0, height],
            [width, height],
          ].map(([x, y]) =>
            Math.hypot(x - (left + span / 2), y - (top + span / 2)),
          ),
        ) /
          cell +
        3,
    });
  }, [finale, finaleLayout]);

  const [widened, setWidened] = useState(false);
  useEffect(() => {
    if (!finaleLayout) return undefined;
    const colony = colonyRef.current;
    const { size } = finaleLayout;
    // The colony moves onto the finale's board, its cells where they were;
    // the board no longer steps by itself (see colony.step).
    if (!colony.finaleStart) {
      const from = finaleLayout.boardWidth;
      colony.cells = resizeColony(colony.cells, size, size, from);
      colony.previous = resizeColony(colony.previous, size, size, from);
      colony.width = size;
      colony.reach = finaleLayout.fromReach;
      colony.finaleStart = performance.now();
    }
    // Drawn a pixel a cell, which CSS scales up to the cells' size (much
    // quicker than a rectangle a cell on so big a board).
    const canvas = finaleCanvasRef.current;
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d");
    const image = context.createImageData(size, size);
    const pixels = new Uint32Array(image.data.buffer);
    const abgr = ([r, g, b]) => (255 << 24) | (b << 16) | (g << 8) | r;
    const live = abgr(CELL_COLOR);
    const justDied = abgr(
      CELL_COLOR.map((c) => Math.round(255 + (c - 255) * JUST_DIED_INTENSITY)),
    );
    const white = abgr([255, 255, 255]);
    const draw = () => {
      const { cells, previous } = colony;
      for (let i = 0; i < cells.length; i++) {
        pixels[i] = cells[i] ? live : previous[i] ? justDied : white;
      }
      context.putImageData(image, 0, 0);
    };
    draw();

    // Widened from the next frame, so the board starts where it was.
    const frame = requestAnimationFrame(() =>
      requestAnimationFrame(() => setWidened(true)),
    );

    // The colony spreads with the board, and Life plays on, in a worker
    // (see finaleWorker.js) so the page stays free to widen the board.
    // Each step is asked for once the last is back, at most
    // FINALE_STEPS_PER_SECOND.
    const worker = new Worker(
      new URL("./game/finaleWorker.js", import.meta.url),
      {
        type: "module",
      },
    );
    worker.postMessage({
      type: "start",
      cells: colony.cells,
      weights: weightsRef.current,
      reach: colony.reach,
    });
    let timer = 0;
    let askedAt = 0;
    const ask = () => {
      const t = Math.min(
        1,
        (performance.now() - colony.finaleStart) / FINALE_GROW_MS,
      );
      colony.reach =
        finaleLayout.fromReach +
        (finaleLayout.toReach - finaleLayout.fromReach) * easeInOut(t);
      askedAt = performance.now();
      worker.postMessage({ type: "tick", reach: colony.reach });
    };
    worker.onmessage = ({ data }) => {
      colony.previous = colony.cells;
      colony.cells = data;
      draw();
      const wait =
        1000 / FINALE_STEPS_PER_SECOND - (performance.now() - askedAt);
      timer = setTimeout(ask, Math.max(0, wait));
    };
    ask();
    const end = setTimeout(
      () => onFinaleEndRef.current?.(),
      Math.max(0, FINALE_END_MS - (performance.now() - colony.finaleStart)),
    );
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      clearTimeout(end);
      worker.terminate();
    };
  }, [finaleLayout]);

  const inset = (side) =>
    `inset(${side.top}px ${side.right}px ${side.bottom}px ${side.left}px)`;

  return (
    <div className="genesis-board">
      {finaleLayout &&
        createPortal(
          <>
            <div
              className="genesis-finale-fade"
              style={{ animationDuration: `${FINALE_FADE_MS}ms` }}
            />
            <canvas
              ref={finaleCanvasRef}
              className="genesis-finale-board"
              style={{
                left: finaleLayout.left,
                top: finaleLayout.top,
                width: finaleLayout.size * finaleLayout.cell,
                height: finaleLayout.size * finaleLayout.cell,
                clipPath: inset(widened ? finaleLayout.to : finaleLayout.from),
                transitionDuration: `${FINALE_GROW_MS}ms`,
              }}
            />
          </>,
          document.body,
        )}
      <canvas
        ref={canvasRef}
        className="genesis-canvas"
        aria-label={`Year ${year} of the civilization: population ${Math.floor(Math.max(0, population))}`}
      />
    </div>
  );
}
