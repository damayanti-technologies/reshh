# Schedule changes with Codex or Antigravity

Ordinary scheduling instructions change data. Leave application source and deployments alone.

## Through the owner portal

Sign in at /admin. Export JSON under Import and export. Keep the private file outside Git. Either agent can read this file when you intentionally share it. Resolve relative dates using the owner's timezone and the current date. Match existing IDs and occurrences, then describe the proposed times, visibility and conflicts. Clarify ambiguous people, dates and destructive changes before editing.

Use schedule.schema.json and examples/schedule.json. Supply absolute ISO times with offsets and an IANA timezone per event. Keep stable IDs when moving events. Private is the default. Daily, weekly and monthly series have an inclusive end date. Weekdays use Monday = 1. Exceptions skip local dates. To move an occurrence, add its original date to exceptions and add a standalone event with a new ID in the same file.

Upload the edited JSON or paste it into Import and export. Merge keeps omitted events. Add rejects existing IDs. deleteIds explicitly removes records. Range replacement removes omitted series wholly contained in the selected owner-local dates. Entire-schedule replacement requires typing REPLACE ALL. Bookings are managed under Requests. Review the before and after values, then confirm. Conflicts reject the whole operation. A competing schedule change invalidates the preview. Read the result and report the exact changes.

## Authenticated live workflow

An agent with an explicitly authorized owner browser session can use the same portal. An integration capable of obtaining a short-lived Firebase owner ID token and an attested App Check token can use scripts/schedule.mjs. Supply FIREBASE_PROJECT_ID, OWNER_ID_TOKEN and APP_CHECK_TOKEN through a protected environment. Never commit credentials or print their values. Without this integration use the reviewed file workflow.

Run node scripts/schedule.mjs owner to read current state privately. For a mutation, create a local payload with file (schedule envelope) and mode (normally merge). Run node scripts/schedule.mjs preview payload.json. Review the returned diff with the owner when needed. Add the returned token to the same payload and run node scripts/schedule.mjs apply payload.json. Range mode also takes from and to ISO dates. Replace mode takes confirm equal to REPLACE ALL. Confirm the applied diff and consult Activity history. Production database credentials are unnecessary.
