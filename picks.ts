/** Shows what people are picking: bun run picks */
type Row = Record<string, string | number>;

function query(sql: string): Row[] {
  const run = Bun.spawnSync(["bunx", "cf", "analytics-engine", "sql", "query", "--body", `${sql} FORMAT JSON`]);
  if (!run.success) throw new Error(run.stderr.toString().trim());
  const out = JSON.parse(run.stdout.toString());
  return out.data ?? out;
}

// Everything before this was testing.
const from = "FROM new_years_drop_picks WHERE timestamp > toDateTime('2026-12-30 16:18:30')";
const picks = "SUM(_sample_interval) AS picks";

// By title, since Apple and Deezer have different IDs for the same song.
const [visits] = query(
  `SELECT count() AS visits, avg(songs) AS songs, avg(picks) AS picks FROM (SELECT blob7 AS visit, count(DISTINCT blob1) AS songs, ${picks} ${from} AND blob7 != '' GROUP BY visit)`,
);
const songs = query(`SELECT blob1 AS title, blob2 AS artist, ${picks} ${from} GROUP BY title, artist ORDER BY picks DESC LIMIT 25`);
const moments = query(
  `SELECT blob1 AS title, blob3 AS kind, blob4 AS text, double1 AS at, ${picks} ${from} GROUP BY title, kind, text, at ORDER BY picks DESC LIMIT 25`,
);
const places = query(
  `SELECT blob6 AS country, blob1 AS title, ${picks} ${from} AND blob6 != '' GROUP BY country, title ORDER BY picks DESC LIMIT 5000`,
);

const show = (title: string, rows: object[]) => {
  console.log(`\n${title}`);
  if (rows.length) console.table(rows);
  else console.log("Nothing yet");
};
const time = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

if (Number(visits?.visits)) {
  const { visits: n, songs: each, picks: all } = visits!;
  console.log(`\n${n} visitors with a pick, averaging ${Number(each).toFixed(2)} songs and ${Number(all).toFixed(2)} moments each`);
}
show("Songs", songs.map((r) => ({ picks: Number(r.picks), song: r.title, artist: r.artist || "(typed in)" })));
show(
  "Moments",
  moments.map((r) => ({
    picks: Number(r.picks),
    song: r.title,
    at: time(Number(r.at)),
    moment: r.kind === "line" ? r.text : r.kind === "gap" ? "(instrumental)" : "(typed time)",
  })),
);

const names = new Intl.DisplayNames("en", { type: "region" });
const place = (code: string) => (code === "XX" ? "Unknown" : code === "T1" ? "Tor" : (names.of(code) ?? code));
const countries = Map.groupBy(places, (r) => String(r.country));
show(
  "Countries",
  [...countries]
    .map(([code, rows]) => ({
      picks: rows.reduce((sum, r) => sum + Number(r.picks), 0),
      country: place(code),
      "top songs": rows.slice(0, 3).map((r) => `${r.title} (${r.picks})`).join(", "),
    }))
    .sort((a, b) => b.picks - a.picks),
);
