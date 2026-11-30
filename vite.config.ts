import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { canonical, metadata, origin, pages, type Page } from "./src/seo";
const routes = Object.keys(pages) as Page[];
function render(template: string, path: Page) {
  const tags = Object.entries(metadata(path)).map(([key, value]) => {
    const i = key.indexOf(":");
    return (
      "<meta " +
      key.slice(0, i) +
      '="' +
      key.slice(i + 1) +
      '" content="' +
      value +
      '">'
    );
  });
  const schema = {
    "@context": "https://schema.org",
    "@type": path === "/" ? "WebSite" : "WebPage",
    name: pages[path].title,
    url: canonical(path),
  };
  return template
    .replace(
      /<title>.*?<\/title>/,
      "<title>" +
        pages[path].title +
        "</title>\n" +
        tags.join("\n") +
        '\n<link rel="canonical" href="' +
        canonical(path) +
        '"><script type="application/ld+json">' +
        JSON.stringify(schema) +
        "</script>",
    )
    .replace(
      '<div id="root"></div>',
      '<div id="root"><main><h1>' +
        pages[path].title.split(" | ")[0] +
        "</h1><p>" +
        pages[path].description +
        '</p><nav aria-label="Main navigation"><a href="/">Home</a> · <a href="/calendar/">Calendar</a> · <a href="/meet/">Meet</a> · <a href="/about/">About</a></nav></main></div>',
    );
}
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "public-page-metadata",
      enforce: "post",
      generateBundle(_, bundle) {
        const entry = bundle["index.html"];
        if (entry?.type !== "asset") this.error("Missing HTML entry");
        const template = String(entry.source);
        entry.source = render(template, "/");
        for (const path of routes.filter((p) => p !== "/"))
          this.emitFile({
            type: "asset",
            fileName: path.slice(1) + "/index.html",
            source: render(template, path),
          });
        this.emitFile({
          type: "asset",
          fileName: "robots.txt",
          source:
            "User-agent: *\nAllow: /\nSitemap: " + origin + "/sitemap.xml\n",
        });
        this.emitFile({
          type: "asset",
          fileName: "sitemap.xml",
          source:
            '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
            routes
              .filter((p) => p !== "/admin")
              .map((p) => "<url><loc>" + canonical(p) + "</loc></url>")
              .join("") +
            "</urlset>",
        });
      },
    },
  ],
});
