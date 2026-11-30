import { DateTime } from "luxon";
import { gaps, overlaps } from "../functions/src/intervals";
import work from "./public-work.json";

export function publishedDay(date: string) {
  const day = DateTime.fromISO(date, { zone: "Asia/Kolkata" });
  const window = { start: +day, end: +day.plus({ days: 1 }) };
  const at = (clock: string) =>
    +DateTime.fromISO(date + "T" + clock, { zone: "Asia/Kolkata" });
  const events = work
    .filter((rule) => rule.from <= date && date <= rule.through)
    .map((rule) => ({
      title: rule.title,
      start: at(rule.start),
      end: at(rule.end),
    }));
  return { date, events, free: gaps(window, events) };
}

export function isPublishedTimeFree(start: DateTime, minutes: number) {
  const meeting = { start: +start, end: +start.plus({ minutes }) };
  for (
    let day = start.startOf("day");
    +day < meeting.end;
    day = day.plus({ days: 1 })
  ) {
    if (publishedDay(day.toISODate()!).events.some((e) => overlaps(e, meeting)))
      return false;
  }
  return true;
}
