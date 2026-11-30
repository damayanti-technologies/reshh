# Reshwanth's schedule

A personal timetable, calendar, meeting-request portal and editable public profile. The private workspace lives at /admin. The first visit to an unconfigured installation shows a setup state. No timetable entries are seeded.

## Project layout

- src/main.tsx implements public navigation, date views, timeline, booking and profile.
- src/owner.tsx implements the authenticated owner workspace and reviewed changes.
- src/api.ts initializes Firebase, App Check, callable requests and calendar downloads.
- functions/src/engine.ts and recurrence.ts validate data, expand finite series, calculate intervals and sanitize public output.
- functions/src/index.ts provides the callable API, transactional mutations and email delivery.
- firestore.rules denies direct client access. firebase.json configures Hosting, Functions and Firestore.
- tests contains interval tests and a Firestore emulator integration suite.
- AI_SCHEDULE_WORKFLOW.md, schedule.schema.json and examples/ document reviewed imports and authenticated agent access.

## Homepage intro

The intro uses the temporary R calendar-clock mark at `src/assets/schedule-logo-fallback.svg`. Add the original artwork as `src/assets/schedule-logo.png` or use the same basename with a WebP, JPEG, or SVG extension to use it automatically. Set `VITE_SITE_INTRO` before building. The default `session` plays once per tab session. Use `off` to disable the intro or `always` to play on every direct homepage load. Reduced-motion preferences and direct links to calendar dates bypass the intro.

## Firebase and deployment

1. Install Node 22 and firebase-tools. Run npm ci and npm --prefix functions ci.
2. Create a Firebase project on the Blaze plan, register a Web app, create the default Firestore database and enable email/password Authentication. Create the owner manually under Authentication → Users. Record the UID. The backend checks this UID on every private action.
3. Under App Check register the Web app with reCAPTCHA Enterprise. Add the Hosting and custom domains to the site key. Add the domains under Firebase Authentication → Authorized domains.
4. Copy .env.example to .env.local. Fill the Web app configuration and Enterprise site key. Vite embeds these public identifiers at build time.
5. Copy functions/.env.example to functions/.env.PROJECT_ID, substituting the actual project ID. Fill OWNER_UID, OWNER_EMAIL and MAIL_FROM. Verify the sender domain in Resend and publish its supplied DNS records. Store the Resend API key using firebase functions:secrets:set RESEND_API_KEY --project PROJECT_ID.
6. Run npm --prefix functions run build, npm run build and npm test. Run firebase deploy --only firestore:rules,functions,hosting --project PROJECT_ID. The callable and scheduled function run in asia-south1. The scheduled worker processes the email outbox every five minutes. Check Cloud Scheduler, function logs and the provider delivery console after deployment.
7. For a custom domain use Firebase Hosting → Add custom domain. Copy Firebase's exact verification and routing records to your DNS provider. Wait for verified DNS and certificate provisioning. Add the domain to the App Check key and Auth domains and test sign-in, booking, approval and delivery.

## Data and booking policy

Private Firestore collections include events, bookingRequests, settings, auditLogs, notifications, mail and limits. Clients use a single App Check protected callable. Public calendar output contains allowlisted event fields and free intervals. Hidden events contribute only to occupied time. Private commitments expose only times and Busy. Public projections are computed on demand to reflect the latest committed writes and expired holds. This implementation reads the personal schedule in a transaction and is intended for one owner.

Instants in schedule files have explicit offsets. Bookings store epoch milliseconds. Asia/Kolkata is the initial timezone. Working hours start at 09:00–17:00 Monday through Friday and can be edited in Settings. Hours are ordered Monday through Sunday. A null weekday disables booking. Holidays use local ISO dates. Notice, before/after buffers, durations and hold are minutes. Horizon is days. Set hold to zero for competing pending requests with approval-time revalidation. Approval is always required. A pending hold defaults to 15 minutes and expires at read time. Expiry releases the slot while the request remains available for review. All schedule mutations share a transaction revision to serialize competing writes.

Approval and rescheduling create private meeting events. Decisions, notifications, audit records and outbox messages commit together. The worker uses per-message provider idempotency keys. Check failed outbox entries for provider response codes. Public request limits apply per email and IP per hour. No public booking lookup is enabled.

## Administration and verification

Profile and booking settings use validated JSON editors. The profile supports HTTPS photos, links and project images. Toggle a project's visible field to publish it. Events, working hours, imports, notifications and meeting decisions take effect for subsequent public fetches. JSON schedule exports include editable series, with managed bookings handled under Requests. Date-range JSON exports include entire series touching the interval. ICS exports use individual occurrences.

The integration suite clears the disposable demo-reshh emulator database. Run npm --prefix functions run build, then firebase emulators:exec --only firestore --project demo-reshh "npm test". The suite exercises owner authorization in the callable handler, public projection, conflict retries, booking decisions, imports and Firestore rule denial. Hosted Auth, real App Check attestations and actual email delivery require an authorized Firebase project and verified sender.
