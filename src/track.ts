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

/** Loads the invisible captcha. Called when a song is opened, so it's ready by the time a moment is picked. */
export function prepareToCount() {
  if (!live()) return;
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.onload = () => resolve((window as unknown as { turnstile: Turnstile }).turnstile);
    script.onerror = reject;
    document.head.append(script);
  });
  loading.catch(() => {});
}

/** A single-use token showing a real browser made this pick. */
async function getToken() {
  const turnstile = await loading!;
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

const sent = new Set<string>();

/** Counts which songs and moments get picked. Nothing about the person is kept. See tracker/. */
export async function countPick(track: Track, pick: Choice, at: number) {
  if (!live()) return;
  const id = `${track.id}@${Math.round(at)}`;
  if (sent.has(id)) return;
  sent.add(id);
  const { title, artist } = track;
  try {
    prepareToCount();
    const token = await getToken();
    navigator.sendBeacon("/pick", JSON.stringify({ token, id: track.id, title, artist, kind: pick.kind, text: pick.text ?? "", at }));
  } catch {
    // Only the count is lost.
  }
}
