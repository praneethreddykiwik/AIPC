import sharp from 'sharp';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Q } from './db.ts';
import { dropFile, getFile, putFile } from './files.ts';
import { rules } from './config.ts';
import { Oops } from './questions.ts';

/** Reads a form that carries one file. */
export async function readForm(req: FastifyRequest) {
  const v: Record<string, string> = {}; let file: Buffer | null = null, fileName = '';
  try {
    for await (const p of req.parts({ limits: { fileSize: rules.uploadBytes, files: 1, fields: 20, fieldSize: 20000 } })) {
      if (p.type !== 'file') v[p.fieldname] = String(p.value);
      else if (p.fieldname === 'file') { file = await p.toBuffer(); fileName = p.filename } else p.file.resume();
    }
  } catch (e: any) { throw new Oops(/FST_(REQ_FILE|FILES|FIELDS|PARTS)/.test(e.code) ? 'The file is larger than 10 MB.' : 'We could not read that file. Try again.') }
  return { v, file: file?.length ? file : null, fileName };
}

/** Every photo is drawn again at a sensible size. That also removes hidden details such as where it was taken. */
export async function savePhoto(db: Q, file: Buffer, width = 1600, square = false) {
  let out: Buffer;
  try {
    const img = sharp(file, { limitInputPixels: 50_000_000, animated: false }), m = await img.metadata();
    if (!['jpeg', 'png', 'webp'].includes(m.format ?? '')) throw 0;
    out = await img.rotate().resize({ width, height: square ? width : width, fit: square ? 'cover' : 'inside', withoutEnlargement: !square }).webp({ quality: 80 }).toBuffer();
  } catch { throw new Oops('Add a JPG, PNG or WebP photo. Very large photos may need to be made smaller first.') }
  return putFile(db, 'photo', 'image/webp', out);
}
export const dropPhoto = dropFile;
/** A photo's key changes whenever the photo does, so a browser may keep its copy and only ask if it still may show it. */
export async function sendPhoto(req: FastifyRequest, reply: FastifyReply, db: Q, key = '') {
  reply.header('Cache-Control', 'private, no-cache');
  if (key && req.headers['if-none-match'] === `"${key}"`) return reply.code(304).send();
  const f = await getFile(db, 'photo', key);
  if (!f) throw new Oops('Photo not found.', 404);
  return reply.type(f.type).header('ETag', `"${key}"`).send(f.data);
}
