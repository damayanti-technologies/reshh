import test from "node:test";
import assert from "node:assert/strict";
import engine from "../functions/lib/engine.js";
const { defaults, event, overlaps, gaps, project, occurrences } = engine;
const date = "2027-01-04",
  at = (t) => Date.parse(date + "T" + t + ":00+05:30"),
  now = at("07:00");
const entry = (v = {}) =>
  event.parse({
    id: "a",
    title: "Secret",
    start: new Date(at("10:00")).toISOString(),
    end: new Date(at("11:00")).toISOString(),
    internalNotes: "Sensitive",
    ...v,
  });
test("adjacent intervals and nested commitments", () => {
  assert.equal(overlaps({ start: 0, end: 5 }, { start: 5, end: 6 }), false);
  assert.deepEqual(
    gaps({ start: 0, end: 15 }, [
      { start: 2, end: 9 },
      { start: 3, end: 4 },
      { start: 8, end: 12 },
    ]),
    [
      { start: 0, end: 2 },
      { start: 12, end: 15 },
    ],
  );
});
for (const visibility of ["hidden", "private", "public"])
  test(visibility + " projection and slot blocking", () => {
    const p = project(date, defaults, [entry({ visibility })], [], 30, now);
    assert(!JSON.stringify(p).includes("Sensitive"));
    assert(!p.slots.includes(at("09:45")));
    assert(p.slots.includes(at("11:00")));
    assert.equal(p.events.length, visibility === "hidden" ? 0 : 1);
    if (visibility !== "public") assert(!JSON.stringify(p).includes("Secret"));
  });
test("hold expires exactly at its deadline", () => {
  const b = {
    status: "pending",
    holdUntil: now + 1,
    start: at("10:15"),
    end: at("10:45"),
  };
  assert(
    !project(date, defaults, [], [b], 30, now).slots.includes(at("10:00")),
  );
  assert(
    project(date, defaults, [], [b], 30, now + 1).slots.includes(at("10:00")),
  );
});
test("weekly exceptions, timezone and midnight clipping", () => {
  const e = entry({
    start: "2027-01-03T23:00:00+05:30",
    end: "2027-01-04T10:00:00+05:30",
    recurrence: { frequency: "weekly", until: "2027-01-17", weekdays: [7] },
    exceptions: ["2027-01-10"],
  });
  assert.equal(occurrences(e).length, 2);
  assert.equal(
    project(date, defaults, [e], [], 30, now).events[0].start,
    at("00:00"),
  );
});
test("invalid offset-free input, holidays and buffers", () => {
  assert.throws(() => entry({ start: "2027-01-04T09:00:00" }));
  assert.deepEqual(
    project(date, { ...defaults, holidays: [date] }, [], [], 30, now).slots,
    [],
  );
  assert(
    !project(
      date,
      { ...defaults, before: 15, after: 15 },
      [entry()],
      [],
      30,
      now,
    ).slots.includes(at("11:00")),
  );
});
