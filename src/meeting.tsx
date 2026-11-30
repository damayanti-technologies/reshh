import { isPublishedTimeFree, publishedDay } from "./publishedDay";
import { useEffect, useState } from "react";
import { DateTime } from "luxon";

export function whatsappRequest(
  fields: FormData,
  start: DateTime,
  duration: number,
  reference?: string,
) {
  const details = [
    ["Name", fields.get("name")],
    ["Date", start.toFormat("cccc, d LLLL yyyy")],
    ["Start time", start.toFormat("h:mm a") + " IST"],
    ["Duration", duration + " minutes"],
    ["Format", fields.get("format")],
    ["Reason", fields.get("purpose")],
    ["Email", fields.get("email")],
    ["Organization", fields.get("organization")],
    ["Additional message", fields.get("message")],
    ["Booking reference", reference],
  ];
  const text = [
    "Hi Reshwanth, I’d like to request a meeting.",
    "",
    ...details
      .filter(([, v]) => String(v ?? "").trim())
      .map(([k, v]) => "• " + k + ": " + String(v).trim()),
  ].join("\n");
  return "https://wa.me/918008226037?text=" + encodeURIComponent(text);
}

export function MeetingDetails() {
  return (
    <>
      <label>
        Full name
        <input name="name" autoComplete="name" required maxLength={100} />
      </label>
      <label>
        Email
        <input
          type="email"
          name="email"
          autoComplete="email"
          required
          maxLength={254}
        />
      </label>
      <label>
        Meeting format
        <select name="format">
          <option>Online</option>
          <option>In-person</option>
          <option>Other</option>
        </select>
      </label>
      <label>
        Reason for meeting
        <textarea name="purpose" required rows={2} maxLength={1000} />
      </label>
      <details>
        <summary>Additional details (optional)</summary>
        <label>
          Organization
          <input
            name="organization"
            autoComplete="organization"
            maxLength={160}
          />
        </label>
        <label>
          Additional message
          <textarea name="message" rows={2} maxLength={500} />
        </label>
      </details>
    </>
  );
}

export function WhatsAppForm({ date }: { date: string }) {
  const [error, setError] = useState(""),
    [link, setLink] = useState("");
  useEffect(() => {
    setLink("");
    setError("");
  }, [date]);
  return (
    <form
      onChange={() => {
        setError("");
        setLink("");
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const fields = new FormData(e.currentTarget),
          start = DateTime.fromISO(date + "T" + fields.get("time"), {
            zone: "Asia/Kolkata",
          });
        if (!start.isValid || start.toMillis() <= Date.now()) {
          setError("Choose a future date and time in India.");
          return;
        }
        if (!isPublishedTimeFree(start, Number(fields.get("duration")))) {
          setError(
            "That meeting overlaps personal work. Choose a time and duration within a free period.",
          );
          return;
        }
        const url = whatsappRequest(
          fields,
          start,
          Number(fields.get("duration")),
        );
        setLink(url);
        window.location.assign(url);
      }}
    >
      <p>
        <strong>Free time (IST)</strong> ·{" "}
        {publishedDay(date)
          .free.map((i) => {
            const format = (ms: number) =>
              DateTime.fromMillis(ms, { zone: "Asia/Kolkata" }).toFormat(
                "HH:mm",
              );
            return i.end - i.start === 86400000
              ? "All day"
              : format(i.start) +
                  "–" +
                  (format(i.end) === "00:00" ? "24:00" : format(i.end));
          })
          .join(", ")}
      </p>
      <div className="group">
        <label>
          Preferred time (IST)
          <input type="time" name="time" required />
        </label>
        <label>
          Duration
          <select name="duration" defaultValue="30">
            {[15, 30, 45, 60].map((d) => (
              <option value={d} key={d}>
                {d} minutes
              </option>
            ))}
          </select>
        </label>
      </div>
      <MeetingDetails />
      <p>
        WhatsApp opens with your details. Tap Send to ask Reshwanth to confirm
        the time.
      </p>
      <button className="primary" type="submit">
        Continue to WhatsApp
      </button>
      {error && <p role="alert">{error}</p>}
      {link && (
        <p>
          <a href={link}>Open your WhatsApp draft</a>
        </p>
      )}
    </form>
  );
}
