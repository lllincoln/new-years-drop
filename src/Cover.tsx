import { useState } from "react";
import { artwork, type Track } from "./api";

const seen = new Set<string>();

type Props = { track: Track; size: 120 | 800; lazy?: boolean; morph?: boolean };

/** Fades in the first time. The large size shows the small one underneath while it loads. */
export function Cover({ track, size, lazy, morph }: Props) {
  const src = artwork(track, size);
  const [ready, setReady] = useState(seen.has(src));
  return (
    <span
      className="cover"
      style={{
        backgroundImage: size === 800 ? `url("${artwork(track, 120)}")` : undefined,
        viewTransitionName: morph ? "cover" : undefined,
      }}
    >
      <img
        src={src}
        alt=""
        crossOrigin="anonymous"
        loading={lazy ? "lazy" : undefined}
        className={ready ? "ready" : ""}
        onLoad={() => {
          seen.add(src);
          setReady(true);
        }}
      />
    </span>
  );
}
