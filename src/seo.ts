export const siteName = "Reshwanth Schedule";
export const origin = "https://reshh.damayanticrest.online";
export const pages = {
  "/": {
    title: siteName,
    description:
      "Browse Reshwanth’s daily timetable, explore the calendar and check meeting availability.",
  },
  "/calendar": {
    title: "Calendar | " + siteName,
    description:
      "Explore Reshwanth’s calendar by day, week or month and choose a date to check published availability.",
  },
  "/meet": {
    title: "Request a Meeting | " + siteName,
    description:
      "Check whether meeting requests are open and find available appointment times with Reshwanth.",
  },
  "/about": {
    title: "About | " + siteName,
    description:
      "Learn about Reshwanth and explore the personal schedule and meeting portal.",
  },
  "/admin": {
    title: "Owner Sign-in | " + siteName,
    description: "Owner access to schedule management.",
  },
};
export type Page = keyof typeof pages;
export function canonical(path: Page) {
  return origin + (path === "/" ? "/" : path + "/");
}
export function metadata(path: Page) {
  const { title, description } = pages[path];
  return {
    "name:description": description,
    "name:robots": path === "/admin" ? "noindex,nofollow" : "index,follow",
    "property:og:title": title,
    "property:og:description": description,
    "property:og:url": canonical(path),
    "property:og:type": "website",
    "property:og:site_name": siteName,
    "property:og:image": origin + "/schedule-card.png",
    "name:twitter:card": "summary_large_image",
    "name:twitter:title": title,
    "name:twitter:description": description,
    "name:twitter:image": origin + "/schedule-card.png",
  };
}
