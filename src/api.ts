import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFunctions, httpsCallable } from "firebase/functions";
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
} from "firebase/app-check";
const env = import.meta.env;
export const ready = !!(
  env.VITE_FIREBASE_API_KEY &&
  env.VITE_FIREBASE_PROJECT_ID &&
  env.VITE_FIREBASE_APP_ID &&
  env.VITE_FIREBASE_AUTH_DOMAIN &&
  env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY
);
const app = ready
  ? initializeApp({
      apiKey: env.VITE_FIREBASE_API_KEY,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      appId: env.VITE_FIREBASE_APP_ID,
    })
  : null;
if (app)
  initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(
      env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY,
    ),
    isTokenAutoRefreshEnabled: true,
  });
export const auth = app ? getAuth(app) : null;
const fn = app
  ? httpsCallable(getFunctions(app, "asia-south1"), "portal")
  : null;
export async function call(
  action: string,
  data: Record<string, unknown> = {},
): Promise<any> {
  if (!fn) throw Error("Firebase setup required.");
  return (await fn({ action, ...data })).data;
}
export function download(name: string, body: string, type: string) {
  const a = document.createElement("a"),
    url = URL.createObjectURL(new Blob([body], { type }));
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function ics(events: { title: string; start: number; end: number }[]) {
  const stamp = (t: number) =>
    new Date(t)
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
  const escape = (s: string) =>
    s
      .replace(/\\/g, "\\\\")
      .replace(/\r?\n/g, "\\n")
      .replace(/[,;]/g, (m) => "\\" + m);
  download(
    "schedule.ics",
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Reshwanth//Schedule//EN",
      ...events.flatMap((e) => [
        "BEGIN:VEVENT",
        "UID:" + crypto.randomUUID() + "@reshh",
        "DTSTAMP:" + stamp(Date.now()),
        "DTSTART:" + stamp(e.start),
        "DTEND:" + stamp(e.end),
        "SUMMARY:" + escape(e.title),
        "END:VEVENT",
      ]),
      "END:VCALENDAR",
      "",
    ].join("\r\n"),
    "text/calendar",
  );
}
