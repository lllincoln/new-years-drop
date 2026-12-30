import { baseTitle, cleanArtist, cleanTitle, matchLyrics, mergeSongs, toParts, type Entry, type Part } from "./lyrics";

export type Track = {
  /** Apple's ID, or Deezer's with "dz" in front. */
  id: string;
  title: string;
  artist: string;
  seconds: number;
  art: string;
  /** Suggested songs only: the moment in seconds, what it is, and the address of its page. */
  at?: number;
  moment?: string;
  slug?: string;
};

export const artwork = (track: Track, size: number) =>
  track.art.replace(/\d+x\d+(?=(bb)?[-.][^/]*$)/, `${size}x${size}`);

function limit(signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(8000);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

async function json<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal: limit(signal) });
  if (!res.ok) throw new Error(`${res.status} from ${url}`);
  return res.json() as Promise<T>;
}

// ---- Apple

type AppleSong = {
  trackId?: number;
  trackName: string;
  artistName: string;
  trackTimeMillis?: number;
  artworkUrl100?: string;
};

async function apple(path: string, signal?: AbortSignal): Promise<Track[]> {
  const { results } = await json<{ results: AppleSong[] }>(`https://itunes.apple.com/${path}`, signal);
  return results
    .filter((r) => r.trackId && r.trackTimeMillis && r.artworkUrl100)
    .map((r) => ({
      id: String(r.trackId),
      title: r.trackName,
      artist: r.artistName,
      seconds: r.trackTimeMillis! / 1000,
      art: r.artworkUrl100!,
    }));
}

// ---- Deezer

type DeezerSong = {
  id: number;
  title: string;
  duration: number;
  artist: { name: string };
  album: { cover_medium: string };
};

let calls = 0;

/** Deezer only answers browsers through a script tag. */
function deezer<T>(path: string, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const name = `deezer${++calls}`;
    const scope = window as unknown as Record<string, unknown>;
    const script = document.createElement("script");
    const stop = limit(signal);
    const finish = (settle: () => void) => {
      scope[name] = () => {}; // a late answer must not throw
      script.remove();
      stop.removeEventListener("abort", onStop);
      settle();
    };
    const onStop = () => finish(() => reject(stop.reason));
    scope[name] = (data: T & { error?: unknown }) =>
      finish(() => (data.error ? reject(new Error("Deezer error")) : resolve(data)));
    script.onerror = () => finish(() => reject(new Error("Deezer unreachable")));
    stop.addEventListener("abort", onStop);
    script.src = `https://api.deezer.com/${path}${path.includes("?") ? "&" : "?"}output=jsonp&callback=${name}`;
    document.head.append(script);
  });
}

const fromDeezer = (s: DeezerSong): Track => ({
  id: `dz${s.id}`,
  title: s.title,
  artist: s.artist.name,
  seconds: s.duration,
  art: s.album.cover_medium,
});

// ---- Songs

/** Past searches this visit, so going back or retyping never searches again. */
export const searches = new Map<string, Track[]>();

/**
 * Apple's results never include explicit versions, so Deezer is asked every time too.
 * Whichever answers first with songs, the other gets a moment longer to join in.
 */
export async function searchSongs(term: string, signal: AbortSignal) {
  // Adding media=music here makes Apple redirect iPhones into the Music app.
  const fromApple = apple(`search?${new URLSearchParams({ term, entity: "song", limit: "20" })}`, signal);
  const fromDeezerSearch = deezer<{ data: DeezerSong[] }>(
    `search?${new URLSearchParams({ q: term, limit: "20" })}`,
    signal,
  ).then(({ data }) => data.map(fromDeezer));

  const found: { apple?: Track[]; deezer?: Track[] } = {};
  const both = Promise.allSettled([
    fromApple.then((t) => void (found.apple = t)),
    fromDeezerSearch.then((t) => void (found.deezer = t)),
  ]);
  const first = Promise.any([fromApple, fromDeezerSearch].map((p) => p.then((t) => t.length || Promise.reject())));
  await Promise.race([both, first.then(() => new Promise((r) => setTimeout(r, 1500)), () => both)]);
  signal.throwIfAborted();
  if (!found.apple && !found.deezer) throw new Error("Search is down");

  const tracks = mergeSongs(found.deezer ?? [], found.apple ?? []);
  // Nothing found while one of them was down might be wrong, so search again next time.
  if (!tracks.length && !(found.apple && found.deezer)) throw new Error("Search is partly down");
  searches.set(term, tracks);
  return tracks;
}

const own = "my:";

/** A song none of the databases have. The name lives in the ID, so links to it work too. */
export const ownSong = (title: string): Track => {
  const name = title.trim().slice(0, 80);
  return { id: own + name, title: name, artist: "", seconds: 6000, art: "" };
};

export const isOwn = (track: Track) => track.id.startsWith(own);

export async function lookupSong(id: string): Promise<Track | null> {
  if (id.startsWith(own) && id.slice(own.length).trim()) return ownSong(id.slice(own.length));
  if (/^dz\d+$/.test(id)) return fromDeezer(await deezer<DeezerSong>(`track/${id.slice(2)}`));
  if (/^\d+$/.test(id)) return (await apple(`lookup?id=${id}`))[0] ?? null;
  return null;
}

// ---- Lyrics

/** The lyrics database turns people away when it's busy, so wait and try again. */
async function lyricFiles(params: Record<string, string>): Promise<Entry[]> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`https://lrclib.net/api/search?${new URLSearchParams(params)}`, { signal: limit() });
    if (res.ok) return res.json() as Promise<Entry[]>;
    if (attempt === 3 || (res.status !== 429 && res.status < 500)) throw new Error(`${res.status} from lyrics`);
    const asked = Number(res.headers.get("retry-after"));
    const wait = asked > 0 ? Math.min(asked, 10) : 2 ** attempt;
    await new Promise((r) => setTimeout(r, (wait + Math.random()) * 1000));
  }
}

/** Parts of songs opened this visit. */
export const songParts = new Map<string, Part[]>();

export async function fetchParts(track: Track): Promise<Part[] | null> {
  const title = cleanTitle(track.title);
  const base = baseTitle(track.title);
  const artist = cleanArtist(track.artist);

  let files = await lyricFiles({ track_name: base, artist_name: artist });
  // A special version needs both: its own files, and the original's to compare against.
  if (title !== base) files = files.concat(await lyricFiles({ q: `${title} ${artist}` }));
  let lines = matchLyrics(files, track);
  if (!lines && title === base) lines = matchLyrics(files.concat(await lyricFiles({ q: `${title} ${artist}` })), track);
  if (!lines) return null;

  const parts = toParts(lines, track.seconds);
  songParts.set(track.id, parts);
  return parts;
}
