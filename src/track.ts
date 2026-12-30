import type { Track } from "./api";
import { site } from "./brand";
import type { Choice } from "./LineUp";

/** Public by design. The matching secret is only stored in the tracker. */
const sitekey = "0x4AAAAAAHJriu9cHPiCpcZd";

type Turnstile = {
  render(box: HTMLElement, options: Record<string, unknown>): string;
  remove(id: string): void;
};

const live = () => location.hostname === site;

let loading: Promise<Turnstile> | undefined;

function load() {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.onload = () => resolve((window as unknown as { turnstile: Turnstile }).turnstile);
    script.onerror = reject;
    document.head.append(script);
  });
  return loading;
}

/** A single-use token showing a real browser made this pick. */
async function getToken() {
  const turnstile = await load();
  const box = document.body.appendChild(document.createElement("div"));
  box.style.position = "fixed";
  let id: string | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      const fail = () => {
        reject(new Error("No token"));
        return true; // handled, so nothing is logged
      };
      setTimeout(fail, 30_000);
      id = turnstile.render(box, {
        sitekey,
        action: "pick",
        retry: "never",
        callback: resolve,
        "error-callback": fail,
        "timeout-callback": fail,
        "unsupported-callback": fail,
      });
    });
  } finally {
    if (id) turnstile.remove(id);
    box.remove();
  }
}

let ready: { token: Promise<string>; since: number } | undefined;

/**
 * Runs the invisible captcha when a song is opened, so the pick can be sent the moment it's made,
 * even if they leave right after. Tokens last five minutes, so older ones are replaced.
 */
export function prepareToCount() {
  if (!live() || (ready && Date.now() - ready.since < 240_000)) return;
  const token = getToken();
  token.catch(() => {});
  ready = { token, since: Date.now() };
}

const sent = new Set<string>();

/** Groups the picks from one visit. Only kept in memory, so it's gone when the page closes. */
let visit: string | undefined;

/** Counts which songs and moments get picked. Nothing about the person is kept. See tracker/. */
export async function countPick(track: Track, pick: Choice, at: number) {
  if (!live()) return;
  const id = `${track.id}@${Math.round(at)}`;
  if (sent.has(id)) return;
  sent.add(id);
  const { title, artist } = track;
  try {
    prepareToCount();
    const { token: waiting } = ready!;
    ready = undefined; // each token works once
    const token = await waiting;
    visit ??= crypto.randomUUID();
    navigator.sendBeacon("/pick", JSON.stringify({ token, visit, id: track.id, title, artist, kind: pick.kind, text: pick.text ?? "", at }));
  } catch {
    // Only the count is lost.
  }
}
