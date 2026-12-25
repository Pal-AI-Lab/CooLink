# 接 Cortico Link 时用的接口

协议见 Cortico `dev/0.3.0` 分支的 [`src/link/`](https://github.com/Pal-AI-Lab/Cortico/tree/dev/0.3.0/src/link)，本体侧的库也在那里（`body.ts` 的 `runLinkBody`、`transport-ws.ts` 的 `webSocketLink`），`scripts/sync-link.mjs` 把它和 `world/` 打成 `gen/link.js`。这里只记 CooLink 用到的部分，按 1.0-preview.5 写。两边版本号要一样才连得上。

## World

- World id 是 `coolink-app`，包名 `cortico-world-coolink-app`，自己的 App World，第一次连上默认启用。配对时报的 App id 是 `coolink`。World id 和包名在正式版之前可能会换：`coolink` 和 `cortico-world-coolink` 现在是 npm 上另一个扩展的名字，两个都装时会撞。换的时候，`world/conversation.ts` 要照样认 `coolink-app` 的旧事件，否则以前的对话在手机上看不到。
- 给 `runLinkBody` 传 `coreUrl`，World 里 `host.coreApi()` 就拿得到 `{ url, headers }`。
- `host.paused()`、`host.language()`、`ctx.botName` 由 Core 当场推，不用轮询。
- World 在网页里跑，只能从 `cortico/world.ts` 引类型，引值会把 Node 的模块带进来；`describeTools` 从 `cortico/core/describe.ts` 引。
- `online` 比 World 的 `start` 早到，`start` 之后才算连上。连着但一直没有 `start`，是在电脑上被停用了。
- `reject`、`code` 是 `world-taken`：这个 World 还记在另一次配对名下。后配对的那台在旧的没连着时接手；旧手机被直接杀掉时 Core 最多 30 秒才发现，所以刚配对完被拒就每 4 秒再连一次，45 秒还不行才提示去电脑上移除。不是刚配对的被拒，就是这部手机被换下来了。
- 二维码：`cortico-link://<host>:<port>?core=<id>&code=<码>&also=<其余地址>`，`app/camera.js` 读。几个地址同时试，应答的 `id` 要和 `core` 一样。
- 收到 `reject`、`code` 是 `token`：这台手机被移除了，回到第一次见面的配对那一步。
- 换了网络、按广播跟到新地址之前，先用 `POST /api/link/prove` 确认对面是配对过的 Core，再发 token。

## 从 Core 拿的

都在远程端口，带 `Authorization: Bearer <token>`；WebSocket 用子协议 `['cortico', 'token.<token>']`。

| 界面上的东西 | 接口 | 备注 |
|---|---|---|
| 对话记录 | `GET /api/events`，带 `archive=1` 才有 Coo 说的话（存了但没投递的事件），`to=<cursor>` 往前翻，`from=<cursor>` 取新的 | `world/conversation.ts` 合并 `desktop-pet` 和 `coolink-app` 两个 World 的事件，不绑桌宠面板的帧；`coolink-app` 事件的 `meta` 和桌宠的同形，所以两边都用 Coopanion 的 `src/chat.ts` 读 |
| 图片 | `GET /api/blob?handle=` | |
| 称呼、回应模式 | `GET`、`POST /api/config`，组 `world:desktop-pet`，键 `worlds.desktop-pet.user`、`worlds.desktop-pet.touch.wakeOn` | 键归桌宠管 |
| 电脑操作 | 同上，组 `world:desktop-pet:cua`，键 `worlds.desktop-pet.cua.enabled` | `cua.risksConfirmed` 不是真时开关不可用，风险在电脑上确认 |
| 暂停、继续 | `POST /api/run/pause`、`/api/run/resume` | |

## 说定的

- 页面来源 `http://coolink.localhost`，远程端口不按来源拒绝。
- 桌宠现在的形象、已装形象包的列表和下载，0.1.0 不做。

## 桌宠和手机同时连着

**Coo 自己选在哪边说**，不自动转发，也不让另一边的身体走开。

- 怎么选写在 `world/ENV_PROMPT.md` 的「在哪边开口」：对方在哪边说就在哪边答；自己要开口时去对方正在用的那边；两边都没在用就在手机上说，会变成通知。只写在手机这边，因为没有手机就没有这个问题。两个 World 不互相依赖，所以不点桌宠的名。
- 人看不看得到手机上的 Coo 由 `coolink-app.presence` 事件说（在应用里、或悬浮在别的应用上都算看得到），用 `pushDeferred` 加 `piggyback`：投递那一刻才写，状态没变就不写。不叫醒 Coo，来回切也只有一句。上下文交接后重新说一次。
- 人在不在电脑前由桌宠那边说（`desktop-pet.presence`）。它不一定在：桌宠没启用、窗口关着时都没有，所以提示词里不提它；没有时 Coo 只能从对话里推断。
- 用本机的 Qwen3.8-27B 试过：Coopanion 真实发出的请求，换掉末尾的事件，七种情形各四遍，28 次都选对。去掉「在哪边开口」那段是 25 次，错的三次都是同一句话两边各说一遍。做悬浮显示时把「在看」改成了「看得到」，又跑 28 次，26 次选对：一次把提醒关火说在了手机上，一次两边都说了。
