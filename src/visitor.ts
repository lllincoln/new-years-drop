import { site } from "./brand";

/** A random ID in a cookie, to tell how many songs each person picks. "no" means they'd rather not have one. */
const cookie = "visitor";
const days = 90; // as long as the picks are kept

// The EU with its overseas regions, the rest of the EEA, and the UK, where cookies like this need a yes first.
const mustAsk = new Set(
  "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE AX GF GP MF MQ RE YT IS LI NO GB".split(" "),
);

export const readCookie = (cookies: string) =>
  cookies.match(/(?:^|;\s*)visitor=([0-9a-f-]{36}|no)(?:;|$)/)?.[1];

function save(value: string) {
  document.cookie = `${cookie}=${value}; Max-Age=${days * 86400}; Path=/; SameSite=Lax; Secure`;
}

export type Rule = "ask" | "allowed" | "unknown";

/** Reads Cloudflare's own page about the connection. Without a clear answer, no cookie is saved. */
export function ruleFor(trace: string): Rule {
  const country = trace.match(/^loc=([A-Z][A-Z0-9])$/m)?.[1];
  if (!country || country === "XX" || country === "T1") return "unknown";
  return mustAsk.has(country) ? "ask" : "allowed";
}

let rule: Promise<Rule> | undefined;
const getRule = () =>
  (rule ??= fetch("/cdn-cgi/trace", { signal: AbortSignal.timeout(4000) })
    .then((res) => (res.ok ? res.text() : ""))
    .then(ruleFor, () => "unknown"));

/** Whether to show the question. */
export async function shouldAsk() {
  if (location.hostname !== site || readCookie(document.cookie)) return false;
  return (await getRule()) === "ask" && !readCookie(document.cookie);
}

/** Used until there's a cookie, or instead of one. Gone when the page closes. */
let temporary: string | undefined;

export function answer(yes: boolean) {
  save(yes ? (temporary ??= crypto.randomUUID()) : "no");
}

export async function visitorId() {
  const saved = readCookie(document.cookie);
  if (saved && saved !== "no") return saved;
  temporary ??= crypto.randomUUID();
  if (!saved && (await getRule()) === "allowed") save(temporary);
  return temporary;
}
