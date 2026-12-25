/* Turns portrait photos into the carved-stone portraits on the first picture of the home page.
   Put the photos in one folder, named as in src/home.ts (gandhi.png, nehru.jpg ...). Run: npm run build:portraits -- path/to/folder */
import sharp from 'sharp';
import { readdirSync } from 'node:fs';
import { join, parse } from 'node:path';

const dir = process.argv[2]; if (!dir) { console.error('Give the folder with the photos.'); process.exit(1); }
const W = 420, H = 456, clamp = x => Math.max(0, Math.min(1, x));
const files = readdirSync(dir).filter(f => /\.(png|jpe?g|webp)$/i.test(f));
await Promise.all(files.map(async file => {
  const g = await sharp(join(dir, file)).flatten({ background: '#fff' }).resize(W, H, { fit: 'cover', position: 'top' }).grayscale().normalise({ lower: 1, upper: 99 }).blur(.6).raw().toBuffer(), out = Buffer.alloc(W * H * 4);
  const at = (x, y) => g[Math.max(0, Math.min(H - 1, y)) * W + Math.max(0, Math.min(W - 1, x))] / 255;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    /* light from the top left picks out the edges, and a soft copy of the photo keeps the likeness */
    const edge = (at(x + 1, y) + at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y) - at(x, y - 1) - at(x - 1, y - 1)) / 2;
    const v = clamp(.5 + (.42 * (.72 + 1.1 * edge) + .58 * (.3 + .7 * at(x, y)) - .5) * 1.08), i = (y * W + x) * 4;
    const d = Math.hypot((x / W - .5) / .53, (y / H - .46) / .55), a = clamp((.98 - d) / .5);
    out[i] = 250 * v; out[i + 1] = 241 * v; out[i + 2] = 216 * v; out[i + 3] = 255 * a * a * (3 - 2 * a);
  }
  await sharp(out, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 74, alphaQuality: 80 }).toFile(new URL(`../public/art/relief-${parse(file).name}.webp`, import.meta.url).pathname);
}));
console.log(`${files.length} portraits made.`);
