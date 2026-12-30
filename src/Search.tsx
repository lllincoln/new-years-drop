import { useEffect, useState } from "react";
import { ownSong, searches, searchSongs, type Track } from "./api";
import { code } from "./brand";
import { Cover } from "./Cover";
import { pathFor } from "./pages";
import { songs } from "./songs";
import { duration } from "./time";

type Props = {
  term: string;
  active: string | undefined;
  onTerm: (term: string) => void;
  onPick: (track: Track) => void;
};

export function Search({ term, active, onTerm, onPick }: Props) {
  const query = term.trim().toLowerCase();
  const searching = query.length >= 2;
  const [shown, setShown] = useState(query);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (!searching || searches.has(query)) return setShown(query);
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        await searchSongs(query, abort.signal);
        if (!abort.signal.aborted) setShown(query);
      } catch {
        if (!abort.signal.aborted) setFailed(true);
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query, searching]);

  const fresh = searching ? searches.get(query) : songs;
  const tracks = fresh ?? searches.get(shown);

  return (
    <main>
      <h1>What do you want to hear at midnight?</h1>
      <input
        className="search"
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        placeholder="Search for a song"
        aria-label="Search for a song"
        value={term}
        onChange={(e) => onTerm(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
      {failed ? (
        <p className="note enter" role="status">Search isn’t working right now. Try again in a minute.</p>
      ) : !tracks ? (
        <SongSkeleton />
      ) : fresh && !tracks.length ? (
        <p className="note enter" role="status">No songs found.</p>
      ) : (
        <ul key={searching ? shown : ""} className={fresh ? "songs enter" : "songs enter stale"} aria-busy={!fresh}>
          {tracks.map((t) => (
            <li key={t.id}>
              <a
                href={pathFor(t, t.at ?? null)}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                  e.preventDefault();
                  onPick(t);
                }}
              >
                <Cover track={t} size={120} lazy morph={t.id === active} />
                <span className="names">
                  <span className="title">{t.title}</span>
                  <span className="artist">{t.artist}</span>
                </span>
                <span className="length">{duration(t.seconds)}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
      {searching && (fresh || failed) && (
        <button className="own enter" onClick={() => onPick(ownSong(term))}>
          <Cover track={ownSong(term)} size={120} />
          <span className="names">
            <span className="title">Use “{term.trim()}”</span>
            <span className="artist">Can’t find your song?</span>
          </span>
        </button>
      )}
      {!searching && (
        <footer>
          <a href="/privacy">Privacy</a>
          <a href={code} target="_blank" rel="noreferrer">Code</a>
        </footer>
      )}
    </main>
  );
}

function SongSkeleton() {
  return (
    <ul className="songs skeleton" aria-label="Searching" aria-busy="true">
      {[62, 44, 70, 52, 38, 58].map((w, i) => (
        <li key={i} style={{ animationDelay: `${i * 80}ms` }}>
          <span className="cover" />
          <span className="names">
            <span className="bar" style={{ width: `${w}%` }} />
            <span className="bar thin" style={{ width: `${w * 0.6}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}
