import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { lookupSong, type Track } from "./api";
import { Consent } from "./Consent";
import { Moment } from "./Moment";
import { pathFor, titleFor } from "./pages";
import { Result } from "./Result";
import { Search } from "./Search";
import { songs } from "./songs";

type View = { track: Track | null; at: number | null; depth: number };

const home: View = { track: null, at: null, depth: 0 };

history.scrollRestoration = "manual";

function animate(update: () => void) {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (still || !document.startViewTransition) update();
  else document.startViewTransition(update);
}

export function App() {
  const [view, setView] = useState<View | null>(history.state);
  const [term, setTerm] = useState("");
  // The song whose cover moves between the list and the next screen.
  const [active, setActive] = useState(view?.track?.id);
  const current = useRef(view);
  const scrolls = useRef<number[]>([]);

  const show = (next: View, instant = false) => {
    if (current.current) scrolls.current[current.current.depth] = scrollY;
    const deeper = next.depth > (current.current?.depth ?? 0);
    current.current = next;
    const update = () => {
      flushSync(() => setView(next));
      scrollTo(0, deeper ? 0 : (scrolls.current[next.depth] ?? 0));
    };
    if (instant) update();
    else animate(update);
  };

  useEffect(() => {
    // Safari animates swipe-back itself, so don't animate it twice.
    const onPop = (e: PopStateEvent) => show(e.state ?? home, e.hasUAVisualTransition);
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (view) document.title = titleFor(view.track);
  }, [view]);

  // Opened from a link: rebuild the view from the URL.
  useEffect(() => {
    if (current.current) return;
    const song = songs.find((s) => `/${s.slug}` === location.pathname);
    const params = new URLSearchParams(song ? { song: song.id, at: String(song.at) } : location.search);
    const id = params.get("song") ?? "";
    const at = Number(params.get("at"));
    const open = (track: Track | null) => {
      const valid = track && params.has("at") && at >= 0 && at < track.seconds;
      const next = { track, at: valid ? at : null, depth: 0 };
      history.replaceState(next, "", pathFor(next.track, next.at));
      current.current = next;
      setActive(track?.id);
      setView(next);
    };
    const known = songs.find((s) => s.id === id);
    if (known || !id) open(known ?? null);
    else lookupSong(id).then(open, () => open(null));
  }, []);

  if (!view) return <main className="opening" aria-busy="true"><span className="cover pulse" /></main>;

  const go = (track: Track, at: number | null) => {
    const from = current.current!;
    if (from.track?.id === track.id && from.at === at) return; // double tap
    const next = { track, at, depth: from.depth + 1 };
    history.pushState(next, "", pathFor(next.track, next.at));
    flushSync(() => setActive(track.id));
    show(next);
  };

  const back = () => {
    if (view.depth > 0) return history.back();
    const parent = view.at !== null ? { ...view, at: null } : home;
    history.replaceState(parent, "", pathFor(parent.track, parent.at));
    show(parent);
  };

  const { track, at } = view;
  if (!track || at === null) {
    return (
      <>
        {track ? (
          <Moment key={track.id} track={track} onBack={back} onPick={(s) => go(track, s)} />
        ) : (
          <Search term={term} active={active} onTerm={setTerm} onPick={(t) => go(t, null)} />
        )}
        <Consent />
      </>
    );
  }
  return <Result key={`${track.id}-${at}`} track={track} at={at} onBack={back} />;
}
