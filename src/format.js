// Every number shown in the game goes through here so it always gets
// thousands separators (1,234,567), whatever the browser's locale.
const formatters = new Map();

export function formatNumber(value, maximumFractionDigits = 0) {
  let formatter = formatters.get(maximumFractionDigits);
  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", { maximumFractionDigits });
    formatters.set(maximumFractionDigits, formatter);
  }
  return formatter.format(value);
}
