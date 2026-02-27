export function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

export function isValidPrice(value) {
  return Number.isFinite(value) && value > 0;
}

export function formatMoney(value) {
  return `$${value.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

export function formatPct(value) {
  return `${(value * 100).toFixed(2)}%`;
}

export function formatDate(ts) {
  if (!ts) return "-";
  return new Date(ts).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
  });
}

export function formatDateTime(ts) {
  if (!ts) return "-";
  return new Date(ts).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatCompactNumber(value) {
  if (!Number.isFinite(value)) return "-";
  return Intl.NumberFormat(undefined, {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}
