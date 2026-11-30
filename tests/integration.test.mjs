import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(
  new URL("../functions/package.json", import.meta.url),
);
test(
  "Firestore transaction, privacy, booking lifecycle and reviewed imports",
  { skip: !process.env.FIRESTORE_EMULATOR_HOST },
  async () => {
    process.env.GCLOUD_PROJECT = "demo-reshh";
    process.env.OWNER_UID = "test-owner";
    const { portal } = require("./lib/index.js"),
      { DateTime } = require("luxon");
    const invoke = (action, data = {}, owner = true) =>
      portal.run({
        data: { action, ...data },
        auth: owner ? { uid: "test-owner" } : undefined,
        rawRequest: { ip: "127.0.0.1" },
      });
    const endpoint = "http://" + process.env.FIRESTORE_EMULATOR_HOST;
    assert(
      (
        await fetch(
          endpoint +
            "/emulator/v1/projects/demo-reshh/databases/(default)/documents",
          { method: "DELETE" },
        )
      ).ok,
    );
    await assert.rejects(invoke("owner", {}, false));
    const t = DateTime.now()
        .setZone("Asia/Kolkata")
        .plus({ weeks: 1 })
        .startOf("week")
        .plus({ hours: 10 }),
      date = t.toISODate();
    const booking = {
      start: +t,
      duration: 30,
      name: "Test Visitor",
      email: "test@example.org",
      organization: "",
      message: "",
      purpose: "Review",
      format: "Online",
    };
    const requests = await Promise.allSettled([
      invoke("request", { booking }, false),
      invoke(
        "request",
        { booking: { ...booking, email: "other@example.org" } },
        false,
      ),
    ]);
    assert.equal(requests.filter((r) => r.status === "fulfilled").length, 1);
    const ref = requests.find((r) => r.status === "fulfilled").value.id;
    await invoke("decision", { id: ref, status: "approved" });
    const cal = () => invoke("calendar", { date, duration: 30 }, false);
    assert.equal((await cal()).days[0].events[0].title, "Busy");
    await invoke("decision", {
      id: ref,
      status: "rescheduled",
      start: +t.plus({ hours: 1 }),
    });
    assert((await cal()).days[0].slots.includes(+t));
    await invoke("decision", { id: ref, status: "cancelled" });
    const b = await invoke("request", { booking }, false);
    await invoke("decision", { id: b.id, status: "declined" });
    assert((await cal()).days[0].slots.includes(+t));
    const file = {
      schemaVersion: 1,
      timezone: "Asia/Kolkata",
      events: [
        {
          id: "first",
          start: t.toISO(),
          end: t.plus({ minutes: 40 }).toISO(),
          title: "Secret",
          visibility: "hidden",
        },
      ],
    };
    const apply = async (params) => {
      const p = await invoke("preview", params);
      await invoke("apply", { ...params, token: p.token });
    };
    await apply({ file });
    assert(!JSON.stringify(await cal()).includes("Secret"));
    assert(!(await cal()).days[0].slots.includes(+t));
    await assert.rejects(
      invoke("preview", {
        file: { ...file, events: [{ ...file.events[0], id: "other" }] },
      }),
    );
    file.events[0].title = "Edited";
    await apply({ file });
    await apply({
      mode: "range",
      from: date,
      to: date,
      file: { ...file, events: [] },
    });
    assert.equal((await invoke("owner")).events.length, 0);
    const res = await fetch(
      endpoint +
        "/v1/projects/demo-reshh/databases/(default)/documents/settings/revision",
    );
    assert.equal(res.status, 403);
  },
);
