// Checks the tags search engines and link previews read, without a browser:
// every public page (home and each project sample) has a title, a description, a
// canonical URL, and a social card whose image exists at the size it claims. The
// sitemap and robots.txt must agree with those URLs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const site = process.argv[2] || fileURLToPath(new URL("..", import.meta.url));
const read = (p) => fs.readFileSync(path.join(site, p), "utf8");

let failed = 0;
const check = (name, fn) => { try { fn(); console.log("ok   " + name); } catch (e) { failed++; console.log("FAIL " + name + "\n       " + e.message); } };
const assert = (c, m) => { if (!c) throw new Error(m); };

const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const meta = (html, key) => {
  const m = html.match(new RegExp(`<meta (?:name|property)="${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}" content="([^"]*)">`));
  return m ? decode(m[1]) : null;
};
const canonical = (html) => (html.match(/<link rel="canonical" href="([^"]+)">/) || [])[1] || null;
const pngSize = (file) => {
  const b = fs.readFileSync(file);
  assert(b.toString("latin1", 1, 4) === "PNG", path.basename(file) + " is not a PNG");
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
};

const sitemap = read("sitemap.xml");
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const home = read("index.html");
// The site's address comes from the home page (canonical URL, or og:url if that is missing).
const origin = new URL(canonical(home) || meta(home, "og:url") || "https://site-address-not-set.invalid/").origin;

const pages = ["index.html", ...fs.readdirSync(path.join(site, "demos"))
  .filter((d) => fs.existsSync(path.join(site, "demos", d, "index.html")))
  .map((d) => `demos/${d}/index.html`)];

for (const page of pages) {
  check(page, () => {
    const html = read(page);
    const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1];
    assert(title && title.trim(), "missing <title>");
    const description = meta(html, "description");
    assert(description && description.length >= 50, "missing or very short meta description");

    const expected = origin + "/" + page.replace(/index\.html$/, "");
    assert(canonical(html) === expected, `canonical should be ${expected}, got ${canonical(html)}`);
    assert(meta(html, "og:url") === expected, `og:url should match the canonical URL, got ${meta(html, "og:url")}`);
    assert(sitemapUrls.includes(expected), `${expected} is missing from sitemap.xml`);

    for (const key of ["og:title", "og:description", "og:type", "og:image:alt"]) assert(meta(html, key), "missing " + key);
    assert(meta(html, "twitter:card") === "summary_large_image", "twitter:card should be summary_large_image");

    const image = meta(html, "og:image");
    assert(image && image.startsWith(origin + "/"), "og:image should be an absolute URL on " + origin);
    const file = path.join(site, image.slice(origin.length + 1));
    assert(fs.existsSync(file), "og:image file not found: " + path.relative(site, file));
    const size = pngSize(file);
    assert(String(size.width) === meta(html, "og:image:width") && String(size.height) === meta(html, "og:image:height"),
      `og:image is ${size.width}×${size.height} but the tags say ${meta(html, "og:image:width")}×${meta(html, "og:image:height")}`);
  });
}

check("sitemap.xml lists only pages that exist", () => {
  assert(sitemapUrls.length > 0, "no <loc> entries");
  for (const url of sitemapUrls) {
    assert(url.startsWith(origin + "/"), `${url} is not on ${origin}`);
    let p = url.slice(origin.length);
    if (p.endsWith("/")) p += "index.html";
    assert(fs.existsSync(path.join(site, p)), `${url} has no file (${p})`);
  }
});

check("robots.txt points to the sitemap", () => {
  assert(read("robots.txt").includes(`Sitemap: ${origin}/sitemap.xml`), "missing Sitemap: " + origin + "/sitemap.xml");
});

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
