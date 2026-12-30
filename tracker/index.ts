/** Counts picks. Runs apart from the site, so the site keeps working whatever happens here. */
import { site } from "../src/brand";

type Env = {
  LIMIT: { limit(options: { key: string }): Promise<{ success: boolean }> };
  TURNSTILE_SECRET: string;
  PICKS: { writeDataPoint(point: { indexes: string[]; blobs: string[]; doubles: number[] }): void };
};

export type Pick = { token: string; visit: string; id: string; title: string; artist: string; kind: string; text: string; at: number };

const limits = { id: 90, title: 120, artist: 120, text: 200 };

/** The pick, or null if it isn't one the app would send. */
export function readPick(body: string): Pick | null {
  if (body.length > 4000) return null;
  let data: Record<string, unknown> | null;
  try {
    data = JSON.parse(body);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") return null;
  const { token, visit = "", id, title, artist, kind, text, at } = data;
  if (typeof token !== "string" || !token || token.length > 2048) return null;
  if (typeof visit !== "string" || !/^([0-9a-f-]{36})?$/.test(visit)) return null;
  if (typeof id !== "string" || typeof title !== "string" || typeof artist !== "string" || typeof text !== "string") return null;
  if (!/^(\d+|dz\d+|my:.+)$/s.test(id) || !title.trim()) return null;
  if (kind !== "line" && kind !== "gap" && kind !== "time") return null;
  if (typeof at !== "number" || !(at > 0 && at < 6000)) return null;
  return {
    token,
    visit,
    id: id.slice(0, limits.id),
    title: title.slice(0, limits.title),
    artist: artist.slice(0, limits.artist),
    kind,
    text: text.slice(0, limits.text),
    at: Math.round(at),
  };
}

/** Asks Cloudflare whether the token is real, unused, and from this site. */
async function isPerson(token: string, ip: string, secret: string) {
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return false;
    const { success, action, hostname } = (await res.json()) as Record<string, unknown>;
    return success === true && action === "pick" && hostname === site;
  } catch {
    return false;
  }
}

export default {
  async fetch(request: Request, env: Env) {
    if (request.method !== "POST") return new Response(null, { status: 405 });
    if (request.headers.get("origin") !== `https://${site}`) return new Response(null, { status: 403 });
    const ip = request.headers.get("cf-connecting-ip") ?? "";
    if (!(await env.LIMIT.limit({ key: ip })).success) return new Response(null, { status: 429 });
    if (Number(request.headers.get("content-length")) > 8000) return new Response(null, { status: 413 });
    const pick = readPick(await request.text());
    if (!pick) return new Response(null, { status: 400 });
    if (!(await isPerson(pick.token, ip, env.TURNSTILE_SECRET))) return new Response(null, { status: 403 });
    // Cloudflare works out the country from the connection. The IP address itself isn't kept.
    const country = (request as { cf?: { country?: string } }).cf?.country ?? "";
    env.PICKS.writeDataPoint({
      // Busy indexes get sampled, so this is the visit rather than the song: a hit song stays exact.
      indexes: [pick.visit],
      blobs: [pick.title, pick.artist, pick.kind, pick.text, pick.id, country, pick.visit],
      doubles: [pick.at],
    });
    return new Response(null, { status: 204 });
  },
};
