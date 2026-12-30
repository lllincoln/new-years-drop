import tracker, { readPick } from "../tracker/index";
import { lookupSong, ownSong } from "./api";
import { expect, test } from "bun:test";
import { baseTitle, cleanArtist, cleanTitle, matchLyrics, mergeSongs, parseLrc, parseWordEnds, toParts, type Entry } from "./lyrics";
import { site } from "./brand";
import { readCookie, ruleFor } from "./visitor";
import { describe, pathFor, titleFor } from "./pages";
import { songs } from "./songs";
import { clock, digitsToSeconds, duration, formatDigits, nextNewYear, phaseAt, playTime, toDigits } from "./time";

const midnight = nextNewYear(new Date(2026, 11, 30, 10));

test("play time lands the moment on midnight", () => {
  expect(midnight).toBe(new Date(2027, 0, 1).getTime());
  expect(clock(playTime(midnight, 72), "en-US").replace(/\s/g, " ")).toBe("11:58:48 PM");
  expect(clock(playTime(midnight, 60.56), "en-US").replace(/\s/g, " ")).toBe("11:58:59 PM");
});

test("countdown phases", () => {
  const play = playTime(midnight, 72);
  const at = (now: number) => phaseAt(now, midnight, 72);
  expect(at(play - 61_000)).toEqual({ name: "waiting", left: 61 });
  expect(at(play - 60_000)).toEqual({ name: "ready", left: 60 });
  expect(at(play - 1)).toEqual({ name: "ready", left: 1 });
  expect(at(play)).toEqual({ name: "play" });
  expect(at(play + 3000)).toEqual({ name: "playing", left: 69 });
  expect(at(midnight - 1)).toEqual({ name: "playing", left: 1 });
  expect(at(midnight)).toEqual({ name: "midnight" });
  expect(phaseAt(midnight, midnight, 0)).toEqual({ name: "play" });
});

test("typed times", () => {
  expect(formatDigits("")).toBe("");
  expect(formatDigits("5")).toBe("0:05");
  expect(formatDigits("112")).toBe("1:12");
  expect(digitsToSeconds("112")).toBe(72);
  for (const s of [5, 48, 60, 72, 605]) expect(digitsToSeconds(toDigits(s))).toBe(s);
  expect(toDigits(0)).toBe("");
  expect(duration(136331)).toBe("37:52:11");
});

test("names", () => {
  expect(cleanTitle("Titanium (feat. Sia)")).toBe("Titanium");
  expect(cleanTitle("Don’t Stop Believin' (2024 Remaster)")).toBe("Don't Stop Believin'");
  expect(cleanTitle("Nevada (feat. X) [Slowed + Reverb]")).toBe("Nevada [Slowed + Reverb]");
  expect(baseTitle("Nevada (feat. X) [Slowed + Reverb]")).toBe("Nevada");
  expect(baseTitle("Nevada - Lofi Mix")).toBe("Nevada");
  expect(baseTitle("(I Can't Get No) Satisfaction")).toBe("(I Can't Get No) Satisfaction");
  expect(cleanArtist("JAŸ-Z")).toBe("JAY-Z");
});

test("reading lyric files", () => {
  expect(parseLrc("[ar: X]\n[00:15.01] One\n[00:20.00]\n[01:02.5][00:05.00] Two\n[00:30.00] ♪")).toEqual([
    { at: 5, text: "Two" },
    { at: 15.01, text: "One" },
    { at: 20, text: "" },
    { at: 30, text: "" },
    { at: 62.5, text: "Two" },
  ]);
  const file = `lines:
- text: One two
  start_ms: 45000
  end_ms: 47581
  words:
  - text: 'One '
    start_ms: 45000
  - text: two
    start_ms: 47557
- text: No words
  start_ms: 50000
  end_ms: 52000
`;
  const ends = parseWordEnds(file);
  expect(ends).toHaveLength(1);
  expect(ends[0]!.end).toBeCloseTo(47.907);
});

const song = { title: "Song", artist: "Band", seconds: 200 };
const lrc = (stretch: number, tail = "") =>
  [["alpha", 10], ["bravo", 20], ["charlie", 30], ["delta", 60]]
    .map(([t, s]) => `[00:${(Number(s) * stretch).toFixed(2)}] ${t}`)
    .join("\n") + tail;
const file = (over: Partial<Entry> = {}): Entry => ({
  trackName: "Song", artistName: "Band", duration: 200, syncedLyrics: lrc(1), ...over,
});
const starts = (entries: Entry[], over = {}) => matchLyrics(entries, { ...song, ...over })?.map((l) => l.at) ?? null;

test("finds this recording's lyrics", () => {
  expect(starts([file()])).toEqual([10, 20, 30, 60]);
  expect(starts([file({ duration: 260 })])).toBeNull();
  expect(starts([])).toBeNull();
  expect(starts([file({ syncedLyrics: null })])).toBeNull();
});

test("ignores other songs and covers", () => {
  expect(starts([file({ artistName: "Someone Else" })])).toBeNull();
  expect(starts([file({ trackName: "Different" })])).toBeNull();
  expect(starts([file({ artistName: "The Band & Friend" })])).not.toBeNull();
});

test("rejects the original's timings pasted onto another version", () => {
  const original = [file(), file(), file()];
  const pasted = file({ duration: 260 });
  const slowed = { title: "Song [Slowed]", seconds: 260 };
  expect(starts([...original, pasted], slowed)).toBeNull();
  expect(starts([...original, pasted, file({ duration: 260, syncedLyrics: lrc(1.3) })], slowed)).toEqual([13, 26, 39, 78]);
  expect(starts([...original, pasted])).toEqual([10, 20, 30, 60]);
});

test("accepts a less common length of the normal version", () => {
  const longer = [1, 2, 3, 4].map(() => file({ duration: 210 }));
  expect(starts([...longer, file(), file()])).toEqual([10, 20, 30, 60]);
});

test("one odd file doesn't outvote the rest", () => {
  expect(starts([file({ syncedLyrics: lrc(1.2) }), file(), file()])).toEqual([10, 20, 30, 60]);
});

test("where the vocals end", () => {
  const cleared = (s: string) => file({ syncedLyrics: lrc(1, `\n[00:${s}]`) });
  expect(matchLyrics([cleared("38.00"), cleared("34.00")], song)![2]!.end).toBe(34);
  const timed = file({
    hasWordSync: true,
    lyricsfile: "lines:\n- text: charlie\n  start_ms: 30100\n  end_ms: 32000\n  words:\n  - text: charlie\n    start_ms: 31000\n",
  });
  expect(matchLyrics([cleared("34.00"), timed], song)![2]!.end).toBe(32);
});

test("instrumental parts", () => {
  expect(toParts([{ at: 10, text: "Verse" }, { at: 45.7, text: "Before", end: 47.9 }, { at: 61.5, text: "After", end: 63 }], 66)).toEqual([
    { kind: "gap", at: 0, to: 10 },
    { kind: "line", at: 10, text: "Verse" },
    { kind: "gap", at: 12, to: 45 },
    { kind: "line", at: 45.7, text: "Before" },
    { kind: "gap", at: 48, to: 61 },
    { kind: "line", at: 61.5, text: "After" },
  ]);
});

test("mergeSongs", () => {
  const song = (id: string, title: string, artist: string, seconds: number) => ({ id, title, artist, seconds });
  const deezer = [song("d1", "Took Her To The O", "King Von", 194), song("d2", "Crazy Story (feat. Lil Durk)", "King Von", 195)];
  const apple = [
    song("a1", "Took Her to the O (Jersey Club)", "FaithGangg", 123.4),
    song("a2", "Took Her to the O", "King Von", 195.9),
    song("a3", "Crazy Story", "King Von & Lil Durk", 195.4),
    song("a4", "Took Her to the O", "King Von", 240),
  ];
  expect(mergeSongs(deezer, apple).map((s) => s.id)).toEqual(["d1", "a1", "d2", "a4"]);
  expect(mergeSongs([], apple)).toEqual(apple);
  expect(mergeSongs(deezer, [])).toEqual(deezer);
});

test("a song no database has", async () => {
  const song = ownSong("  My remix & more ");
  expect(song.title).toBe("My remix & more");
  const link = new URL(pathFor(song, 75), "https://x.test");
  expect(await lookupSong(link.searchParams.get("song")!)).toEqual(song);
  expect(await lookupSong("my: ")).toBeNull();
});

test("song pages", () => {
  expect(new Set(songs.map((s) => s.slug)).size).toBe(songs.length);
  expect(new Set(songs.map((s) => s.id)).size).toBe(songs.length);
  for (const s of songs) {
    expect(s.slug).toMatch(/^[a-z0-9-]+$/);
    expect(s.at).toBeGreaterThan(0);
    expect(s.at).toBeLessThan(s.seconds);
    expect(pathFor(s, s.at)).toBe(`/${s.slug}`);
    expect(titleFor(s).length).toBeLessThanOrEqual(70);
  }
  const brightside = songs.find((s) => s.slug === "mr-brightside")!;
  expect(describe(brightside)).toStartWith("Press play at 11:59:02 PM on New Year’s Eve and the chorus in Mr. Brightside");
  expect(pathFor(brightside, 10)).toBe("/?song=1526194192&at=10");
  expect(pathFor(null, null)).toBe("/");
});

test("who gets asked about the cookie", () => {
  const trace = (loc: string) => `fl=1\nh=x\nip=1.1.1.1\nloc=${loc}\ntls=TLSv1.3\n`;
  for (const c of ["DE", "FR", "IE", "GB", "NO", "RE"]) expect(ruleFor(trace(c))).toBe("ask");
  for (const c of ["US", "CA", "AU", "BR", "JP"]) expect(ruleFor(trace(c))).toBe("allowed");
  for (const t of [trace("XX"), trace("T1"), "", "<html>"]) expect(ruleFor(t)).toBe("unknown");
  const id = "0b0e7a52-5f0c-4c5e-9d5a-1f2e3d4c5b6a";
  expect(readCookie(`a=1; visitor=${id}; b=2`)).toBe(id);
  expect(readCookie("visitor=no")).toBe("no");
  for (const c of ["", "xvisitor=no", "visitor=", "visitor=nope", "visitor=<b>"]) expect(readCookie(c)).toBeUndefined();
});

test("counting picks", async () => {
  const visit = "0b0e7a52-5f0c-4c5e-9d5a-1f2e3d4c5b6a";
  const pick = { token: "good", visit, id: "dz874915642", title: "Took Her To The O", artist: "King Von", kind: "line", text: "Von, Von", at: 3.4 };
  expect(readPick(JSON.stringify(pick))).toEqual({ ...pick, at: 3 });
  expect(readPick(JSON.stringify({ ...pick, title: "x".repeat(500) }))!.title).toHaveLength(120);
  expect(readPick(JSON.stringify({ ...pick, visit: undefined }))!.visit).toBe("");
  const wrong = [{ visit: "me" }, { visit: 5 }, { token: "" }, { token: undefined }, { token: "x".repeat(2049) }, { at: "3" }, { at: -1 }, { id: "?" }, { kind: "x" }];
  for (const bad of ["", "null", "[]", "{", "x".repeat(5000), ...wrong.map((w) => JSON.stringify({ ...pick, ...w }))])
    expect(readPick(bad)).toBeNull();

  const points: { indexes: string[]; blobs: string[]; doubles: number[] }[] = [];
  const used = new Set<string>();
  let calls = 0;
  let checks = 0;
  const env = {
    PICKS: { writeDataPoint: (p: (typeof points)[number]) => void points.push(p) },
    LIMIT: { limit: async ({ key }: { key: string }) => ({ success: key !== "9.9.9.9" && ++calls > 0 }) },
    TURNSTILE_SECRET: "secret",
  };
  const answers: Record<string, object> = {
    good: { success: true, action: "pick", hostname: site },
    second: { success: true, action: "pick", hostname: site },
    elsewhere: { success: true, action: "pick", hostname: "evil.test" },
    other: { success: true, action: "login", hostname: site },
  };
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (_url: string, init: { body: URLSearchParams }) => {
    checks++;
    const token = init.body.get("response")!;
    if (token === "down") throw new Error("offline");
    const answer = used.has(token) ? { success: false } : (answers[token] ?? { success: false });
    used.add(token);
    return Response.json(answer);
  }) as unknown as typeof fetch;
  try {
    const send = (body: object, headers: Record<string, string> = {}) =>
      tracker
        .fetch(
          Object.assign(
            new Request("https://x.test/pick", {
              method: "POST",
              body: JSON.stringify(body),
              headers: { origin: `https://${site}`, "cf-connecting-ip": "1.1.1.1", ...headers },
            }),
            { cf: { country: "CA" } },
          ),
          env,
        )
        .then((r) => r.status);
    expect(await send(pick, { origin: "https://elsewhere.test" })).toBe(403);
    expect(await send(pick, { "cf-connecting-ip": "9.9.9.9" })).toBe(429);
    expect(await send({ nope: 1 })).toBe(400);
    expect(checks).toBe(0); // none of those got as far as the captcha
    expect(await send(pick)).toBe(204);
    expect(await send(pick)).toBe(403); // the same token again
    for (const token of ["fake", "elsewhere", "other", "down"]) expect(await send({ ...pick, token })).toBe(403);
    expect(points).toHaveLength(1);
    expect(points[0]!.blobs).toEqual(["Took Her To The O", "King Von", "line", "Von, Von", "dz874915642", "CA", visit]);
    expect(points[0]!.indexes).toEqual([visit]);
    expect(JSON.stringify(points)).not.toContain("1.1.1.1");
    expect(await send({ ...pick, token: "second", id: `my:${"é".repeat(80)}` })).toBe(204);
  } finally {
    globalThis.fetch = realFetch;
  }
});
