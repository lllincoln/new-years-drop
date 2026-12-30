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

The site is static files, and everything you see runs in the browser.

- **Songs:** Deezer and Apple's iTunes Search together, since Apple leaves out explicit versions. If neither has a song, you can type its name and a time.
- **Lyric timing:** [LRCLIB](https://lrclib.net). It's filled in by volunteers, so `src/lyrics.ts` compares files to avoid timings that belong to another version of the song.
- **Counting picks:** `tracker/` is a separate small Cloudflare Worker that counts which songs and moments get picked, and nothing about who picked them. It checks each one with Turnstile and limits repeats. `bun run deploy:tracker` publishes it and `bun run picks` shows the totals.
