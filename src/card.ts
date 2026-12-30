import { artwork, type Track } from "./api";
import { name, site } from "./brand";

const fallbackColor = "#26262b";

/** Shown when a song has no cover. */
export const note = "M9 4.500 20 2v13.500a3.250 3.250 0 1 1-2-3V6.700l-7 1.600v9.700a3.250 3.250 0 1 1-2-3z";

type Cover = { img: HTMLImageElement | null; color: string };

const covers = new Map<string, Promise<Cover>>();
/** Colors already worked out, so the result screen can open in the right color. */
export const colors = new Map<string, string>();

export function loadCover(track: Track): Promise<Cover> {
  if (!track.art) return Promise.resolve({ img: null, color: fallbackColor });
  const cached = covers.get(track.id);
  if (cached) return cached;
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = artwork(track, 800);
  const cover = img.decode().then(
    () => {
      const color = coverColor(img);
      colors.set(track.id, color);
      return { img, color };
    },
    () => {
      covers.delete(track.id);
      return { img: null, color: fallbackColor };
    },
  );
  covers.set(track.id, cover);
  return cover;
}

/** A dark shade of the cover's strongest color, always dark enough for white text. */
function coverColor(img: HTMLImageElement) {
  const size = 32;
  const ctx = Object.assign(document.createElement("canvas"), { width: size, height: size }).getContext("2d")!;
  ctx.drawImage(img, 0, 0, size, size);
  const px = ctx.getImageData(0, 0, size, size).data;

  // Group by hue rather than averaging, since averaging mixes different colors into brown.
  const bins = Array.from({ length: 18 }, () => ({ weight: 0, hue: 0 }));
  let colorful = 0;
  for (let i = 0; i < px.length; i += 4) {
    const [r, g, b] = [px[i]!, px[i + 1]!, px[i + 2]!];
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    if (d < 12) continue;
    const hue = 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
    const bin = bins[Math.floor(hue / 20) % 18]!;
    bin.weight += d;
    bin.hue += hue * d;
    colorful += d / 255;
  }
  const top = bins.reduce((a, b) => (b.weight > a.weight ? b : a));
  const share = colorful / (size * size);
  if (!top.weight || share < 0.03) return fallbackColor;
  return `hsl(${Math.round(top.hue / top.weight)} ${Math.round(Math.min(0.2 + share, 0.55) * 100)}% 22%)`;
}

function fit(ctx: CanvasRenderingContext2D, text: string, width: number) {
  if (ctx.measureText(text).width <= width) return text;
  let cut = text;
  while (cut && ctx.measureText(`${cut}…`).width > width) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

/** The app icon and name, centered on a point. */
function drawBrand(ctx: CanvasRenderingContext2D, x: number, y: number, family: string, color: string) {
  const icon = 60;
  const gap = 18;
  ctx.font = `600 44px ${family}`;
  const start = x - (icon + gap + ctx.measureText(name).width) / 2;

  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.roundRect(start, y - icon / 2, icon, icon, 15);
  ctx.fill();
  // Same triangle as icon.svg, which is drawn on a 32px grid.
  const at = (n: number) => (n / 32) * icon;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(start + at(12), y - icon / 2 + at(9.5));
  ctx.lineTo(start + at(12), y - icon / 2 + at(22.5));
  ctx.lineTo(start + at(23), y - icon / 2 + at(16));
  ctx.fill();

  ctx.save();
  ctx.fillStyle = "#fff";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(name, start + icon + gap, y + 2);
  ctx.restore();
}

/** Story-sized image, with everything inside the area Instagram and TikTok leave uncovered. */
export async function drawCard(track: Track, time: string, { img, color }: Cover) {
  const family = '"Figtree Variable", sans-serif';
  await Promise.all([400, 600, 700].map((w) => document.fonts.load(`${w} 60px ${family}`)));

  const W = 1080;
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: 1920 });
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, W, 1920);

  const size = 700;
  const left = (W - size) / 2;
  const top = 260;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(left, top, size, size, 28);
  ctx.clip();
  ctx.fillStyle = "rgb(255 255 255 / 0.1)";
  ctx.fillRect(left, top, size, size);
  if (img) ctx.drawImage(img, left, top, size, size);
  else {
    // Same note as Cover.tsx, which is drawn on a 24px grid.
    const scale = 12;
    ctx.translate(W / 2 - 12 * scale, top + size / 2 - 12 * scale);
    ctx.scale(scale, scale);
    ctx.fillStyle = "rgb(255 255 255 / 0.5)";
    ctx.fill(new Path2D(note));
  }
  ctx.restore();

  ctx.textAlign = "center";
  const write = (text: string, y: number, font: string, alpha: number) => {
    ctx.font = `${font} ${family}`;
    ctx.fillStyle = `rgb(255 255 255 / ${alpha})`;
    ctx.fillText(fit(ctx, text, 900), W / 2, y);
  };
  write(track.title, 1056, "600 60px", 1);
  write(track.artist, 1120, "400 44px", 0.72);
  write("Press play on New Year’s Eve at", 1256, "400 44px", 0.72);
  write(time, 1398, "700 148px", 1);
  drawBrand(ctx, W / 2, 1494, family, color);
  write(site, 1572, "400 36px", 0.72);

  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not draw image"))), "image/png"),
  );
}
