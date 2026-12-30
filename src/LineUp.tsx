import { useEffect, useRef, useState } from "react";
import type { Track } from "./api";
import { Listen } from "./Listen";
import { digitsToSeconds, duration, formatDigits, toDigits } from "./time";

/** `at` is our best guess in seconds, or 0 if there isn't one. */
export type Choice = { kind: "line" | "gap" | "time"; at: number; text?: string };

type Props = { track: Track; pick: Choice; onClose: () => void; onUse: (at: number) => void };

/**
 * The last step: check the moment against the clock in the person's own music app, since their version
 * may differ from ours. All steps show at once, because following them means leaving this page.
 */
export function LineUp({ track, pick, onClose, onUse }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [digits, setDigits] = useState(toDigits(pick.at));
  const start = Math.max(0, Math.floor(pick.at) - 15);
  // Keep the exact time, fractions included, unless they change it.
  const at = digits === toDigits(pick.at) ? pick.at : digitsToSeconds(digits);
  const valid = at > 0 && at < track.seconds;

  useEffect(() => {
    const root = document.documentElement;
    root.style.overflow = "hidden";
    dialog.current?.showModal();
    return () => {
      root.style.overflow = "";
    };
  }, []);

  return (
    <dialog ref={dialog} className="lineup" aria-labelledby="lineup-title" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onUse(at);
        }}
      >
        <header>
          <h2 id="lineup-title" tabIndex={-1} autoFocus>Line it up</h2>
          <button type="button" className="close" aria-label="Close" onClick={() => dialog.current?.close()}>
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>
        <ol>
          <li>
            <h3>Open in your app</h3>
            <Listen track={track} />
          </li>
          <li>
            <h3>{start > 0 ? <>Play from {duration(start)}</> : "Play from the start"}</h3>
            {start > 0 && <p>15 seconds before</p>}
          </li>
          <li>
            <h3>
              {pick.kind === "line" ? "Pause as this line starts" : pick.kind === "gap" ? "Pause right on the drop" : "Pause on your moment"}
            </h3>
            {pick.text && <p className="quote">“{pick.text}”</p>}
            <p>What time does it show?</p>
            <div className="dial">
              <button type="button" aria-label="One second earlier" disabled={at <= 1} onClick={() => setDigits(toDigits(at - 1))}>−</button>
              <input
                inputMode="numeric"
                autoComplete="off"
                aria-label="Time in song"
                placeholder="0:00"
                value={formatDigits(digits)}
                onChange={(e) => setDigits(e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 4))}
              />
              <button type="button" aria-label="One second later" disabled={at + 1 >= track.seconds} onClick={() => setDigits(toDigits(at + 1))}>+</button>
            </div>
          </li>
        </ol>
        <button className="primary" disabled={!valid}>{valid ? `Use ${duration(at)}` : "Use"}</button>
      </form>
    </dialog>
  );
}
