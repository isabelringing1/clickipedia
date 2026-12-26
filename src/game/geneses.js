// A civilization's history, as shown in the menu: its harvests (one letter
// a year: "g" good, "j" just enough, "p" poor) grouped into lines.

// How many years each line of a civilization's history covers, by the year
// it starts on: one line a year for the first 100, then one per 10 years
// up to 1,000, then one per 1,000.
function historyStep(year) {
  if (year <= 100) return 1;
  if (year <= 1000) return 10;
  return 1000;
}

// The lines of a civilization's history (see historyStep) for its first
// `shown` years, of the `harvests` it has (one letter a year; the last year
// is its end, unless `ended` is false: a civilization still playing). Each
// is { from, to, harvests: { g, j, p } } counting each kind of harvest, and
// once shown, the end: { from, to, end: true }.
export function historyLines(harvests, shown = harvests.length, ended = true) {
  if (!ended) {
    return historyLines(harvests + "j", shown, true).filter((line) => !line.end);
  }
  const last = harvests.length;
  const lines = [];
  for (let from = 1; from <= Math.min(shown, last - 1); ) {
    const to = Math.min(from + historyStep(from) - 1, shown, last - 1);
    const counts = { g: 0, j: 0, p: 0 };
    for (let year = from; year <= to; year++) counts[harvests[year - 1]]++;
    lines.push({ from, to, harvests: counts });
    from = to + 1;
  }
  if (last > 0 && shown >= last) lines.push({ from: last, to: last, end: true });
  return lines;
}
