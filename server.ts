import index from "./src/index.html";
import { songs } from "./src/songs";

const server = Bun.serve({
  hostname: process.env.HOST ?? "127.0.0.1",
  port: Number(process.env.PORT ?? 4127),
  development: process.env.NODE_ENV !== "production",
  routes: { "/": index, ...Object.fromEntries(songs.map((s) => [`/${s.slug}`, index])) },
  fetch: () => new Response("Not found", { status: 404 }),
});

console.log(`Listening on ${server.url}`);
