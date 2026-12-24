import { connect } from 'node:net';
import sharp from 'sharp';
import { config } from './config.ts';
import { Oops } from './questions.ts';

/**
 * Checks an uploaded document before we keep it.
 * With CLAMAV set, ClamAV (a free virus scanner on our own server) reads every file. If it cannot be reached, the file is refused.
 * Without it, we still refuse PDFs that can run something, and draw pictures again so nothing can hide in them.
 */
export const scannerReady = () => !!config.clamav;

function talk(first: string, file?: Buffer, wait = 20_000) {
  const [host, port] = config.clamav.split(':');
  return new Promise<string>((ok, no) => {
    const s = connect({ host, port: Number(port) || 3310 }); let out = '';
    s.setTimeout(wait, () => s.destroy(new Error('The virus scanner did not reply')));
    s.on('error', no).on('data', d => { out += d; if (out.length > 4096) s.destroy(new Error('Too long')) }).on('close', () => ok(out.replace(/\0/g, '').trim()));
    s.on('connect', () => {
      s.write(`z${first}\0`);
      if (!file) return;
      const size = (n: number) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b };
      for (let i = 0; i < file.length; i += 65536) { const part = file.subarray(i, i + 65536); s.write(size(part.length)); s.write(part) }
      s.write(size(0));
    });
  });
}
export const ping = async () => { try { return await talk('PING', undefined, 5_000) === 'PONG' } catch { return false } };

const active = /\/(?:JavaScript|JS|Launch|EmbeddedFiles?|RichMedia|XFA)(?![A-Za-z])/;
/** A name in a PDF may be written with codes, such as /J#53. */
const names = (b: Buffer) => b.toString('latin1').replace(/#([0-9A-Fa-f]{2})/g, (_, x) => String.fromCharCode(parseInt(x, 16)));

/** Gives back the file to keep, and whether a virus scanner read it. */
export async function checkFile(file: Buffer, type: string): Promise<{ file: Buffer; scanned: boolean }> {
  if (config.clamav) {
    let said = '';
    try { said = await talk('INSTREAM', file) } catch (e: any) { console.error('Virus scanner:', e.code ?? e.message) }
    if (/ FOUND$/.test(said)) throw new Oops('Our virus check found a problem in this file. Please make a new copy and try again.');
    if (!/: OK$/.test(said)) throw new Oops('We cannot check files for viruses right now. Please try again in a few minutes.', 503);
  }
  if (type === 'application/pdf' && active.test(names(file))) throw new Oops('This PDF holds a program or another file inside it. Please print it to a new PDF, or send a photo of the page.');
  if (type.startsWith('image/')) {
    try { const img = sharp(file, { limitInputPixels: 80_000_000 }).rotate(); file = await (type === 'image/png' ? img.png() : img.jpeg({ quality: 92 })).toBuffer() }
    catch { throw new Oops('We could not open this picture. Please send it again as JPG, PNG or PDF.') }
  }
  return { file, scanned: !!config.clamav };
}
