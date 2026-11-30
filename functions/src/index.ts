import { initializeApp } from "firebase-admin/app";
import { getFirestore, Transaction } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { defineSecret } from "firebase-functions/params";
import { randomUUID, createHash } from "node:crypto";
import { DateTime } from "luxon";
import { z, ZodError } from "zod";
import {
  event,
  day,
  id,
  zone,
  defaults,
  settings,
  occurrences,
  project,
  overlaps,
  dateOf,
  Event,
  Hold,
} from "./engine";
initializeApp();
const db = getFirestore(),
  key = defineSecret("RESEND_API_KEY"),
  lock = db.doc("settings/revision");
const options = {
  enforceAppCheck: true,
  region: "asia-south1",
  maxInstances: 10,
};
const fail = (message: string): never => {
  throw new HttpsError("failed-precondition", message);
};
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const url = z
  .string()
  .url()
  .regex(/^https:\/\//)
  .or(z.literal(""));
const profile = z.object({
  name: z.string().trim().min(1).max(100),
  headline: z.string().max(200),
  photo: url,
  bio: z.string().max(500),
  about: z.string().max(5000),
  contact: z.string().max(200),
  links: z.array(z.object({ label: z.string().max(100), url })).max(30),
  projects: z
    .array(
      z.object({
        title: z.string().max(150),
        description: z.string().max(1000),
        url,
        image: url,
        category: z.string().max(80),
        visible: z.boolean(),
      }),
    )
    .max(50),
});
const initialProfile = {
  name: "Reshwanth",
  headline: "",
  photo: "",
  bio: "",
  about: "",
  contact: "",
  links: [],
  projects: [],
};
type Booking = Hold & {
  id: string;
  name: string;
  email: string;
  purpose: string;
  duration: number;
  format: string;
  timezone: string;
  notes?: string;
};
async function state(tx: Transaction) {
  const [rev, r, p, e, b] = await Promise.all([
    tx.get(lock),
    tx.get(db.doc("settings/rules")),
    tx.get(db.doc("settings/profile")),
    tx.get(db.collection("events")),
    tx.get(db.collection("bookingRequests")),
  ]);
  return {
    revision: Number(rev.get("value") || 0),
    rules: settings.parse({
      ...(r.exists ? r.data() : defaults),
      timezone: defaults.timezone,
    }),
    profile: profile.parse(p.exists ? p.data() : initialProfile),
    events: e.docs.map((d) => event.parse(d.data())),
    bookings: b.docs.map((d) => d.data() as Booking),
  };
}
const request = z.object({
  name: z.string().trim().min(2).max(100),
  email: z
    .string()
    .email()
    .max(254)
    .transform((v) => v.toLowerCase()),
  organization: z.string().max(160),
  purpose: z.string().trim().min(2).max(1000),
  message: z.string().max(2000),
  format: z.enum(["Online", "In-person", "Other"]),
  start: z.number().int(),
  duration: z.number().int().positive(),
});
const pack = z
  .object({
    schemaVersion: z.literal(1),
    timezone: zone,
    events: z.array(event).max(350),
    deleteIds: z.array(id).max(350).default([]),
  })
  .strict();
function messages(tx: Transaction, b: Booking, action: string, owner: boolean) {
  const ref = db.collection("notifications").doc();
  tx.set(ref, { action, reference: b.id, at: Date.now(), read: false });
  const when = DateTime.fromMillis(b.start, { zone: b.timezone }).toFormat(
    "cccc, dd LLL yyyy · HH:mm",
  );
  const message = [
    when + " (" + b.timezone + ")",
    b.duration + " minutes · " + b.format,
    "Status: " + b.status,
    "Reference: " + b.id,
  ].join("\n");
  for (const [index, to] of [
    b.email,
    ...(owner ? [process.env.OWNER_EMAIL] : []),
  ].entries())
    if (to)
      tx.set(db.doc("mail/" + ref.id + "-" + index), {
        to,
        subject: "Reshwanth · " + action,
        text: message,
        at: Date.now(),
        sent: false,
      });
}
export const portal = onCall(options, async (req) => {
  try {
    const { action, ...d } = z
      .object({ action: z.string() })
      .passthrough()
      .parse(req.data) as { action: string; [k: string]: any };
    const owner = !!req.auth?.uid && req.auth.uid === process.env.OWNER_UID;
    if (!["calendar", "request"].includes(action) && !owner)
      throw new HttpsError("permission-denied", "Owner access required.");
    return await db.runTransaction(async (tx) => {
      const s = await state(tx),
        now = Date.now(),
        tz = s.rules.timezone;
      const audit = (label: string, target: string) => {
        tx.set(lock, { value: s.revision + 1 });
        tx.set(db.collection("auditLogs").doc(), {
          action: label,
          target,
          at: now,
          actor: req.auth?.uid || "visitor",
        });
      };
      if (action === "calendar") {
        const requested = day.parse(d.date ?? dateOf(now, tz)),
          date = requested < dateOf(now, tz) ? dateOf(now, tz) : requested,
          count = z
            .number()
            .int()
            .min(1)
            .max(42)
            .parse(d.days ?? 1),
          duration = z
            .number()
            .int()
            .parse(d.duration ?? s.rules.durations[0]);
        return {
          timezone: tz,
          durations: s.rules.durations,
          profile: {
            ...s.profile,
            projects: s.profile.projects.filter((p) => p.visible),
          },
          days: Array.from({ length: count }, (_, i) =>
            project(
              DateTime.fromISO(date, { zone: tz })
                .plus({ days: i })
                .toISODate()!,
              s.rules,
              s.events,
              s.bookings,
              duration,
              now,
            ),
          ),
        };
      }
      if (action === "owner") {
        const list = async (name: string) =>
          (
            await tx.get(db.collection(name).orderBy("at", "desc").limit(200))
          ).docs.map((x) => ({ ...x.data(), id: x.id }));
        return {
          ...s,
          notifications: await list("notifications"),
          audit: await list("auditLogs"),
        };
      }
      if (action === "request" || action === "decision") {
        let b: Booking;
        if (action === "request") {
          const v = request.parse(d.booking);
          for (const limit of [
            hash("ip" + req.rawRequest.ip),
            hash("email" + v.email),
          ]) {
            const ref = db.doc(
                "limits/" + limit + "-" + Math.floor(now / 3600000),
              ),
              snap = await tx.get(ref);
            if (Number(snap.get("count") || 0) >= 5)
              throw new HttpsError(
                "resource-exhausted",
                "Request limit reached. Try again later.",
              );
            // Writes are staged after all transaction reads.
          }
          for (const limit of [
            hash("ip" + req.rawRequest.ip),
            hash("email" + v.email),
          ])
            tx.set(
              db.doc("limits/" + limit + "-" + Math.floor(now / 3600000)),
              {
                count: require("firebase-admin/firestore").FieldValue.increment(
                  1,
                ),
              },
              { merge: true },
            );
          if (
            s.bookings.some(
              (b) =>
                b.email === v.email &&
                b.start === v.start &&
                b.status === "pending",
            )
          )
            fail("A pending request already exists.");
          b = {
            ...v,
            id: randomUUID(),
            timezone: tz,
            end: v.start + v.duration * 60000,
            status: "pending",
            holdUntil: now + s.rules.hold * 60000,
          };
        } else {
          const old = s.bookings.find((b) => b.id === d.id);
          if (!old) return fail("Unknown booking.");
          const status = z
            .enum(["approved", "declined", "cancelled", "rescheduled", "notes"])
            .parse(d.status);
          b = {
            ...old,
            notes: z
              .string()
              .max(2000)
              .parse(d.notes ?? old.notes ?? ""),
          };
          if (status === "notes") {
            tx.set(db.doc("bookingRequests/" + b.id), b);
            audit("Booking notes", b.id);
            return { id: b.id };
          }
          if (
            !["pending", "approved", "rescheduled"].includes(old.status) ||
            (["approved", "declined"].includes(status) &&
              old.status !== "pending")
          )
            fail("Invalid booking transition.");
          b.status = status;
          b.holdUntil = 0;
          if (status === "rescheduled") {
            b.start = z.number().int().parse(d.start);
            b.end = b.start + b.duration * 60000;
          }
        }
        const eventId = "booking-" + b.id;
        if (["pending", "approved", "rescheduled"].includes(b.status)) {
          const times = project(
            dateOf(b.start, tz),
            s.rules,
            s.events.filter((e) => e.id !== eventId),
            s.bookings.filter((x) => x.id !== b.id),
            b.duration,
            now,
          );
          if (!times.slots.includes(b.start))
            fail("This slot is no longer available.");
          if (b.status !== "pending")
            tx.set(
              db.doc("events/" + eventId),
              event.parse({
                id: eventId,
                title: b.purpose,
                start: new Date(b.start).toISOString(),
                end: new Date(b.end).toISOString(),
                timezone: tz,
                category: "Meeting",
                visibility: "private",
              }),
            );
        } else tx.delete(db.doc("events/" + eventId));
        tx.set(db.doc("bookingRequests/" + b.id), b);
        messages(tx, b, "Meeting " + b.status, s.rules.ownerEmails);
        audit("Booking " + b.status, b.id);
        return { id: b.id, status: b.status };
      }
      if (action === "settings" || action === "profile") {
        if (d.revision !== s.revision)
          fail("Schedule changed. Refresh before saving.");
        tx.set(
          db.doc("settings/" + (action === "settings" ? "rules" : "profile")),
          action === "settings"
            ? settings.parse(d.value)
            : profile.parse(d.value),
        );
        audit("Updated " + action, action);
        return { saved: true };
      }
      if (action === "notification") {
        const ids = z.array(id).max(200).parse(d.ids);
        for (const i of ids) {
          const ref = db.doc("notifications/" + i);
          if (d.delete === true) tx.delete(ref);
          else tx.update(ref, { read: true });
        }
        return { saved: true };
      }
      if (action === "preview" || action === "apply") {
        const file = pack.parse(d.file),
          mode = z
            .enum(["merge", "add", "range", "replace"])
            .parse(d.mode ?? "merge");
        const current = new Map(s.events.map((e) => [e.id, e])),
          changes = new Map<string, Event | null>(),
          seen = new Set<string>();
        const from = mode === "range" ? day.parse(d.from) : "",
          to = mode === "range" ? day.parse(d.to) : "";
        if (mode === "range" && from > to) fail("Invalid replacement range.");
        const within = (e: Event) =>
          occurrences(e).every(
            (i) => dateOf(i.start, tz) >= from && dateOf(i.end - 1, tz) <= to,
          );
        for (const e of file.events) {
          if (seen.has(e.id) || e.id.startsWith("booking-"))
            fail("Duplicate or reserved event ID.");
          seen.add(e.id);
          if (
            mode === "range" &&
            (!within(e) || (current.has(e.id) && !within(current.get(e.id)!)))
          )
            fail("Series crosses the replacement range.");
          if (mode === "add" && current.has(e.id))
            fail("Event ID already exists.");
          if (JSON.stringify(current.get(e.id)) !== JSON.stringify(e))
            changes.set(e.id, e);
        }
        const deletions = new Set(file.deleteIds);
        if (mode === "range" || mode === "replace")
          for (const e of s.events)
            if (
              !seen.has(e.id) &&
              !e.id.startsWith("booking-") &&
              (mode === "replace" || within(e))
            )
              deletions.add(e.id);
        for (const i of deletions) {
          if (
            mode === "add" ||
            !current.has(i) ||
            seen.has(i) ||
            i.startsWith("booking-") ||
            (mode === "range" && !within(current.get(i)!))
          )
            fail("Invalid deletion.");
          changes.set(i, null);
        }
        if (changes.size > 350) fail("Split this import into smaller batches.");
        const occupied = s.events
          .filter((e) => !changes.has(e.id))
          .flatMap(occurrences)
          .concat(
            s.bookings.filter(
              (b) => b.status === "pending" && b.holdUntil > now,
            ),
          );
        for (const e of changes.values())
          if (e)
            for (const i of occurrences(e)) {
              if (occupied.some((o) => overlaps(o, i)))
                fail(
                  "Conflict for " +
                    e.title +
                    " at " +
                    new Date(i.start).toISOString(),
                );
              occupied.push(i);
            }
        const diff = Array.from(changes, ([id, after]) => ({
          id,
          before: current.get(id) ?? null,
          after,
        }));
        const token = hash(JSON.stringify([s.revision, mode, from, to, diff]));
        if (action === "apply") {
          if (
            d.token !== token ||
            (mode === "replace" && d.confirm !== "REPLACE ALL")
          )
            fail("Review the current changes before applying.");
          for (const [id, e] of changes) {
            const ref = db.doc("events/" + id);
            if (e) tx.set(ref, e);
            else tx.delete(ref);
          }
          audit("Schedule import", Array.from(changes.keys()).join(","));
        }
        return { diff, token };
      }
      throw new HttpsError("invalid-argument", "Unknown operation.");
    });
  } catch (err) {
    if (err instanceof ZodError)
      throw new HttpsError(
        "invalid-argument",
        err.issues.map((i) => i.path.join(".") + " " + i.message).join(", "),
      );
    throw err;
  }
});
export const deliver = onSchedule(
  { schedule: "every 5 minutes", region: "asia-south1", secrets: [key] },
  async () => {
    const now = Date.now();
    const upcoming = await db
      .collection("bookingRequests")
      .where("start", ">", now)
      .where("start", "<=", now + 3600000)
      .get();
    for (const doc of upcoming.docs)
      await db.runTransaction(async (tx) => {
        const b = (await tx.get(doc.ref)).data() as Booking & {
          remindedStart?: number;
        };
        if (
          !["approved", "rescheduled"].includes(b.status) ||
          b.remindedStart === b.start
        )
          return;
        const rules = await tx.get(db.doc("settings/rules"));
        messages(tx, b, "Upcoming meeting", rules.get("ownerEmails") !== false);
        tx.update(doc.ref, { remindedStart: b.start });
      });
    const queue = await db
      .collection("mail")
      .where("sent", "==", false)
      .limit(100)
      .get();
    for (const m of queue.docs) {
      const { to, subject, text } = m.data();
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + key.value(),
          "Content-Type": "application/json",
          "Idempotency-Key": m.id,
        },
        body: JSON.stringify({
          from: process.env.MAIL_FROM,
          to,
          subject,
          text,
        }),
      });
      if (response.ok) await m.ref.update({ sent: true });
      else await m.ref.update({ lastStatus: response.status });
    }
  },
);
