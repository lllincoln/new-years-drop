import { useEffect, useState, type FormEvent } from "react";
import { fetchParts, isOwn, songParts, type Track } from "./api";
import { BackButton } from "./BackButton";
import { loadCover } from "./card";
import { Cover } from "./Cover";
import { LineUp, type Choice } from "./LineUp";
import { digitsToSeconds, duration, formatDigits, toDigits } from "./time";
import { countPick, prepareToCount } from "./track";

type Props = { track: Track; onBack: () => void; onPick: (at: number) => void };

export function Moment({ track, onBack, onPick }: Props) {
  const [parts, setParts] = useState(() => (isOwn(track) ? [] : songParts.get(track.id)));
  const [problem, setProblem] = useState<"none" | "failed" | null>(null);
  const [pick, setPick] = useState<Choice | null>(null);
  const [digits, setDigits] = useState(track.at ? toDigits(track.at) : "");

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    loadCover(track); // ready before the result screen needs it
    prepareToCount();
    if (isOwn(track) || songParts.has(track.id)) return;
    let gone = false;
    const without = (reason: "none" | "failed") => {
      if (gone) return;
      setProblem(reason);
      setParts([{ kind: "gap", at: Math.floor(track.at ?? 0), to: Math.floor(track.seconds) }]);
    };
    fetchParts(track).then(
      (found) => (found ? !gone && setParts(found) : without("none")),
      () => without("failed"),
    );
    return () => {
      gone = true;
    };
  }, [track, attempt]);

  const retry = () => {
    setProblem(null);
    setParts(undefined);
    setAttempt(attempt + 1);
  };

  const typed = digitsToSeconds(digits);
  const valid = typed > 0 && typed < track.seconds;

  const use = (at: number) => {
    if (pick) countPick(track, pick, at);
    onPick(at);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (valid) setPick({ kind: "time", at: typed });
  };

  return (
    <main>
      <header className="song">
        <BackButton onClick={onBack} />
        <Cover track={track} size={120} morph />
        <span className="names">
          <span className="title">{track.title}</span>
          {track.artist && <span className="artist">{track.artist}</span>}
        </span>
      </header>
      <h1>Which part at midnight?</h1>
      <form className="time" onSubmit={submit}>
        <label htmlFor="time">Time in song</label>
        <input
          id="time"
          autoFocus={isOwn(track)}
          inputMode="numeric"
          autoComplete="off"
          placeholder="0:00"
          value={formatDigits(digits)}
          onChange={(e) => setDigits(e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 4))}
        />
        <button className="use" disabled={!valid}>Use</button>
      </form>
      {problem === "none" && <p className="note enter" role="status">No lyrics for this version.</p>}
      {problem === "failed" && (
        <p className="note enter" role="status">
          Couldn’t load the lyrics. <button className="link" onClick={retry}>Try again</button>
        </p>
      )}
      {parts ? (
        <ul className="lines enter">
          {parts.map((part, i) => (
            <li key={i}>
              <button className={part.kind === "gap" ? "row gap" : "row"} onClick={() => setPick(part)}>
                {part.kind === "line" ? (
                  <>
                    <span>{part.text}</span>
                    <span className="length">{duration(part.at)}</span>
                  </>
                ) : (
                  <>
                    <span>
                      <svg viewBox="0 0 20 16" width="20" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                        <path d="M2 6.500v3M6 3v10M10 5v6M14 1.500v13M18 6v4" />
                      </svg>
                      {problem ? "Whole song" : "Instrumental"}
                    </span>
                    <span className="length">{duration(part.at)} – {duration(part.to)}</span>
                  </>
                )}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="lines skeleton" aria-label="Loading lyrics" aria-busy="true">
          {[78, 56, 84, 48, 70, 62, 80].map((w, i) => (
            <li key={i} style={{ animationDelay: `${i * 80}ms` }}>
              <span className="bar" style={{ width: `${w}%` }} />
            </li>
          ))}
        </ul>
      )}
      {pick && <LineUp track={track} pick={pick} onClose={() => setPick(null)} onUse={use} />}
    </main>
  );
}
