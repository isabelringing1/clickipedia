// Every number shown in the game goes through here so it always gets
// thousands separators (1,234,567), whatever the browser's locale.
const formatters = new Map();

// `minimumFractionDigits` keeps trailing zeros: 3 shows as "3.00".
export function formatNumber(
  value,
  maximumFractionDigits = 0,
  minimumFractionDigits = 0,
) {
  const key = `${maximumFractionDigits}:${minimumFractionDigits}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", {
      maximumFractionDigits,
      minimumFractionDigits,
    });
    formatters.set(key, formatter);
  }
  return formatter.format(value);
}

// A category currency balance: to the hundredth up to 999.99, to the tenth
// from 1,000, whole from 10,000; keeping trailing zeros (3 as "3.00") so the
// number doesn't change width, and always rounded down, so a balance never
// looks affordable before it is.
export function formatCurrency(value) {
  const digits = value >= 10_000 ? 0 : value >= 1000 ? 1 : 2;
  const unit = 10 ** digits;
  return formatNumber(Math.floor(value * unit + 1e-9) / unit, digits, digits);
}

// How long until a cooldown ends: "X seconds" for the last minute, else m:ss.
export function cooldownText(ms) {
  const seconds = Math.max(1, Math.ceil(ms / 1000));
  if (seconds <= 60) return `${seconds} second${seconds === 1 ? "" : "s"}`;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

// A year on the Reconstructions timeline: "1440 CE", "3500 BCE", with
// thousands separators only from 10,000 on ("10,000 BCE"), as dates are
// usually written.
export function formatYear(year) {
  const era = year < 0 ? "BCE" : "CE";
  const value = Math.abs(year);
  return `${value >= 10_000 ? formatNumber(value) : String(value)} ${era}`;
}

// A span of real time, `ms` long, as "1h 5m 3s" (hours, minutes and
// seconds always shown).
export function formatDuration(ms) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${hours}h ${minutes}m ${seconds % 60}s`;
}
