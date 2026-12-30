import type { Track } from "./api";
import { site } from "./brand";
import type { Choice } from "./LineUp";

const sent = new Set<string>();

/** Counts which songs and moments get picked. Nothing about the person is sent. See tracker/. */
export function countPick(track: Track, pick: Choice, at: number) {
  if (location.hostname !== site) return;
  const id = `${track.id}@${Math.round(at)}`;
  if (sent.has(id)) return;
  sent.add(id);
  const { title, artist } = track;
  navigator.sendBeacon?.("/pick", JSON.stringify({ id: track.id, title, artist, kind: pick.kind, text: pick.text ?? "", at }));
}
