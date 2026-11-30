export type Interval = { start: number; end: number };
export const overlaps = (a: Interval, b: Interval) =>
  a.start < b.end && b.start < a.end;
export function gaps(window: Interval, blocked: Interval[]) {
  let cursor = window.start;
  const out: Interval[] = [];
  for (const b of blocked
    .filter((i) => overlaps(i, window))
    .sort((a, b) => a.start - b.start)) {
    if (b.start > cursor) out.push({ start: cursor, end: b.start });
    cursor = Math.max(cursor, b.end);
  }
  if (cursor < window.end) out.push({ start: cursor, end: window.end });
  return out;
}
