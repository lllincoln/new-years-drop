/** An empty text marks the moment the vocals stop. `end` is when the last word is sung, if known. */
export type Line = { at: number; text: string; end?: number };

export type Part =
  | { kind: "line"; at: number; text: string }
  /** A stretch without vocals. `at` is where it most likely starts. */
  | { kind: "gap"; at: number; to: number };

export type Entry = {
  trackName: string;
  artistName: string;
  duration: number;
  syncedLyrics: string | null;
  hasWordSync?: boolean;
  lyricsfile?: string | null;
};

type Song = { title: string; artist: string; seconds: number };

// ---- Names

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/’/g, "'");
const key = (s: string) => plain(s).toLowerCase().replace(/^the\s+/, "").replace(/[^\p{L}\p{N}]/gu, "");

/** Drops "(feat. X)" and "(2024 Remaster)", which don't change the recording. */
export const cleanTitle = (title: string) =>
  plain(title)
    .replace(/\s*[([][^)\]]*\b(feat|ft|with|remaster(ed)?)\b[^)\]]*[)\]]/gi, "")
    .trim();

/** The song's name alone, without "[Slowed + Reverb]" or "(Live)". */
export const baseTitle = (title: string) =>
  cleanTitle(title)
    .replace(/\s+[([].*$/, "")
    .replace(/\s+-\s.*$/, "")
    .trim();

export const cleanArtist = (artist: string) => plain(artist).split(/,| & | feat/i)[0]!.trim();

const versionWords =
  /\b(live|remix|mix|slowed|sped|reverb|acoustic|demo|karaoke|instrumental|lofi|extended|nightcore|taylor's version)\b/g;
const version = (title: string) => [...new Set(plain(title).toLowerCase().match(versionWords))].sort().join();

const sameSong = (a: Song, b: Song) =>
  key(cleanTitle(a.title)) === key(cleanTitle(b.title)) &&
  key(cleanArtist(a.artist)) === key(cleanArtist(b.artist)) &&
  Math.abs(a.seconds - b.seconds) <= 3;

/** Takes turns between two lists of results. A song in both appears once, as the first list has it. */
export function mergeSongs<T extends Song>(first: T[], second: T[]): T[] {
  const merged: T[] = [];
  for (let i = 0; i < Math.max(first.length, second.length); i++) {
    const other = second[i];
    for (const song of [first[i], other && (first.find((s) => sameSong(s, other)) ?? other)]) {
      if (song && !merged.some((s) => sameSong(s, song))) merged.push(song);
    }
  }
  return merged;
}

// ---- Reading lyric files

export function parseLrc(lrc: string): Line[] {
  const lines: Line[] = [];
  for (const row of lrc.split("\n")) {
    const stamps = [...row.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    const raw = row.replace(/\[[^\]]*\]/g, "").trim();
    const silent = !/[\p{L}\p{N}]/u.test(raw) || /^\W*(instrumental|music)\W*$/i.test(raw);
    for (const [, m, s] of stamps) lines.push({ at: Number(m) * 60 + Number(s), text: silent ? "" : raw });
  }
  return lines.sort((a, b) => a.at - b.at);
}

/** Start and end of each line, from word-by-word timing. */
export function parseWordEnds(file: string) {
  const ends: { at: number; end: number }[] = [];
  for (const block of file.split(/^- text: /m).slice(1)) {
    const at = Number(block.match(/^  start_ms: (\d+)/m)?.[1]) / 1000;
    const end = Number(block.match(/^  end_ms: (\d+)/m)?.[1]) / 1000;
    const last = Number([...block.matchAll(/^    start_ms: (\d+)/gm)].at(-1)?.[1]) / 1000;
    // Many files give the last word no length, so allow it a moment.
    if (at >= 0 && last >= at) ends.push({ at, end: Math.max(end || 0, last + 0.35) });
  }
  return ends;
}

// ---- Choosing which files to trust

const median = (xs: number[]) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;

function sameTiming(a: Line[], b: Line[]) {
  const starts = new Map<string, number>();
  for (const l of b) if (l.text && !starts.has(key(l.text))) starts.set(key(l.text), l.at);
  const seen = new Set<string>();
  const gaps: number[] = [];
  for (const l of a) {
    const k = key(l.text);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    const other = starts.get(k);
    if (other !== undefined) gaps.push(Math.abs(l.at - other));
  }
  return gaps.length >= Math.min(3, seen.size) && gaps.length > 0 && median(gaps) < 0.6;
}

/**
 * Lyrics for this exact recording, or null if none can be trusted.
 *
 * The database is filled in by volunteers, and entries for slowed or remixed versions often carry the
 * original's timings. So files are grouped by timing, and a group only counts if most of the files
 * sharing that timing are the same length as this song. Normal versions also pass with two matching
 * files, since the same recording is often released with different fade-outs.
 */
export function matchLyrics(entries: Entry[], song: Song): Line[] | null {
  const title = key(baseTitle(song.title));
  const artist = key(cleanArtist(song.artist));
  const files = entries
    .filter((e) => key(e.trackName).includes(title) && key(`${e.artistName} ${e.trackName}`).includes(artist))
    .map((e) => ({ ...e, lines: parseLrc(e.syncedLyrics ?? "") }))
    .filter((e) => e.lines.some((l) => l.text));

  const groups: (typeof files)[] = [];
  for (const f of files) {
    const group = groups.find((g) => sameTiming(g[0]!.lines, f.lines));
    if (group) group.push(f);
    else groups.push([f]);
  }

  const near = (a: number, b: number) => Math.abs(a - b) <= 3;
  const wanted = version(song.title);
  const best = groups
    .map((group) => {
      const matching = group.filter((f) => near(f.duration, song.seconds));
      const usual = Math.max(...group.map((f) => group.filter((g) => near(g.duration, f.duration)).length));
      return { matching, trusted: matching.length > 0 && (matching.length >= usual || (!wanted && matching.length > 1)) };
    })
    .filter((g) => g.trusted)
    .map((g) => ({ ...g, named: g.matching.some((f) => version(f.trackName) === wanted) }))
    .sort((a, b) => Number(b.named) - Number(a.named) || b.matching.length - a.matching.length)[0];
  if (!best) return null;

  const off = (f: (typeof files)[number]) => Math.abs(f.duration - song.seconds);
  const base = best.matching.sort((a, b) => off(a) - off(b))[0]!.lines;
  const words = best.matching.map((f) => (f.hasWordSync && f.lyricsfile ? parseWordEnds(f.lyricsfile) : []));
  const stops = best.matching.flatMap((f) => f.lines.filter((l) => !l.text).map((l) => l.at));

  const sung = base.filter((l) => l.text && l.at < song.seconds);
  return sung.map((line, i) => {
    const next = sung[i + 1]?.at ?? song.seconds;
    const ends = words.flatMap((file) => file.find((w) => Math.abs(w.at - line.at) < 0.7)?.end ?? []);
    // Without word timing, use the earliest point where anyone cleared the lyrics.
    const cleared = stops.filter((s) => s > line.at + 0.5 && s < next);
    const end = ends.length ? median(ends) : cleared.length ? Math.min(...cleared) : undefined;
    return { ...line, end: end === undefined ? undefined : Math.min(end, next) };
  });
}

/** Lyrics with the instrumental stretches filled in, so a drop can be picked too. */
export function toParts(lines: Line[], seconds: number): Part[] {
  const parts: Part[] = [];
  const end = Math.floor(seconds);
  const first = lines[0]?.at ?? seconds;
  if (first >= 4) parts.push({ kind: "gap", at: 0, to: Math.floor(first) });
  lines.forEach((line, i) => {
    const { at, text } = line;
    parts.push({ kind: "line", at, text });
    const next = lines[i + 1]?.at ?? seconds;
    const stop = line.end ?? at + Math.min(5, Math.max(1.5, text.length * 0.08));
    if (next - stop >= 6) {
      parts.push({ kind: "gap", at: Math.round(stop), to: Math.min(end, Math.floor(next)) });
    }
  });
  return parts;
}
