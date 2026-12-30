/** Shows what people are picking: bun run picks */
// Everything before this was testing.
const table = "new_years_drop_picks WHERE timestamp > toDateTime('2026-12-30 16:18:30')";

function query(sql: string): Record<string, string>[] {
  const run = Bun.spawnSync(["bunx", "cf", "analytics-engine", "sql", "query", "--body", `${sql} FORMAT JSON`]);
  if (!run.success) throw new Error(run.stderr.toString().trim());
  const out = JSON.parse(run.stdout.toString());
  return out.data ?? out.result?.data ?? out;
}

const clock = (s: string) => `${Math.floor(Number(s) / 60)}:${String(Number(s) % 60).padStart(2, "0")}`;

const songs = query(
  `SELECT blob1 AS title, blob2 AS artist, SUM(_sample_interval) AS picks FROM ${table} GROUP BY title, artist ORDER BY picks DESC LIMIT 25`,
);
const moments = query(
  `SELECT blob1 AS title, blob3 AS kind, blob4 AS text, double1 AS at, SUM(_sample_interval) AS picks FROM ${table} GROUP BY title, kind, text, at ORDER BY picks DESC LIMIT 25`,
);

console.log("Songs");
console.table(songs.map((r) => ({ picks: Number(r.picks), song: r.title, artist: r.artist || "(typed in)" })));
console.log("Moments");
console.table(
  moments.map((r) => ({
    picks: Number(r.picks),
    song: r.title,
    at: clock(r.at!),
    moment: r.kind === "line" ? r.text : r.kind === "gap" ? "(instrumental)" : "(typed time)",
  })),
);
