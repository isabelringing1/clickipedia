export function horizontalAnchor(layout = {}) {
  return "right" in layout && !("left" in layout) ? "right" : "left";
}

export function verticalAnchor(layout = {}) {
  return "bottom" in layout && !("top" in layout) ? "bottom" : "top";
}

export function percent(value, fallback = 0) {
  const number = parseFloat(value);
  return Number.isFinite(number) ? number : fallback;
}

export function formatPercent(number) {
  return `${Math.round(number * 10) / 10}%`;
}

export function formatDegrees(number) {
  return `${Math.round(number * 10) / 10}deg`;
}

const LAYOUT_ORDER = ["top", "bottom", "left", "right", "width", "rotate"];

// Keeps saved JSON tidy: anchors, then size, then anything else.
export function orderLayout(layout) {
  const ordered = {};
  for (const key of LAYOUT_ORDER) {
    if (key in layout) {
      ordered[key] = layout[key];
    }
  }
  for (const [key, value] of Object.entries(layout)) {
    if (!(key in ordered)) {
      ordered[key] = value;
    }
  }
  return ordered;
}

export function describeLayout(layout = {}) {
  const h = horizontalAnchor(layout);
  const v = verticalAnchor(layout);
  const parts = [`${v} ${layout[v] ?? "0%"}`, `${h} ${layout[h] ?? "0%"}`];
  if (layout.width) {
    parts.push(`w ${layout.width}`);
  }
  return parts.join(" · ");
}

export function moveItem(items, from, to) {
  if (from === to || from < 0 || from >= items.length) {
    return items;
  }
  const next = items.slice();
  const [item] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(to, next.length)), 0, item);
  return next;
}

export function uniqueId(items, base) {
  const ids = new Set(items.map((item) => item.id));
  if (!ids.has(base)) {
    return base;
  }
  let n = 2;
  while (ids.has(`${base}-${n}`)) {
    n += 1;
  }
  return `${base}-${n}`;
}
