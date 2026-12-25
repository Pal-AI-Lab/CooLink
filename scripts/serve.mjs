/**
 * 开发服务:手机上由应用自己拦下请求回文件,这里用 HTTP 给同样的地址。
 *
 * - `/`、`/app/…`:`app/`;`/web/…`:`pet/web/`;`/api/figures`:内置包加上这次导入的包;
 * - `/figure-frame?pack=<id>`:形象包的沙箱页,CSP 与 Coopanion 的 `src/server.ts` 相同:不透明源,导入的包只能读自己的目录;
 * - `/packs/<id>/…`:导入的包;`POST /packs/<id>` 收页面读好的文件表(路径 → base64),只放内存;
 * - `/preview`:调界面的工作台(`preview/workbench.*`),有机型、场景和热更新;`/preview/devices` 是真实机型的屏幕;`/preview/changes` 报 `app/`、`preview/` 里改了哪些文件。
 *
 * `--open-frames`:沙箱页与应用同源。有的内嵌浏览器会拦下不透明源的请求,在那里看要带它;形象包的隔离要另在 Chrome 或手机上测。
 *
 *   node scripts/serve.mjs [端口] [--lan] [--open-frames]
 */
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync, watch } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const port = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? process.env.PORT ?? 4371);
const lan = process.argv.includes('--lan');
const openFrames = process.argv.includes('--open-frames');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
const packs = new Map();

const under = (dir, path) => { const root = join(ROOT, dir) + sep, full = normalize(join(root, path)); return full.startsWith(root) && existsSync(full) && statSync(full).isFile() ? full : null; };

const watching = new Set(), changed = new Set();
let settle = 0;
for (const dir of ['app', 'preview']) watch(join(ROOT, dir), (_, name) => {
  if (!name) return;
  changed.add(`${dir}/${name}`);
  // one save comes as several events
  clearTimeout(settle); settle = setTimeout(() => { for (const res of watching) res.write(`data: ${JSON.stringify([...changed])}\n\n`); changed.clear(); }, 80);
});

createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`), path = decodeURIComponent(url.pathname), self = url.origin;
  const send = (status, body, headers = {}) => { res.writeHead(status, { 'cache-control': 'no-store', ...headers }); res.end(body); };
  const file = (full, headers = {}) => (full ? send(200, readFileSync(full), { 'content-type': MIME[extname(full).toLowerCase()] ?? 'application/octet-stream', ...headers }) : send(404, ''));
  // the sandboxed frame is an opaque origin: its modules, images and fetches are cross-origin
  const cors = { 'access-control-allow-origin': '*' };
  if (path === '/') return file(under('app', 'index.html'));
  if (path === '/preview') return file(under('preview', 'workbench.html'));
  // 真实机型:国产的在仓库里,三星和 Pixel 的取过才有(scripts/sync-devices.mjs)
  if (path === '/preview/devices') return send(200, JSON.stringify([under('test', 'devices/open.json'), under('gen', 'devices.json')].flatMap((f) => (f ? JSON.parse(readFileSync(f, 'utf8')).devices : []))), { 'content-type': MIME['.json'] });
  if (path === '/preview/changes') { res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); res.write(':\n\n'); watching.add(res); return req.on('close', () => watching.delete(res)); }
  if (path.startsWith('/preview/')) return file(under('preview', path.slice(9)));
  if (path === '/figure-frame') {
    const id = url.searchParams.get('pack') ?? '', own = packs.has(id) ? `${self}/packs/${id}/` : "'none'";
    return file(under('pet/web', 'figure-frame.html'), { 'content-security-policy': `${openFrames ? '' : 'sandbox allow-scripts; '}default-src 'none'; script-src ${self}; img-src ${self} data: blob:; style-src 'unsafe-inline'; connect-src ${own}` });
  }
  if (path === '/api/figures') return send(200, JSON.stringify([...JSON.parse(readFileSync(join(ROOT, 'pet', 'figures.json'), 'utf8')), ...[...packs.values()].map((p) => p.entry)]), { 'content-type': MIME['.json'] });
  if (openFrames && path === '/web/body-host.js') return send(200, readFileSync(under('pet/web', 'body-host.js'), 'utf8').replace("'sandbox', 'allow-scripts'", "'sandbox', 'allow-scripts allow-same-origin'"), { 'content-type': MIME['.js'] });
  if (path.startsWith('/gen/')) return file(under('gen', path.slice(5)), cors);
  if (path.startsWith('/web/')) return file(under('pet/web', path.slice(5)), cors);
  if (path === '/pet/packs.js') return file(under('pet', 'packs.js'));
  const m = /^\/packs\/([a-z0-9-]+)(?:\/(.*))?$/.exec(path);
  if (m && req.method === 'POST') {
    const chunks = []; for await (const c of req) chunks.push(c);
    const { entry, files } = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    packs.set(m[1], { entry, files: new Map(Object.entries(files).map(([p, b]) => [p, Buffer.from(b, 'base64')])) });
    return send(200, '{}');
  }
  if (m && req.method === 'DELETE') { packs.delete(m[1]); return send(200, '{}'); }
  if (m) {
    const body = packs.get(m[1])?.files.get(m[2]);
    return body ? send(200, body, { 'content-type': MIME[extname(m[2]).toLowerCase()] ?? 'application/octet-stream', ...cors }) : send(404, '');
  }
  return file(under('app', path.replace(/^\/app\//, '/')));
}).listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => console.log(`CooLink 预览 http://127.0.0.1:${port}/\n调界面     http://127.0.0.1:${port}/preview`));
