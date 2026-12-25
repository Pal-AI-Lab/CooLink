/** 一份能导入的形象包,由 Coopanion 自己的测试夹具压成 zip。 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32 } from 'node:zlib';

const dir = fileURLToPath(new URL('../vendor/coopanion/packages/cortico-world-coopanion/tests/fixtures/api2-pack', import.meta.url));

/** 不压缩的 zip。 */
function zip(files) {
  const parts = [], heads = []; let at = 0;
  for (const [path, bytes] of files) {
    const name = Buffer.from(path), h = Buffer.alloc(26); h.writeUInt16LE(20); h.writeUInt32LE(crc32(bytes), 10); h.writeUInt32LE(bytes.length, 14); h.writeUInt32LE(bytes.length, 18); h.writeUInt16LE(name.length, 22);
    const tail = Buffer.alloc(14); tail.writeUInt32LE(at, 10); heads.push(Buffer.from('PK\x01\x02\x14\0', 'latin1'), h, tail, name); parts.push(Buffer.from('PK\x03\x04', 'latin1'), h, name, bytes); at += 30 + name.length + bytes.length;
  }
  const dir = Buffer.concat(heads), end = Buffer.alloc(22); end.write('PK\x05\x06', 'latin1'); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, dir, end]);
}
/** `data` 是 base64。 */
export function samplePack() {
  return { id: JSON.parse(readFileSync(join(dir, 'figure.json'), 'utf8')).id, data: zip(readdirSync(dir).map((f) => [`pack/${f}`, readFileSync(join(dir, f))])).toString('base64') };
}
