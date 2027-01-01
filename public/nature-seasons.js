// The fallback keeps the park usable when AngelScript is unavailable.
const fallback = [
  [0.08, 0, 0.02, 0.22, 1, 0.05], [0.08, 0, 0.03, 0.25, 1, 0.02],
  [0.18, 0, 0.18, 0.48, 0.65, 0.01], [0.55, 0, 0.72, 0.75, 0.08, 0],
  [0.88, 0, 1, 0.95, 0, 0], [1, 0, 0.95, 1, 0, 0],
  [1, 0, 0.90, 1, 0, 0], [1, 0, 0.78, 0.95, 0, 0],
  [0.95, 0.30, 0.52, 0.85, 0, 0.08], [0.72, 1, 0.20, 0.65, 0, 0.65],
  [0.27, 0.85, 0.05, 0.38, 0.15, 1], [0.08, 0.10, 0.02, 0.23, 0.85, 0.35]
];

export function seasonalGrowth(date, samples) {
  const month = date.getMonth();
  const days = new Date(date.getFullYear(), month + 1, 0).getDate();
  const fraction = (date.getDate() - 1) / days;
  const current = samples ? samples[month].slice(3) : fallback[month];
  const next = samples ? samples[(month + 1) % 12].slice(3) : fallback[(month + 1) % 12];
  const [leaves, autumn, bloom, grass, snow, fallen] = current.map((value, i) => value + (next[i] - value) * fraction);
  return { leaves, autumn, bloom, grass, snow, fallen };
}
