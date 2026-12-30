import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Track } from "./api";
import { BackButton } from "./BackButton";
import { colors, drawCard, loadCover } from "./card";
import { Cover } from "./Cover";
import { Listen } from "./Listen";
import { clock, duration, nextNewYear, phaseAt, playTime, type Phase } from "./time";
import { useWakeLock } from "./useWakeLock";

type Props = { track: Track; at: number; onBack: () => void };

function words(phase: Phase, time: string, moment?: string): [label: string, big: string, small: string] {
  switch (phase.name) {
    case "waiting": return [moment ? `For ${moment} at midnight, press play at` : "Press play on New Year’s Eve at", time, duration(phase.left)];
    case "ready": return ["Press play in", String(phase.left), time];
    case "play": return ["Now", "Play", ""];
    case "playing": return ["Midnight in", duration(phase.left), ""];
    case "midnight": return ["", "Happy New Year", ""];
  }
}

/** Browsers only offer sharing over HTTPS. */
const canShare = !!navigator.canShare?.({ files: [new File([""], "a.png", { type: "image/png" })] });

function save(file: File) {
  const url = URL.createObjectURL(file);
  Object.assign(document.createElement("a"), { href: url, download: file.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function Result({ track, at, onBack }: Props) {
  const midnight = useMemo(() => nextNewYear(new Date()), []);
  const time = clock(playTime(midnight, at));
  const [now, setNow] = useState(Date.now);
  const [file, setFile] = useState<File>();
  useWakeLock();

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(timer);
  }, []);

  // Color the whole page to match the cover.
  const [color, setColor] = useState(() => colors.get(track.id));
  useLayoutEffect(() => {
    if (!color) return;
    const root = document.documentElement;
    const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!;
    const base = theme.content;
    root.style.setProperty("--bg", color);
    theme.content = color;
    return () => {
      root.style.removeProperty("--bg");
      theme.content = base;
    };
  }, [color]);

  // The image is made up front, because phones only allow sharing right after a tap.
  useEffect(() => {
    let gone = false;
    (async () => {
      const cover = await loadCover(track);
      if (gone) return;
      setColor(cover.color);
      const blob = await drawCard(track, time, cover);
      if (!gone) setFile(new File([blob], "new-years-drop.png", { type: "image/png" }));
    })();
    return () => {
      gone = true;
    };
  }, [track, time]);

  const sharing = useRef(false);
  const share = async () => {
    if (!file || sharing.current) return;
    if (!canShare) return save(file);
    sharing.current = true;
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      // AbortError means they closed the share sheet. Anything else, save it instead.
      if ((e as Error).name !== "AbortError") save(file);
    } finally {
      sharing.current = false;
    }
  };

  const phase = phaseAt(now, midnight, at);
  const [label, big, small] = words(phase, time, at === track.at ? track.moment : undefined);

  useEffect(() => {
    if (phase.name === "play") navigator.vibrate?.(300);
  }, [phase.name]);

  return (
    <main className="result">
      <BackButton onClick={onBack} />
      <div className="stage">
        <Cover track={track} size={800} morph />
        <div className="names">
          <h1 className="title">{track.title}</h1>
          {track.artist && <span className="artist">{track.artist}</span>}
        </div>
        <Listen track={track} />
        <div className="when">
          <p>{label}</p>
          <p key={phase.name === "ready" ? big : phase.name} className={`big ${phase.name === "ready" ? "huge" : phase.name === "midnight" ? "words" : ""}`}>{big}</p>
          <p>{small}</p>
        </div>
      </div>
      <button className="primary" onClick={share} disabled={!file}>
        {canShare ? "Share" : "Save image"}
      </button>
    </main>
  );
}
