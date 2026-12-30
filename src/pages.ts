import type { Track } from "./api";
import { name, site } from "./brand";
import { cleanTitle } from "./lyrics";
import { songs, type Song } from "./songs";
import { clock, duration, nextNewYear, playTime } from "./time";

export const origin = `https://${site}`;

/** Songs with their own page live at /mr-brightside. Everything else is /?song=id&at=seconds. */
export function pathFor(track: Track | null, at: number | null) {
  if (!track) return "/";
  if (at !== null) {
    const song = songs.find((s) => s.id === track.id && s.at === at);
    if (song) return `/${song.slug}`;
  }
  const params = new URLSearchParams({ song: track.id });
  if (at !== null) params.set("at", String(at));
  return `/?${params}`;
}

export const homeTitle = `${name}: Time Your Song to Hit at Midnight`;
export const homeDescription =
  "Find out exactly when to press play on New Year’s Eve so the drop, chorus, or any lyric of your song hits right at midnight. Free, for any song.";

export const titleFor = (track: Track | null) =>
  track ? `What Time to Play ${cleanTitle(track.title)} on New Year’s Eve` : homeTitle;

export function describe(song: Song) {
  const time = clock(playTime(nextNewYear(new Date()), song.at), "en-US").replace(/\s/g, " ");
  return `Press play at ${time} on New Year’s Eve and ${song.moment} in ${cleanTitle(song.title)} by ${song.artist} hits right at midnight (${duration(song.seconds)} version).`;
}
