/**
 * 打安卓包 dist/coolink.apk。只用安卓 SDK 自带的工具和 JDK,没有第三方依赖。
 *
 *   node scripts/build-android.mjs [--debug]     --debug:可以用 Chrome 开发者工具连进页面
 *
 * SDK 在 ANDROID_HOME,没设就用默认位置;要有 build-tools 和 android-36 以上的平台。签名用本机的调试密钥
 * (~/.android/debug.keystore);正式发布的密钥另定,见 docs/android.md。
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), at = (...p) => join(root, ...p), out = at('dist/android'), win = process.platform === 'win32', debug = process.argv.includes('--debug');
const sdk = process.env.ANDROID_HOME ?? (win ? join(process.env.LOCALAPPDATA, 'Android/Sdk') : join(homedir(), process.platform === 'darwin' ? 'Library/Android/sdk' : 'Android/Sdk'));
const newest = (dir) => readdirSync(join(sdk, dir)).sort((a, b) => parseFloat(a.replace(/^\D+/, '')) - parseFloat(b.replace(/^\D+/, ''))).at(-1);
const tools = join(sdk, 'build-tools', newest('build-tools')), platform = join(sdk, 'platforms', newest('platforms'), 'android.jar');
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ['ignore', 'inherit', 'inherit'], shell: cmd.endsWith('.bat'), ...opts });
const tool = (name) => join(tools, win ? `${name}${name === 'd8' || name === 'apksigner' ? '.bat' : '.exe'}` : name);
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));

for (const need of ['pet/figures.json', 'gen/link.js']) if (!existsSync(at(need))) throw new Error(`没有 ${need},先跑 scripts/sync-pet.mjs 和 scripts/sync-link.mjs`);
const { version } = JSON.parse(readFileSync(at('package.json'), 'utf8'));
const [, major, minor, patch, beta] = /^(\d+)\.(\d+)\.(\d+)(?:-beta\.(\d+))?$/.exec(version).map(Number);
const code = ((major * 100 + minor) * 100 + patch) * 100 + (Number.isNaN(beta) ? 99 : beta);

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'classes'), { recursive: true });
/* 页面 */
const assets = join(out, 'assets');
cpSync(at('app'), join(assets, 'app'), { recursive: true, filter: (f) => !f.endsWith('mock.js') });
for (const f of ['link.js', 'qr.js']) cpSync(at('gen', f), join(assets, 'gen', f));
cpSync(at('pet'), join(assets, 'pet'), { recursive: true });

/* 外壳 */
run(tool('aapt2'), ['compile', '--dir', at('android/res'), '-o', join(out, 'res.zip')]);
run(tool('aapt2'), ['link', '-o', join(out, 'a.apk'), '-I', platform, '--manifest', at('android/AndroidManifest.xml'), '--java', join(out, 'gen'), '--version-code', String(code), '--version-name', version, ...(debug ? ['--debug-mode'] : []), join(out, 'res.zip')]);
run('javac', ['-encoding', 'UTF-8', '-source', '17', '-target', '17', '-Xlint:-options', '-cp', platform, '-d', join(out, 'classes'), ...walk(at('android/src')), ...walk(join(out, 'gen'))]);
run('jar', ['cf', join(out, 'classes.jar'), '-C', join(out, 'classes'), '.']);
run(tool('d8'), ['--release', '--min-api', '30', '--lib', platform, '--output', out, join(out, 'classes.jar')]);
// aapt2 在 Windows 上把资源目录写成反斜杠,安卓读不到,所以由 jar 加进去
run('jar', ['uf', join(out, 'a.apk'), 'classes.dex', 'assets'], { cwd: out });
run(tool('zipalign'), ['-f', '-p', '4', join(out, 'a.apk'), join(out, 'b.apk')]);
const keys = join(homedir(), '.android/debug.keystore');
if (!existsSync(keys)) { mkdirSync(dirname(keys), { recursive: true }); run('keytool', ['-genkeypair', '-keystore', keys, '-storepass', 'android', '-keypass', 'android', '-alias', 'androiddebugkey', '-keyalg', 'RSA', '-validity', '10000', '-dname', 'CN=Android Debug,O=Android,C=US']); }
run(tool('apksigner'), ['sign', '--ks', keys, '--ks-pass', 'pass:android', '--out', at('dist/coolink.apk'), join(out, 'b.apk')]);
console.log(`${relative(process.cwd(), at('dist/coolink.apk'))} ${version} (${code}) ${(statSync(at('dist/coolink.apk')).size / 1e6).toFixed(1)} MB`);
