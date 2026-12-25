/* Turns a film into the pictures that play as people scroll the home page. Run: npm run build:film -- path/to/film.mp4
   Needs ffmpeg. The times of the scenes are in src/film.ts; change them there if the film is cut differently.
   Choose how many pictures with --frames 960. More is smoother and heavier. Phones get every second one, in a smaller size. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import { scenes } from '../src/film.ts';

const { values: o, positionals: [file] } = parseArgs({ allowPositionals: true, options: { frames: { type: 'string', default: '960' }, out: { type: 'string', default: 'public/film' } } });
if (!file) throw new Error('Give the path of the film: npm run build:film -- path/to/film.mp4');
if (existsSync(o.out) && !existsSync(join(o.out, 'film.json'))) throw new Error(`${o.out} is not a film folder.`);
const seconds = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' }), last = scenes.at(-1)[3];
if (!(seconds > last)) throw new Error(`The film is ${Math.round(seconds)} seconds long, but the last scene in src/film.ts is at ${last} seconds. Change the times there first.`);
// The film starts at the first scene and stops soon after the last one.
const from = Math.max(0, scenes[0][3] - 1), to = Math.min(seconds, last + 1), n = +o.frames, tmp = mkdtempSync(join(tmpdir(), 'film-')), fresh = `${o.out}.new-${Date.now()}`;
try {
  execFileSync('ffmpeg', ['-v', 'error', '-ss', String(from), '-to', String(to), '-i', file, '-vf', `fps=${n / (to - from)},scale='min(1920,iw)':-2`, '-q:v', '1', '-qmin', '1', join(tmp, '%05d.jpg')], { stdio: 'inherit' });
  const all = readdirSync(tmp).sort(), hash = createHash('sha256'); let bytes = 0;
  for (const d of ['f', 's']) mkdirSync(join(fresh, d), { recursive: true });
  for (let i = 0; i < all.length; i += 8) await Promise.all(all.slice(i, i + 8).map(async (f, j) => { for (const [d, w, q] of [['f', 1920, 76], ['s', 1280, 60]]) if (d === 'f' || (i + j) % 2 === 0) await sharp(join(tmp, f)).resize({ width: w, withoutEnlargement: true }).webp({ quality: q }).toFile(join(fresh, d, `${i + j}.webp`)) }));
  for (let i = 0; i < all.length; i++) { const s = statSync(join(fresh, 'f', `${i}.webp`)).size; bytes += s; hash.update(String(s)) }
  const at = scenes.map(s => 2 * Math.min(Math.floor((all.length - 1) / 2), Math.round((s[3] - from) / (to - from) * all.length / 2)));
  writeFileSync(join(fresh, 'film.json'), JSON.stringify({ frames: all.length, at, push: 0, v: hash.digest('hex').slice(0, 8) }) + '\n');
  const old = join('data', `film-before-${Date.now()}`); if (existsSync(o.out)) { mkdirSync('data', { recursive: true }); renameSync(o.out, old); console.log(`The film that was there is now in ${old}.`) }
  renameSync(fresh, o.out);
  console.log(`${all.length} pictures, ${(bytes / 1e6).toFixed(1)} MB for a computer. Restart the site to see them.`);
} finally { rmSync(tmp, { recursive: true, force: true }) }
