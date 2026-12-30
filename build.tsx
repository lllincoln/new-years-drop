/** Builds the site into dist, with a ready-made page for the home screen and each song. */
import { cp, rm } from "node:fs/promises";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, homeDescription, homeTitle, origin, titleFor } from "./src/pages";
import { Result } from "./src/Result";
import { Search } from "./src/Search";
import { songs, type Song } from "./src/songs";
import { cleanTitle } from "./src/lyrics";
import { name } from "./src/brand";

await rm("dist", { recursive: true, force: true });
const built = await Bun.build({
  entrypoints: ["src/index.html"],
  outdir: "dist",
  minify: true,
  publicPath: "/",
  define: { "process.env.NODE_ENV": '"production"' },
});
if (!built.success) throw new AggregateError(built.logs, "Build failed");
await cp("public", "dist", { recursive: true });

const template = await Bun.file("dist/index.html").text();
const nothing = () => {};

function page(path: string, title: string, description: string, data: object, body: string) {
  const url = `${origin}${path}`;
  const json = JSON.stringify({ "@context": "https://schema.org", url, description, ...data }).replace(/</g, "\\u003c");
  let seen = 0;
  const html = new HTMLRewriter()
    .on("title", { element: (e) => void (seen++, e.setInnerContent(title)) })
    .on('meta[name="description"], meta[property="og:description"]', { element: (e) => void (seen++, e.setAttribute("content", description)) })
    .on('meta[property="og:title"]', { element: (e) => void (seen++, e.setAttribute("content", title)) })
    .on('meta[property="og:url"]', { element: (e) => void (seen++, e.setAttribute("content", url)) })
    .on('link[rel="canonical"]', { element: (e) => void (seen++, e.setAttribute("href", url)) })
    .on("head", { element: (e) => void e.append(`<script type="application/ld+json">${json}</script>`, { html: true }) })
    .on("#root", { element: (e) => void (seen++, e.setInnerContent(body, { html: true })) })
    .transform(template);
  if (seen !== 7) throw new Error(`Expected 7 replacements in ${path}, made ${seen}`);
  return html;
}

const songPage = (song: Song) =>
  page(
    `/${song.slug}`,
    titleFor(song),
    describe(song),
    {
      "@type": "WebPage",
      name: titleFor(song),
      about: { "@type": "MusicRecording", name: cleanTitle(song.title), byArtist: { "@type": "MusicGroup", name: song.artist } },
    },
    // The countdown is left out, since it would be out of date.
    renderToStaticMarkup(<Result track={song} at={song.at} onBack={nothing} />).replace(/<p>[\d:]+<\/p>/, "<p></p>"),
  );

await Bun.write(
  "dist/index.html",
  page(
    "/",
    homeTitle,
    homeDescription,
    {
      "@type": "WebApplication",
      name,
      applicationCategory: "MultimediaApplication",
      operatingSystem: "Any",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    },
    renderToStaticMarkup(<Search term="" active={undefined} onTerm={nothing} onPick={nothing} />),
  ),
);
await Promise.all(songs.map((song) => Bun.write(`dist/${song.slug}.html`, songPage(song))));

const urls = ["/", ...songs.map((s) => `/${s.slug}`)];
const today = new Date().toISOString().slice(0, 10);
await Bun.write(
  "dist/sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((u) => `  <url><loc>${origin}${u}</loc><lastmod>${today}</lastmod></url>`)
    .join("\n")}\n</urlset>\n`,
);
await Bun.write("dist/robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`);
console.log(`Built ${urls.length} pages`);
