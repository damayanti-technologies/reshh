import { DateTime, IANAZone } from "luxon";
import { z } from "zod";
export const zone = z.string().refine((v) => IANAZone.isValidZone(v));
export const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => DateTime.fromISO(v).isValid);
const instant = z.string().datetime({ offset: true });
export const id = z.string().regex(/^[\w-]{1,80}$/);
export const event = z
  .object({
    id,
    title: z.string().trim().min(1).max(180),
    start: instant,
    end: instant,
    timezone: zone.default("Asia/Kolkata"),
    visibility: z.enum(["private", "public", "hidden"]).default("private"),
    category: z.string().max(80).default("Other"),
    description: z.string().max(3000).default(""),
    location: z.string().max(300).default(""),
    internalNotes: z.string().max(3000).default(""),
    showTitle: z.boolean().default(true),
    showCategory: z.boolean().default(true),
    showDescription: z.boolean().default(false),
    showLocation: z.boolean().default(false),
    tags: z.array(z.string().max(50)).max(20).default([]),
    reminderMinutes: z
      .number()
      .int()
      .min(0)
      .max(10080)
      .nullable()
      .default(null),
    recurrence: z
      .object({
        frequency: z.enum(["daily", "weekly", "monthly"]),
        until: day,
        weekdays: z.array(z.number().int().min(1).max(7)).default([]),
      })
      .nullable()
      .default(null),
    exceptions: z.array(day).max(732).default([]),
  })
  .strict()
  .refine(
    (e) =>
      Date.parse(e.end) > Date.parse(e.start) &&
      Date.parse(e.end) - Date.parse(e.start) <= 31 * 86400000,
    "Invalid event duration",
  )
  .refine(
    (e) =>
      !e.recurrence ||
      (e.recurrence.until >= dateOf(Date.parse(e.start), e.timezone) &&
        Date.parse(e.recurrence.until) - Date.parse(e.start) < 732 * 86400000),
    "Recurrence must end within two years",
  );
export type Event = z.infer<typeof event>;
export const dateOf = (ms: number, tz: string) =>
  DateTime.fromMillis(ms, { zone: tz }).toISODate()!;
export type Interval = { start: number; end: number };
export const overlaps = (a: Interval, b: Interval) =>
  a.start < b.end && b.start < a.end;
import { occurrences } from "./recurrence";
export { occurrences };
export function publicEvent(e: Event, i: Interval) {
  if (e.visibility === "hidden") return [];
  if (e.visibility === "private") return [{ ...i, title: "Busy" }];
  return [
    {
      ...i,
      title: e.showTitle ? e.title : "Busy",
      category: e.showCategory ? e.category : "",
      description: e.showDescription ? e.description : "",
      location: e.showLocation ? e.location : "",
    },
  ];
}
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const settings = z.object({
  timezone: z.literal("Asia/Kolkata"),
  hours: z
    .array(
      z
        .tuple([clock, clock])
        .refine(([a, b]) => a < b)
        .nullable(),
    )
    .length(7),
  holidays: z.array(day).max(1000),
  durations: z.array(z.number().int().min(5).max(480)).min(1).max(25),
  notice: z.number().int().min(0).max(43200),
  horizon: z.number().int().min(1).max(730),
  before: z.number().int().min(0).max(240),
  after: z.number().int().min(0).max(240),
  hold: z.number().int().min(0).max(1440),
  sameDay: z.boolean(),
  daily: z.number().int().positive(),
  weekly: z.number().int().positive(),
  categories: z.array(z.string().min(1).max(80)).min(1),
  ownerEmails: z.boolean(),
});
export const defaults = settings.parse({
  timezone: "Asia/Kolkata",
  hours: [...Array(5).fill(["09:00", "17:00"]), null, null],
  holidays: [],
  durations: [15, 30, 45, 60],
  notice: 60,
  horizon: 60,
  before: 0,
  after: 0,
  hold: 15,
  sameDay: true,
  daily: 8,
  weekly: 25,
  categories: ["Work", "Meeting", "Study", "Personal", "Blocked", "Other"],
  ownerEmails: true,
});
export type Rules = typeof defaults;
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
export type Hold = Interval & { status: string; holdUntil: number };
export function project(
  date: string,
  r: Rules,
  events: Event[],
  bookings: Hold[],
  duration: number,
  now: number,
) {
  const t = DateTime.fromISO(date, { zone: r.timezone }),
    window = { start: +t, end: +t.plus({ days: 1 }) };
  const all = events.flatMap((e) => occurrences(e).map((i) => ({ e, i })));
  const visible = all
    .filter(({ i }) => overlaps(i, window))
    .flatMap(({ e, i }) =>
      publicEvent(e, {
        start: Math.max(i.start, window.start),
        end: Math.min(i.end, window.end),
      }),
    )
    .sort((a, b) => a.start - b.start);
  const holds = bookings.filter(
    (b) => b.status === "pending" && b.holdUntil > now,
  );
  const busy = [...all.map((x) => x.i), ...holds].map((i) => ({
    start: i.start - r.after * 60000,
    end: i.end + r.before * 60000,
  }));
  const hours = r.hours[t.weekday - 1],
    at = (s: string) => +DateTime.fromISO(date + "T" + s, { zone: r.timezone });
  const free =
    hours && !r.holidays.includes(date)
      ? gaps({ start: at(hours[0]), end: at(hours[1]) }, busy)
      : [];
  const active = bookings.filter(
    (b) => ["approved", "rescheduled"].includes(b.status) || holds.includes(b),
  );
  const today = DateTime.fromMillis(now, { zone: r.timezone }).startOf("day"),
    slots: number[] = [];
  if (
    r.durations.includes(duration) &&
    +t >= +today &&
    +t <= +today.plus({ days: r.horizon }) &&
    (r.sameDay || +t !== +today) &&
    active.filter((b) => dateOf(b.start, r.timezone) === date).length <
      r.daily &&
    active.filter(
      (b) =>
        b.start >= +t.startOf("week") &&
        b.start < +t.startOf("week").plus({ weeks: 1 }),
    ).length < r.weekly
  ) {
    for (const f of free)
      for (
        let s = Math.ceil(f.start / 300000) * 300000;
        s + duration * 60000 <= f.end;
        s += 300000
      )
        if (s >= now + r.notice * 60000) slots.push(s);
  }
  return { date, events: visible, free, slots };
}
