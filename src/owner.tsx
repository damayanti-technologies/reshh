import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  User,
} from "firebase/auth";
import { DateTime } from "luxon";
import { occurrences } from "../functions/src/recurrence";
import { auth, call, download, ics } from "./api";
const tabs = [
  "Overview",
  "Schedule",
  "Requests",
  "Notifications",
  "Profile",
  "Settings",
  "Import and export",
  "Activity history",
];
export function Admin() {
  const [user, login] = useState<User | null>(null),
    [s, state] = useState<any>(),
    [tab, go] = useState("Overview"),
    [msg, message] = useState(""),
    [busy, working] = useState(false),
    [query, search] = useState(""),
    [filter, status] = useState(""),
    [draft, edit] = useState<any>(),
    [raw, write] = useState(""),
    [mode, modeSet] = useState("merge"),
    [preview, review] = useState<any>(),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [confirmation, setConfirm] = useState("");
  const refresh = async () => state(await call("owner"));
  async function run(fn: () => Promise<unknown>) {
    working(true);
    message("");
    try {
      await fn();
    } catch (e) {
      message((e as Error).message);
    } finally {
      working(false);
    }
  }
  useEffect(
    () =>
      auth
        ? onAuthStateChanged(auth, (u) => {
            login(u);
            state(undefined);
            if (u) void run(refresh);
          })
        : undefined,
    [],
  );
  if (!auth)
    return (
      <main>
        <h1>Owner sign-in</h1>
        <section>
          Connect Firebase Authentication to open the owner workspace.
        </section>
      </main>
    );
  if (!s)
    return (
      <main>
        <h1>Owner sign-in</h1>
        <section>
          {user ? (
            <button onClick={() => signOut(auth!)}>Sign out</button>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void run(() =>
                  signInWithEmailAndPassword(
                    auth!,
                    String(f.get("email")),
                    String(f.get("password")),
                  ),
                );
              }}
            >
              <label>
                Email
                <input name="email" type="email" required />
              </label>
              <label>
                Password
                <input name="password" type="password" required />
              </label>
              <button disabled={busy}>Sign in</button>
            </form>
          )}
          {msg}
        </section>
      </main>
    );
  const tz = s.rules.timezone,
    fmt = (ms: number) =>
      DateTime.fromMillis(ms, { zone: tz }).toFormat("dd LLL yyyy HH:mm"),
    today = DateTime.now().setZone(tz).toISODate()!;
  const file = (events: any[], deleteIds: string[] = []) => ({
    schemaVersion: 1,
    timezone: tz,
    events,
    deleteIds,
  });
  function open(t: string) {
    go(t);
    edit(null);
    review(null);
    search("");
    status("");
    write(
      t === "Settings"
        ? JSON.stringify(s.rules, null, 2)
        : t === "Profile"
          ? JSON.stringify(s.profile, null, 2)
          : "",
    );
  }
  async function stage(f: any, m = "merge") {
    const params = { file: f, mode: m, from, to };
    const result = await call("preview", params);
    review({ ...result, params });
    setConfirm("");
  }
  const blank = (block = false) => ({
    id: crypto.randomUUID(),
    title: block ? "Blocked time" : "",
    start: DateTime.now()
      .setZone(tz)
      .startOf("hour")
      .plus({ hours: 1 })
      .toISO(),
    end: DateTime.now().setZone(tz).startOf("hour").plus({ hours: 2 }).toISO(),
    timezone: tz,
    category: block ? "Blocked" : s.rules.categories[0],
    visibility: "private",
    description: "",
    location: "",
    internalNotes: "",
    recurrence: null,
  });
  const matches = (v: any) =>
    JSON.stringify(v).toLowerCase().includes(query.toLowerCase());
  const [rangeStart, rangeEnd] = [
    from ? +DateTime.fromISO(from, { zone: tz }) : -Infinity,
    to ? +DateTime.fromISO(to, { zone: tz }).plus({ days: 1 }) : Infinity,
  ];
  const inRange = (i: { start: number; end: number }) =>
    i.start < rangeEnd && i.end > rangeStart;
  const exportEvents = s.events.filter(
    (e: any) => !e.id.startsWith("booking-") && occurrences(e).some(inRange),
  );
  const exportTimes = s.events.flatMap((e: any) =>
    occurrences(e)
      .filter(inRange)
      .map((i) => ({ ...i, title: e.title })),
  );
  return (
    <main>
      <div className="row">
        <h1>Owner workspace</h1>
        <button onClick={() => signOut(auth!)}>Sign out</button>
      </div>
      <small>
        {user?.email} · {tz}
      </small>
      <div className="tabs">
        {tabs.map((t) => (
          <button
            className={tab === t ? "selected" : ""}
            onClick={() => open(t)}
            key={t}
          >
            {t}
          </button>
        ))}
      </div>
      <section>
        <h2>{tab}</h2>
        {msg && <p role="alert">{msg}</p>}
        {["Overview", "Schedule"].includes(tab) && (
          <>
            <div className="group">
              <button onClick={() => edit(blank())}>Add event</button>
              <button onClick={() => edit(blank(true))}>Block time</button>
              <Link to="/calendar">Calendar</Link>
            </div>
            {tab === "Overview" && (
              <p>
                {s.bookings.filter((b: any) => b.status === "pending").length}{" "}
                requests awaiting review
              </p>
            )}
            <label>
              Search events
              <input value={query} onChange={(e) => search(e.target.value)} />
            </label>
            {s.events
              .filter(matches)
              .filter(
                (e: any) =>
                  tab === "Schedule" ||
                  e.end.slice(0, 10) >= today ||
                  e.recurrence?.until >= today,
              )
              .sort((a: any, b: any) => a.start.localeCompare(b.start))
              .map((e: any) => (
                <article key={e.id}>
                  <div>
                    <strong>{e.title}</strong>
                    <small>
                      {fmt(Date.parse(e.start))} · {e.visibility}
                    </small>
                  </div>
                  {!e.id.startsWith("booking-") && (
                    <button onClick={() => edit({ ...e })}>Edit</button>
                  )}
                </article>
              ))}
            {draft && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const { sourceSeries, ...entry } = draft;
                  void run(() =>
                    stage(file(sourceSeries ? [sourceSeries, entry] : [entry])),
                  );
                }}
              >
                <h3>Event details</h3>
                {[
                  "title",
                  "start",
                  "end",
                  "timezone",
                  "category",
                  "description",
                  "location",
                  "internalNotes",
                ].map((k) => (
                  <label key={k}>
                    {k}
                    <input
                      required={[
                        "title",
                        "start",
                        "end",
                        "timezone",
                        "category",
                      ].includes(k)}
                      value={draft[k]}
                      onChange={(e) => edit({ ...draft, [k]: e.target.value })}
                    />
                  </label>
                ))}
                <label>
                  Visibility
                  <select
                    value={draft.visibility}
                    onChange={(e) =>
                      edit({ ...draft, visibility: e.target.value })
                    }
                  >
                    {["public", "private", "hidden"].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                {[
                  "showTitle",
                  "showCategory",
                  "showDescription",
                  "showLocation",
                ].map((k) => (
                  <label key={k}>
                    <input
                      type="checkbox"
                      checked={
                        draft[k] ?? ["showTitle", "showCategory"].includes(k)
                      }
                      onChange={(e) =>
                        edit({ ...draft, [k]: e.target.checked })
                      }
                    />
                    {k}
                  </label>
                ))}
                <label>
                  Recurrence
                  <select
                    value={draft.recurrence?.frequency || "none"}
                    onChange={(e) =>
                      edit({
                        ...draft,
                        recurrence:
                          e.target.value === "none"
                            ? null
                            : {
                                frequency: e.target.value,
                                until: draft.start.slice(0, 10),
                                weekdays: [],
                              },
                      })
                    }
                  >
                    {["none", "daily", "weekly", "monthly"].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                {draft.recurrence && (
                  <>
                    <label>
                      Repeat through
                      <input
                        type="date"
                        value={draft.recurrence.until}
                        onChange={(e) =>
                          edit({
                            ...draft,
                            recurrence: {
                              ...draft.recurrence,
                              until: e.target.value,
                            },
                          })
                        }
                      />
                    </label>
                    <label>
                      Weekdays (Mon = 1, comma separated)
                      <input
                        defaultValue={draft.recurrence.weekdays.join(",")}
                        onChange={(e) =>
                          edit({
                            ...draft,
                            recurrence: {
                              ...draft.recurrence,
                              weekdays: e.target.value
                                .split(",")
                                .filter(Boolean)
                                .map(Number),
                            },
                          })
                        }
                      />
                    </label>
                  </>
                )}
                {draft.recurrence &&
                  s.events.some((e: any) => e.id === draft.id) && (
                    <label>
                      Single occurrence
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          const start = Number(e.target.value);
                          if (!start) return;
                          const original = s.events.find(
                              (e: any) => e.id === draft.id,
                            ),
                            excluded = {
                              ...original,
                              exceptions: [
                                ...original.exceptions,
                                DateTime.fromMillis(start, {
                                  zone: original.timezone,
                                }).toISODate(),
                              ],
                            };
                          edit({
                            ...draft,
                            id: crypto.randomUUID(),
                            recurrence: null,
                            start: new Date(start).toISOString(),
                            end: new Date(
                              start +
                                Date.parse(original.end) -
                                Date.parse(original.start),
                            ).toISOString(),
                            sourceSeries: excluded,
                          });
                        }}
                      >
                        <option value="">Edit entire series</option>
                        {occurrences(draft).map((i) => (
                          <option value={i.start} key={i.start}>
                            {fmt(i.start)}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                <div className="group">
                  <button disabled={busy}>Review event</button>
                  <button
                    type="button"
                    onClick={() => edit({ ...draft, id: crypto.randomUUID() })}
                  >
                    Duplicate
                  </button>
                  {draft.sourceSeries && (
                    <button
                      type="button"
                      onClick={() =>
                        run(() => stage(file([draft.sourceSeries])))
                      }
                    >
                      Review occurrence deletion
                    </button>
                  )}
                  {s.events.some((x: any) => x.id === draft.id) && (
                    <button
                      type="button"
                      onClick={() => run(() => stage(file([], [draft.id])))}
                    >
                      Review deletion
                    </button>
                  )}
                </div>
              </form>
            )}
          </>
        )}
        {tab === "Requests" && (
          <>
            <label>
              Search requests
              <input value={query} onChange={(e) => search(e.target.value)} />
            </label>
            <select
              aria-label="Filter status"
              value={filter}
              onChange={(e) => status(e.target.value)}
            >
              {[
                "",
                "pending",
                "approved",
                "declined",
                "rescheduled",
                "cancelled",
              ].map((v) => (
                <option value={v} key={v}>
                  {v || "All statuses"}
                </option>
              ))}
            </select>
            {s.bookings
              .filter(matches)
              .filter((b: any) => !filter || b.status === filter)
              .map((b: any) => (
                <details key={b.id}>
                  <summary>
                    {b.name} · {fmt(b.start)} · {b.status}
                  </summary>
                  <pre>{JSON.stringify(b, null, 2)}</pre>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget),
                        v = f.get("status");
                      void run(async () => {
                        await call("decision", {
                          id: b.id,
                          status: v,
                          notes: f.get("notes"),
                          ...(v === "rescheduled"
                            ? {
                                start: +DateTime.fromISO(
                                  String(f.get("start")),
                                  { zone: tz },
                                ),
                              }
                            : {}),
                        });
                        await refresh();
                      });
                    }}
                  >
                    <label>
                      Internal notes
                      <input name="notes" defaultValue={b.notes} />
                    </label>
                    <label>
                      Action
                      <select name="status">
                        {[
                          "notes",
                          "approved",
                          "declined",
                          "cancelled",
                          "rescheduled",
                        ].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      New time for rescheduling
                      <input name="start" type="datetime-local" />
                    </label>
                    <button disabled={busy}>Save decision</button>
                  </form>
                </details>
              ))}
          </>
        )}
        {["Profile", "Settings"].includes(tab) && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                await call(tab === "Settings" ? "settings" : "profile", {
                  value: JSON.parse(raw),
                  revision: s.revision,
                });
                await refresh();
                message("Saved.");
              });
            }}
          >
            <label>
              {tab} configuration (JSON)
              <textarea
                rows={18}
                value={raw}
                onChange={(e) => write(e.target.value)}
              />
            </label>
            <button disabled={busy}>Save changes</button>
          </form>
        )}
        {tab === "Notifications" && (
          <>
            <button
              onClick={() =>
                run(async () => {
                  await call("notification", {
                    ids: s.notifications.map((n: any) => n.id),
                  });
                  await refresh();
                })
              }
            >
              Mark all read
            </button>
            {s.notifications.map((n: any) => (
              <article key={n.id}>
                <span>
                  {n.action} · {n.reference}
                  {n.read ? "" : " · Unread"}
                </span>
                {["Read", "Delete"].map((v) => (
                  <button
                    key={v}
                    onClick={() =>
                      run(async () => {
                        await call("notification", {
                          ids: [n.id],
                          delete: v === "Delete",
                        });
                        await refresh();
                      })
                    }
                  >
                    {v}
                  </button>
                ))}
              </article>
            ))}
          </>
        )}
        {tab === "Activity history" &&
          s.audit.map((a: any) => (
            <p key={a.id}>
              {fmt(a.at)} · {a.action} · {a.target} · {a.actor}
            </p>
          ))}
        {tab === "Import and export" && (
          <>
            <div className="group">
              <label>
                From
                <input
                  type="date"
                  value={from}
                  onChange={(e) => {
                    setFrom(e.target.value);
                    review(null);
                  }}
                />
              </label>
              <label>
                Through
                <input
                  type="date"
                  value={to}
                  onChange={(e) => {
                    setTo(e.target.value);
                    review(null);
                  }}
                />
              </label>
            </div>
            <div className="group">
              <button
                onClick={() =>
                  download(
                    "schedule.json",
                    JSON.stringify(file(exportEvents), null, 2),
                    "application/json",
                  )
                }
              >
                Export JSON
              </button>
              <button onClick={() => ics(exportTimes)}>Export ICS</button>
            </div>
            <label>
              Upload schedule
              <input
                type="file"
                accept=".json"
                onChange={async (e) => {
                  review(null);
                  write((await e.target.files?.[0]?.text()) || "");
                }}
              />
            </label>
            <textarea
              aria-label="Schedule JSON"
              rows={8}
              value={raw}
              onChange={(e) => {
                write(e.target.value);
                review(null);
              }}
            />
            <label>
              Import mode
              <select
                value={mode}
                onChange={(e) => {
                  modeSet(e.target.value);
                  review(null);
                }}
              >
                {["merge", "add", "range", "replace"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <button
              disabled={busy}
              onClick={() => run(() => stage(JSON.parse(raw), mode))}
            >
              Review changes
            </button>
          </>
        )}
        {preview && (
          <div>
            <h3>Review {preview.diff.length} changes</h3>
            <pre>{JSON.stringify(preview.diff, null, 2)}</pre>
            {preview.params.mode === "replace" && (
              <label>
                Type REPLACE ALL
                <input
                  value={confirmation}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </label>
            )}
            <div className="group">
              <button
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await call("apply", {
                      ...preview.params,
                      token: preview.token,
                      confirm: confirmation,
                    });
                    review(null);
                    edit(null);
                    await refresh();
                    message("Changes applied.");
                  })
                }
              >
                Confirm and apply
              </button>
              <button onClick={() => review(null)}>Cancel</button>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
