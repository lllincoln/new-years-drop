/** Midnight at the start of the next year, in the viewer's own time zone. */
export function nextNewYear(now: Date) {
  return new Date(now.getFullYear() + 1, 0, 1).getTime();
}

/** Rounded to a whole second so the clock time and the countdown always agree. */
export function playTime(midnight: number, at: number) {
  return midnight - Math.round(at) * 1000;
}

export function clock(ms: number, locale?: string) {
  return new Date(ms).toLocaleTimeString(locale, {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
}

const pad = (n: number) => String(n).padStart(2, "0");

/** 72 -> "1:12", 4000 -> "1:06:40" */
export function duration(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor(s / 60) % 60;
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

/** Typed digits fill in from the right: "112" -> 72 seconds. */
export function digitsToSeconds(digits: string) {
  return Number(digits.slice(0, -2) || 0) * 60 + Number(digits.slice(-2) || 0);
}

/** 72 -> "112", the reverse of digitsToSeconds. */
export const toDigits = (seconds: number) =>
  `${Math.floor(seconds / 60)}${pad(Math.floor(seconds) % 60)}`.replace(/^0+/, "");

export function formatDigits(digits: string) {
  return digits && `${Number(digits.slice(0, -2) || 0)}:${digits.slice(-2).padStart(2, "0")}`;
}

export type Phase =
  | { name: "waiting"; left: number }
  | { name: "ready"; left: number }
  | { name: "play" }
  | { name: "playing"; left: number }
  | { name: "midnight" };

export function phaseAt(now: number, midnight: number, at: number): Phase {
  const toPlay = playTime(midnight, at) - now;
  const toMidnight = midnight - now;
  if (toPlay > 60_000) return { name: "waiting", left: Math.ceil(toPlay / 1000) };
  if (toPlay > 0) return { name: "ready", left: Math.ceil(toPlay / 1000) };
  if (toPlay > -3000) return { name: "play" };
  if (toMidnight <= 0) return { name: "midnight" };
  return { name: "playing", left: Math.ceil(toMidnight / 1000) };
}
