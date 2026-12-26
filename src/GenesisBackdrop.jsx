import { useEffect, useRef } from "react";
import { GENESIS_SKILLS } from "./game/civilization.js";
import {
  COLONY_SIZE,
  colonyTarget,
  liveCount,
  seedColony,
  stepColony,
} from "./game/colony.js";
import { KIND_COLORS } from "./genesisColors.js";

// The board behind a running civilization: a living colony (see colony.js),
// all in gray, whose live cells follow the civilization's Population. It
// takes a step each year, so it waits with the civilization (on an event),
// and once the Population dies out it drains away at
// DRAIN_STEPS_PER_SECOND.
const CELL_PX = 10;
const GAP_PX = 1;
export const BOARD_PX = COLONY_SIZE * CELL_PX;
export const DRAIN_STEPS_PER_SECOND = 8;
// The most steps taken at once, should many years pass between redraws: in
// the later eras, which run at over a hundred years a second, the colony
// steps once a redraw (at most 20 a second) rather than once a year.
const MAX_STEPS_AT_ONCE = 1;
// Every cell is drawn in the gray of unassigned skills, whatever its kind.
const CELL_COLOR = KIND_COLORS[0];
// A cell that died last step shows faintly in its color (1 is the full
// color, 0 white).
const JUST_DIED_INTENSITY = 0.3;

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

export default function GenesisBackdrop({
  year,
  population,
  skills,
  random = Math.random,
}) {
  const canvasRef = useRef(null);
  const targetRef = useRef(colonyTarget(population));
  targetRef.current = colonyTarget(population);
  // The skills are fixed for a civilization, which mounts a new backdrop.
  const weightsRef = useRef(kindWeights(skills));
  const randomRef = useRef(random);
  randomRef.current = random;

  // The colony now and as it was a step ago (its just-died cells fade),
  // the year it has reached, and how it draws itself.
  const colonyRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = BOARD_PX * ratio;
    canvas.height = BOARD_PX * ratio;
    const context = canvas.getContext("2d");
    context.scale(ratio, ratio);

    const colony = {
      cells: seedColony(weightsRef.current, targetRef.current, randomRef.current),
      previous: null,
      year,
    };
    colony.previous = new Uint8Array(colony.cells.length);
    colony.draw = () => {
      const { cells, previous } = colony;
      context.fillStyle = "white";
      context.fillRect(0, 0, BOARD_PX, BOARD_PX);
      for (let i = 0; i < cells.length; i++) {
        const kind = cells[i] || previous[i];
        if (!kind) continue;
        const color = CELL_COLOR;
        context.fillStyle = cells[i]
          ? `rgb(${color[0]}, ${color[1]}, ${color[2]})`
          : shade(color, JUST_DIED_INTENSITY);
        const x = (i % COLONY_SIZE) * CELL_PX;
        const y = Math.floor(i / COLONY_SIZE) * CELL_PX;
        context.fillRect(x, y, CELL_PX - GAP_PX, CELL_PX - GAP_PX);
      }
    };
    colony.step = (steps = 1) => {
      for (let i = 0; i < steps; i++) {
        colony.previous = colony.cells;
        colony.cells = stepColony(
          colony.cells,
          targetRef.current,
          weightsRef.current,
          randomRef.current,
        );
      }
      colony.draw();
    };
    colonyRef.current = colony;
    colony.draw();
    // Only on mount: each civilization mounts a new backdrop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A step for each year that has passed (up to MAX_STEPS_AT_ONCE).
  useEffect(() => {
    const colony = colonyRef.current;
    if (!colony || year <= colony.year) return;
    const steps = Math.min(MAX_STEPS_AT_ONCE, year - colony.year);
    colony.year = year;
    colony.step(steps);
  }, [year]);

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

  return (
    <div className="genesis-board">
      <canvas
        ref={canvasRef}
        className="genesis-canvas"
        style={{ width: BOARD_PX, height: BOARD_PX }}
        aria-label={`Year ${year} of the civilization: population ${Math.floor(Math.max(0, population))}`}
      />
    </div>
  );
}
