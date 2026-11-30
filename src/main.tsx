import { publishedDay } from "./publishedDay";
import { WhatsAppForm, MeetingDetails, whatsappRequest } from "./meeting";
import { canonical, metadata, pages, siteName, type Page } from "./seo";
import { SiteIntro, type IntroMode } from "./SiteIntro";
import fallbackIntroLogo from "./assets/schedule-logo-fallback.svg?url&no-inline";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  NavLink,
  Link,
  useLocation,
  useSearchParams,
} from "react-router-dom";
import { DateTime } from "luxon";
import {
  Clock3,
  ChevronLeft,
  ChevronRight,
  Moon,
  Sun,
  MapPin,
  CalendarPlus,
} from "lucide-react";
import { call, ready, ics } from "./api";
import { Admin } from "./owner";
import "./style.css";
const [customIntroLogo] = Object.values(
  import.meta.glob<string>("./assets/schedule-logo.{png,webp,jpg,jpeg,svg}", {
    eager: true,
    query: "?url&no-inline",
    import: "default",
  }),
);
const introSetting = import.meta.env.VITE_SITE_INTRO;
const introMode: IntroMode =
  introSetting === "off" || introSetting === "always"
    ? introSetting
    : "session";

function App() {
  const path = useLocation().pathname.replace(/\/+$/, "") || "/",
    [q, setQ] = useSearchParams(),
    [now, tick] = useState(Date.now()),
    [dark, theme] = useState(localStorage.theme === "dark"),
    [data, setData] = useState<any>(),
    [error, err] = useState(""),
    [refresh, reload] = useState(0),
    [duration, setDuration] = useState(0),
    [slot, select] = useState(0),
    [receipt, confirm] = useState(""),
    [sending, send] = useState(false),
    [submitError, setSubmitError] = useState("");
  const tz = "Asia/Kolkata",
    today = DateTime.fromMillis(now, { zone: tz }),
    day = DateTime.fromISO(q.get("date") || today.toISODate()!, { zone: tz }),
    date =
      day.isValid && day >= today.startOf("day")
        ? day.startOf("day")
        : today.startOf("day"),
    view =
      path === "/about"
        ? "month"
        : path === "/calendar"
          ? q.get("view") || "month"
          : "week",
    start =
      view === "month"
        ? date.startOf("month")
        : view === "week"
          ? date.minus({ days: date.weekday % 7 })
          : date.startOf("day"),
    firstDay = DateTime.max(start, today.startOf("day")),
    endDay =
      view === "month"
        ? date.endOf("month").startOf("day")
        : view === "week"
          ? start.plus({ days: 6 })
          : date,
    days = Math.round(endDay.diff(firstDay, "days").days) + 1;
  const value = date.toISODate()!,
    first = firstDay.toISODate()!,
    clock = (n: number) =>
      DateTime.fromMillis(n, {
        zone: tz,
      }).toFormat("HH:mm");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function sync() {
      clearTimeout(timer);
      const ms = Date.now();
      tick(ms);
      timer = setTimeout(sync, 60000 - (ms % 60000));
    }
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.theme = dark ? "dark" : "light";
  }, [dark]);
  const [loading, load] = useState(false);
  useEffect(() => {
    let active = true;
    setSubmitError("");
    err("");
    if (!ready || path.startsWith("/admin")) return;
    load(true);
    call("calendar", { date: first, days, ...(duration ? { duration } : {}) })
      .then((v) => {
        if (active) setData(v);
      })
      .catch((e) => active && err(e.message))
      .finally(() => active && load(false));
    return () => {
      active = false;
    };
  }, [first, days, duration, refresh, path, Math.floor(now / 60000)]);
  useEffect(() => {
    select(0);
  }, [first, value, duration, path]);
  const change = (d: string, v = view) =>
    setQ({ date: d < today.toISODate()! ? today.toISODate()! : d, view: v });
  const selected = ready
      ? data?.days.find((x: any) => x.date === value)
      : publishedDay(value),
    profile = data?.profile,
    items = selected
      ? [
          ...selected.events,
          ...selected.free.map((i: any) => ({
            ...i,
            title:
              !ready && i.end - i.start === 86400000
                ? "Free all day"
                : "Free time",
            free: true,
          })),
        ].sort((a, b) => a.start - b.start)
      : [];
  const nav = (n: number) => {
    const next =
      view === "week"
        ? start.plus({ weeks: n })
        : date.plus(view === "month" ? { months: n } : { days: n });
    change(next.toISODate()!);
  };
  useEffect(() => {
    const route = Object.hasOwn(pages, path) ? (path as Page) : "/";
    document.title = pages[route].title;
    for (const [key, value] of Object.entries(metadata(route))) {
      const i = key.indexOf(":");
      document
        .querySelector(
          "meta[" + key.slice(0, i) + '="' + key.slice(i + 1) + '"]',
        )
        ?.setAttribute("content", value);
    }
    document
      .querySelector('link[rel="canonical"]')
      ?.setAttribute("href", canonical(route));
    const schema = document.querySelector('script[type="application/ld+json"]');
    if (schema)
      schema.textContent = JSON.stringify({
        "@context": "https://schema.org",
        "@type": route === "/" ? "WebSite" : "WebPage",
        name: pages[route].title,
        url: canonical(route),
      });
  }, [path]);
  const setup = error ? (
    <div role="alert" className="notice">
      {error}
      <button onClick={() => reload(refresh + 1)}>Retry</button>
    </div>
  ) : loading ? (
    <p className="skeleton">Loading schedule…</p>
  ) : null;
  return (
    <>
      <SiteIntro
        logoUrl={customIntroLogo ?? fallbackIntroLogo}
        title={siteName}
        eligible={path === "/" && q.size === 0}
        mode={introMode}
      />
      <header>
        <Link className="brand" to="/">
          <b>R</b>
          Reshwanth Schedule
        </Link>
        <nav>
          {[
            ["/", "Home"],
            ["/calendar", "Calendar"],
            ["/meet", "Meet"],
            ["/about", "About"],
          ].map(([p, n]) => (
            <NavLink key={p} to={p} end>
              {n}
            </NavLink>
          ))}
        </nav>
        <button aria-label="Switch theme" onClick={() => theme(!dark)}>
          {dark ? <Sun /> : <Moon />}
        </button>
      </header>
      {path.startsWith("/admin") ? (
        <Admin />
      ) : (
        <main>
          <div className="intro">
            <div>
              <small>
                <span className="dot" />
                {today.toFormat("cccc, d LLLL yyyy")}
              </small>
              <h1>
                {path === "/about"
                  ? "About " + (profile?.name || "Reshwanth")
                  : path === "/meet"
                    ? "Request a meeting"
                    : path === "/calendar"
                      ? "Calendar"
                      : "Daily schedule"}
              </h1>
            </div>
            <div className="timepiece">
              <div className="dial" aria-hidden="true">
                <i
                  style={{
                    transform:
                      "rotate(" +
                      ((today.hour % 12) * 30 + today.minute / 2) +
                      "deg)",
                  }}
                />
                <i
                  style={{ transform: "rotate(" + today.minute * 6 + "deg)" }}
                />
              </div>
              <span className="clock">
                <Clock3 size={17} />
                {today.toFormat("HH:mm")} IST
              </span>
            </div>
          </div>
          {path === "/about" && (
            <section className="about-guide">
              <h2>Using the schedule</h2>
              <p>
                <strong>View a day.</strong> Pick a date in the calendar below
                to see its published schedule. All times are in India Standard
                Time.
              </p>
              <p>
                <strong>Book a meeting.</strong> Choose{" "}
                <Link to={"/meet?date=" + value}>Schedule a meeting</Link>,
                enter your preferred time and reason, then send the prepared
                WhatsApp message. Reshwanth will confirm the time with you.
              </p>
              {profile && (
                <>
                  {profile.photo && (
                    <img className="avatar" src={profile.photo} alt="" />
                  )}
                  <h2>{profile.headline || profile.name}</h2>
                  <p>{profile.bio}</p>
                  <p>{profile.about}</p>
                  <p>{profile.contact}</p>
                  {profile.links.map((l: any) => (
                    <a key={l.url} href={l.url}>
                      {l.label}{" "}
                    </a>
                  ))}
                  {profile.projects.map((p: any) => (
                    <article key={p.title}>
                      {p.image && (
                        <img className="avatar" src={p.image} alt="" />
                      )}
                      <small>{p.category}</small>
                      <h3>
                        <a href={p.url}>{p.title}</a>
                      </h3>
                      <p>{p.description}</p>
                    </article>
                  ))}
                </>
              )}
            </section>
          )}
          <div className="layout">
            <section>
              <div className="row">
                <h2>
                  {view === "week"
                    ? start.toLocaleString({
                        day: "numeric",
                        month: "short",
                        ...(start.year !== endDay.year
                          ? { year: "numeric" }
                          : {}),
                      }) +
                      " – " +
                      endDay.toFormat("d LLL yyyy")
                    : date.toFormat("LLLL yyyy")}
                </h2>
                <div className="group">
                  <button
                    disabled={start <= today.startOf("day")}
                    aria-label={"Previous " + view}
                    onClick={() => nav(-1)}
                  >
                    <ChevronLeft />
                  </button>
                  <button onClick={() => change(today.toISODate()!)}>
                    Today
                  </button>
                  <button aria-label={"Next " + view} onClick={() => nav(1)}>
                    <ChevronRight />
                  </button>
                </div>
              </div>
              {path === "/calendar" && (
                <div className="group">
                  {["day", "week", "month"].map((v) => (
                    <button
                      className={v === view ? "selected" : ""}
                      key={v}
                      onClick={() => change(value, v)}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              )}
              <div className="grid7">
                {Array.from({ length: view === "week" ? 7 : days }, (_, i) => {
                  const t = (view === "week" ? start : firstDay).plus({
                      days: i,
                    }),
                    d = t.toISODate()!;
                  return (
                    <button
                      className={d === value ? "selected" : ""}
                      key={d}
                      disabled={t < today.startOf("day")}
                      aria-label={t.toFormat("cccc, d LLLL yyyy")}
                      aria-pressed={d === value}
                      style={
                        view === "month" && i === 0
                          ? { gridColumnStart: (t.weekday % 7) + 1 }
                          : undefined
                      }
                      onClick={() => change(d)}
                    >
                      <small>{t.toFormat("ccc")}</small>
                      {t.day}
                    </button>
                  );
                })}
              </div>
              <div className="row">
                <h3>
                  {path === "/meet"
                    ? "Preferred date"
                    : date.toFormat("cccc, d LLLL")}
                </h3>
                <input
                  aria-label="Choose date"
                  type="date"
                  min={today.toISODate()!}
                  value={value}
                  onChange={(e) => e.target.value && change(e.target.value)}
                />
              </div>
              {(path !== "/meet" || ready) && setup}
              {path === "/meet" && !ready ? (
                <WhatsAppForm date={value} />
              ) : path === "/meet" ? (
                <>
                  {receipt ? (
                    <div role="status" className="notice">
                      Request received. Your pending booking reference is{" "}
                      {receipt}.{" "}
                      <button onClick={() => confirm("")}>New request</button>
                    </div>
                  ) : (
                    selected &&
                    ready &&
                    !loading &&
                    !error && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const fields = new FormData(e.currentTarget);
                          const form = Object.fromEntries(fields);
                          send(true);
                          setSubmitError("");
                          try {
                            const r = await call("request", {
                              booking: {
                                ...form,
                                start: slot,
                                duration: duration || data.durations[0],
                              },
                            });
                            confirm(r.id);
                            window.location.assign(
                              whatsappRequest(
                                fields,
                                DateTime.fromMillis(slot, { zone: tz }),
                                duration || data.durations[0],
                                r.id,
                              ),
                            );
                            reload(refresh + 1);
                          } catch (x) {
                            setSubmitError((x as Error).message);
                          } finally {
                            send(false);
                          }
                        }}
                      >
                        <label>
                          Duration
                          <select
                            value={duration || data.durations[0]}
                            onChange={(e) => setDuration(+e.target.value)}
                          >
                            {data.durations.map((d: number) => (
                              <option value={d} key={d}>
                                {d} minutes
                              </option>
                            ))}
                          </select>
                        </label>
                        <div className="slots">
                          {selected.slots.map((n: number) => (
                            <button
                              type="button"
                              key={n}
                              className={slot === n ? "selected" : ""}
                              onClick={() => select(n)}
                            >
                              {clock(n)}
                            </button>
                          ))}
                        </div>
                        {!selected.slots.length && (
                          <p>No appointment slots on this date.</p>
                        )}
                        {slot > 0 && (
                          <>
                            <MeetingDetails />
                            <button className="primary" disabled={sending}>
                              Submit meeting request
                            </button>
                          </>
                        )}
                        {submitError && <p role="alert">{submitError}</p>}
                      </form>
                    )
                  )}
                </>
              ) : (
                !setup && (
                  <>
                    {items.length === 0 && (
                      <p>
                        No published events or available periods for this date.
                      </p>
                    )}
                    {items.map((i, k) => (
                      <article className={i.end <= now ? "past" : ""} key={k}>
                        <time>
                          {clock(i.start)} –{" "}
                          {i.end === +date.plus({ days: 1 })
                            ? "24:00"
                            : clock(i.end)}
                        </time>
                        <div>
                          <strong>{i.title}</strong>
                          {i.start <= now && now < i.end && (
                            <small className="live">Now · {clock(now)}</small>
                          )}
                          <small>{i.category}</small>
                          {i.description && <p>{i.description}</p>}
                          {i.location && (
                            <p>
                              <MapPin size={14} /> {i.location}
                            </p>
                          )}
                        </div>
                      </article>
                    ))}
                    {selected?.events.length > 0 && (
                      <button onClick={() => ics(selected.events)}>
                        Export day (.ics)
                      </button>
                    )}
                  </>
                )
              )}
            </section>
            <aside>
              {path !== "/meet" && (
                <section className="meeting">
                  <CalendarPlus size={32} />
                  <h2>Meet with {profile?.name || "Reshwanth"}</h2>
                  <p>Suggest a time and send your details on WhatsApp.</p>
                  <Link className="primary" to={"/meet?date=" + value}>
                    Schedule a meeting
                  </Link>
                </section>
              )}
              <section>
                <h3>Availability calendar</h3>
                {selected && selected.date === today.toISODate() && (
                  <p>
                    {selected.free.some(
                      (i: any) => i.start <= now && now < i.end,
                    )
                      ? "Currently available"
                      : "Currently unavailable"}
                  </p>
                )}
                <Link to="/calendar">Open full calendar</Link>
              </section>
            </aside>
          </div>
        </main>
      )}
    </>
  );
}
// Preserve shared URLs from the initial hash-routed release.
if (/^#\/(calendar|meet|about|admin)?(\?|$)/.test(location.hash))
  history.replaceState(null, "", location.hash.slice(1));
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);
