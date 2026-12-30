/** Counts picks. Runs apart from the site, so the site keeps working whatever happens here. */
import { site } from "../src/brand";

type Env = {
  PICKS: { writeDataPoint(point: { indexes: string[]; blobs: string[]; doubles: number[] }): void };
};

export type Pick = { id: string; title: string; artist: string; kind: string; text: string; at: number };

const limits = { id: 90, title: 120, artist: 120, text: 200 };

/** The pick, or null if it isn't one the app would send. */
export function readPick(body: string): Pick | null {
  if (body.length > 2000) return null;
  let data: Record<string, unknown> | null;
  try {
    data = JSON.parse(body);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") return null;
  const { id, title, artist, kind, text, at } = data;
  if (typeof id !== "string" || typeof title !== "string" || typeof artist !== "string" || typeof text !== "string") return null;
  if (!/^(\d+|dz\d+|my:.+)$/s.test(id) || !title.trim()) return null;
  if (kind !== "line" && kind !== "gap" && kind !== "time") return null;
  if (typeof at !== "number" || !(at > 0 && at < 6000)) return null;
  return {
    id: id.slice(0, limits.id),
    title: title.slice(0, limits.title),
    artist: artist.slice(0, limits.artist),
    kind,
    text: text.slice(0, limits.text),
    at: Math.round(at),
  };
}

export default {
  async fetch(request: Request, env: Env) {
    if (request.method !== "POST") return new Response(null, { status: 405 });
    if (request.headers.get("origin") !== `https://${site}`) return new Response(null, { status: 403 });
    if (Number(request.headers.get("content-length")) > 4000) return new Response(null, { status: 413 });
    const pick = readPick(await request.text());
    if (!pick) return new Response(null, { status: 400 });
    // An index can be at most 96 bytes, and typed song names can be in any alphabet.
    const index = new TextDecoder().decode(new TextEncoder().encode(pick.id).slice(0, 90)).replace(/\uFFFD/g, "");
    env.PICKS.writeDataPoint({
      indexes: [index],
      blobs: [pick.title, pick.artist, pick.kind, pick.text, pick.id],
      doubles: [pick.at],
    });
    return new Response(null, { status: 204 });
  },
};
