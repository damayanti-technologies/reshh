// Supply short-lived credentials through the process environment.
import { readFile } from "node:fs/promises";
const [action, path] = process.argv.slice(2);
if (!["owner", "preview", "apply"].includes(action))
  throw Error("Choose owner, preview or apply.");
const {
  FIREBASE_PROJECT_ID: project,
  OWNER_ID_TOKEN: token,
  APP_CHECK_TOKEN: appCheck,
} = process.env;
if (!project?.match(/^[a-z][a-z0-9-]+$/) || !token || !appCheck)
  throw Error(
    "Configure a project and short-lived owner and App Check tokens.",
  );
const input = path ? JSON.parse(await readFile(path, "utf8")) : {};
const result = await fetch(
  "https://asia-south1-" + project + ".cloudfunctions.net/portal",
  {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "X-Firebase-AppCheck": appCheck,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ data: { ...input, action } }),
  },
);
if (!result.ok)
  throw Error(
    "Schedule request failed: " +
      result.status +
      " " +
      (await result.json()).error?.message,
  );
console.log(JSON.stringify((await result.json()).result, null, 2));
