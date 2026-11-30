import { DateTime } from "luxon";
import type { Event, Interval } from "./engine";
export function occurrences(e: Event): Interval[] {
  const first = DateTime.fromISO(e.start, { zone: e.timezone }),
    duration = Date.parse(e.end) - first.toMillis(),
    out: Interval[] = [];
  for (
    let t = first;
    t.toISODate()! <= (e.recurrence?.until ?? first.toISODate()!);
    t = t.plus({ days: 1 })
  ) {
    const r = e.recurrence;
    if (e.exceptions.includes(t.toISODate()!)) continue;
    if (
      r?.frequency === "weekly" &&
      !(r.weekdays.length ? r.weekdays : [first.weekday]).includes(t.weekday)
    )
      continue;
    if (r?.frequency === "monthly" && t.day !== first.day) continue;
    out.push({ start: t.toMillis(), end: t.toMillis() + duration });
  }
  return out;
}
