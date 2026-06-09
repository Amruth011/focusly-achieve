// Generates public/sitemap.xml by parsing <Route path="..."> entries from src/App.tsx.
// Runs via predev/prebuild npm scripts so the sitemap stays in sync with the actual routes.

import { readFileSync, writeFileSync } from "fs";
import { resolve } from "path";

const BASE_URL = "https://focusly-achieve.lovable.app";

// Routes the crawler should not index.
const EXCLUDE = new Set<string>(["*", "/auth"]);

// Per-route hints (everything else gets sensible defaults).
const HINTS: Record<string, { changefreq?: string; priority?: string }> = {
  "/": { changefreq: "weekly", priority: "1.0" },
  "/about": { changefreq: "monthly", priority: "0.8" },
};

function extractRoutes(source: string): string[] {
  const re = /<Route\s+[^>]*path\s*=\s*["'`]([^"'`]+)["'`]/g;
  const out = new Set<string>();
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    const p = m[1].trim();
    if (!EXCLUDE.has(p) && !p.startsWith("/lovable")) out.add(p);
  }
  return Array.from(out);
}

function buildXml(paths: string[]): string {
  const today = new Date().toISOString().slice(0, 10);
  const urls = paths.map((p) => {
    const hint = HINTS[p] ?? { changefreq: "monthly", priority: "0.6" };
    return [
      `  <url>`,
      `    <loc>${BASE_URL}${p === "/" ? "/" : p}</loc>`,
      `    <lastmod>${today}</lastmod>`,
      hint.changefreq ? `    <changefreq>${hint.changefreq}</changefreq>` : null,
      hint.priority ? `    <priority>${hint.priority}</priority>` : null,
      `  </url>`,
    ]
      .filter(Boolean)
      .join("\n");
  });
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
    ...urls,
    `</urlset>`,
    ``,
  ].join("\n");
}

const appSource = readFileSync(resolve("src/App.tsx"), "utf8");
const paths = extractRoutes(appSource).sort((a, b) =>
  a === "/" ? -1 : b === "/" ? 1 : a.localeCompare(b),
);

writeFileSync(resolve("public/sitemap.xml"), buildXml(paths));
console.log(`sitemap.xml written with ${paths.length} routes: ${paths.join(", ")}`);
