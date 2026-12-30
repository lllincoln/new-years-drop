import type { Track } from "./api";
import { cleanArtist, cleanTitle } from "./lyrics";

const services: [name: string, link: (search: string, track: Track) => string][] = [
  ["Spotify", (q) => `https://open.spotify.com/search/${q}`],
  ["Apple Music", (q, { id }) => `https://music.apple.com/us/${/^\d+$/.test(id) ? `song/${id}` : `search?term=${q}`}`],
  ["YouTube Music", (q) => `https://music.youtube.com/search?q=${q}`],
  ["SoundCloud", (q) => `https://soundcloud.com/search/sounds?q=${q}`],
  ["Amazon Music", (q) => `https://music.amazon.com/search/${q}`],
  ["Tidal", (q) => `https://tidal.com/search?q=${q}`],
  ["Deezer", (q, { id }) => `https://www.deezer.com/${id.startsWith("dz") ? `track/${id.slice(2)}` : `search/${q}`}`],
];

/** Opens the song in the app if it's installed, otherwise on the web. */
export function Listen({ track }: { track: Track }) {
  const search = encodeURIComponent(`${cleanTitle(track.title)} ${cleanArtist(track.artist)}`.trim());
  return (
    <div className="listen">
      {services.map(([name, link]) => (
        <a key={name} href={link(search, track)} target="_blank" rel="noreferrer">{name}</a>
      ))}
    </div>
  );
}
