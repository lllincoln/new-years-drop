# New Year's Drop

Find out exactly when to press play so your song hits at midnight.

https://newyearsdrop.labs.lincolnmaxwell.com

Pick a song, pick the lyric or drop, and get a play time, a countdown, and an image to share.

## Run it

```bash
bun install
bun run dev
```

`bun test` runs the tests, `bun run typecheck` checks types, and `bun run deploy` publishes to Cloudflare.

## How it works

Everything runs in the browser, with no server and nothing stored.

- **Songs:** Apple's iTunes Search, with Deezer as a backup.
- **Lyric timing:** [LRCLIB](https://lrclib.net). It's filled in by volunteers, so `src/lyrics.ts` compares files to avoid timings that belong to another version of the song.
