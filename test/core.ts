/**
 * 连测用的 Core:真的 Cortico(0.3.0 开发分支的检出)、真的 Cormini Persona、真的远程端口,只有模型是脚本。
 * 部署在自己的临时目录,不碰任何装好的 bot。怎么跑见 scripts/test-core.mjs。
 *
 * 本机 `POST http://127.0.0.1:<web>/api/link/code` 出配对码;`GET http://127.0.0.1:<web+2>/seen` 看模型最近收到什么,`/prompt` 看系统提示词。
 */
import { mkdirSync, mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { BotDefinition } from '../vendor/coopanion/vendor/cortico/src/bot.ts';
import { createBot } from '../vendor/coopanion/vendor/cortico/src/bot.ts';
import { loadDeployment } from '../vendor/coopanion/vendor/cortico/src/deploy.ts';
import cormini, { type CorminiConfig } from '../vendor/coopanion/vendor/cortico/bots/cormini/index.ts';
import { FakeLLM, makeCfg, textReply, toolReply } from '../vendor/coopanion/vendor/cortico/tests/core/helpers.ts';

const option = (name: string, fallback: string): string => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? fallback : process.argv[i + 1]!; };
const web = Number(option('web', '17980')), link = Number(option('link', '17981')), host = option('host', '127.0.0.1');
const dir = option('data', '') || mkdtempSync(join(tmpdir(), 'coolink-core-'));
mkdirSync(dir, { recursive: true });

/** 每次回答前想一会儿,像真的模型那样;状态气泡才有东西可显示。 */
class ScriptedModel extends FakeLLM {
  override async chat(...args: Parameters<FakeLLM['chat']>): ReturnType<FakeLLM['chat']> {
    await new Promise((r) => setTimeout(r, 900));
    return super.chat(...args);
  }
}
const llm = new ScriptedModel();
/** 看最后一条是什么,照剧本答。 */
llm.fallback = () => {
  const last = llm.calls.at(-1)!.messages.at(-1)!, text = String(last.content ?? ''), event = /new events?\]/.test(text);
  if (last.role === 'tool' && !event) return /宪法|CONSTITUTION|^\s*\d+[\t|]/m.test(text) ? toolReply([{ name: 'phone_say', args: { script: '【开心】看完了。<眨眼>要我念给你听吗?' } }]) : textReply('');
  if (/\[phone answer\]/.test(text)) return toolReply([{ name: 'phone_say', args: { script: /关掉/.test(text) ? '好,那就先不设。' : '【开心】设好了,到时候叫你。' } }]);
  if (/七点|闹钟/.test(text)) return toolReply([{ name: 'phone_ask', args: { question: '晚上七点要出门,我现在帮你设个闹钟?', options: ['好,设上', '改成六点半', '不用了'] } }]);
  if (/看看|文件/.test(text)) return toolReply([{ name: 'read_file', args: { path: 'CONSTITUTION.md' } }]);
  if (/跳/.test(text)) return toolReply([{ name: 'phone_act', args: { actions: ['dance'] } }, { name: 'phone_say', args: { script: '看好了!' } }]);
  if (/\[phone (typed|voice)\]/.test(text)) return toolReply([{ name: 'phone_say', args: { script: `【挥手】收到:${text.trim().split('\n').at(-1)!.split(/[::]/).at(-1)!.slice(0, 40)}` } }]);
  if (/戳/.test(text)) return toolReply([{ name: 'phone_say', args: { script: '【害羞】干嘛戳我!' } }]);
  return textReply('');
};

const base = makeCfg();
const defaults = (): CorminiConfig => ({
  ...cormini.defaults(), displayName: 'Coo', language: 'zh', providers: base.providers, activeProvider: base.activeProvider, batching: base.batching, worlds: {},
  web: { port: web, theme: 'mint' }, link: { enabled: true, port: link, host },
} as never);
const definition: BotDefinition<CorminiConfig> = { ...cormini, id: 'coolink-test', declares: [], defaults, build: (loaded, worlds) => ({ ...cormini.build(loaded, worlds), llm }) };
const bot = createBot(loadDeployment({ defaults }, dir, dir), definition);
await bot.start();
createServer((req, res) => {
  res.setHeader('content-type', 'application/json; charset=utf-8');
  const calls = llm.calls, last = calls.at(-1);
  res.end(JSON.stringify(req.url === '/prompt' ? last?.messages.find((m) => m.role === 'system')?.content ?? '' : {
    calls: calls.length, tools: last?.tools?.map((t) => t.function?.name ?? (t as { name?: string }).name),
    messages: last?.messages.filter((m) => m.role !== 'system').slice(-14).map((m) => ({ role: m.role, content: m.content, calls: m.tool_calls?.map((c) => `${c.function.name} ${c.function.arguments}`) })),
  }));
}).listen(web + 2, '127.0.0.1');
console.log(`core http://127.0.0.1:${web}  link ${host}:${link}  seen http://127.0.0.1:${web + 2}/seen  data ${dir}`);
