// The finale's colony (see GenesisBackdrop), played off the page's thread:
// on a full-window board it is hundreds of thousands of cells, and a step
// there would stall the board's widening.
//
// "start" { cells, weights, reach } hands it the colony (its bare patches
// filled in); each "tick"
// { reach } spreads it out to `reach` cells from the middle (see
// spreadColony), plays a turn of Life kept at what it has spread to, and
// posts the cells back.

import { FILL, liveCount, spreadColony, stepColony } from "./colony.js";

let cells = null;
let weights = [];
let reach = 0;

self.onmessage = ({ data }) => {
  if (data.type === "start") {
    ({ cells, weights, reach } = data);
    // Fill any bare patches within it, once (see spreadColony).
    cells = spreadColony(cells, reach, reach, weights, Math.random, FILL, true);
    return;
  }
  if (data.type !== "tick" || !cells) return;
  cells = spreadColony(cells, reach, data.reach, weights);
  reach = data.reach;
  cells = stepColony(cells, liveCount(cells), weights);
  const copy = new Uint8Array(cells);
  self.postMessage(copy, [copy.buffer]);
};
