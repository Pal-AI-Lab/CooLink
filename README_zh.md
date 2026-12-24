# CooLink

[English](README.md) ｜ 简体中文

手机上的 [Coopanion](https://github.com/Pal-AI-Lab/Coopanion)。Coo 还住在你的电脑里，手机是 Coo 的另一个身体：站在屏幕底边，能摸、能说话、能换装扮，电脑上的事也可以在手机上问。

> **测试版（0.1.0-beta.1）**
>
> - 还没有发布安装包，现在只能自己构建。
> - 要配合 Coopanion 0.3.0 或 Cortico 0.3.0 使用，它们也还在开发，代码在两个仓库的 `dev/0.3.0` 分支。
> - 只有安卓版，要安卓 11 或更新的系统。界面只有简体中文。
> - 目前只在安卓 14 的模拟器上跑通过，真手机还没试。
> - 正式版之前，World 的名字、设置和对话记录的存法都可能改，不保证能迁移。

<p align="center"><img src="docs/images/screens.png" alt="CooLink 的四个画面：Coo 说话、Coo 提问、对话记录、设置" width="960"></p>

## 能做什么

- 摸、戳 Coo，把 Coo 拎起来甩出去。
- 打字、发图片、按住麦克风说话，或点一下持续倾听。语音识别用手机系统自带的服务。
- Coo 会提问，点选项就能回答，也可以自己写。
- 看对话记录，里面也有你在电脑上和 Coo 说的话。
- 换形象、配色和配饰，导入 Coopanion 的形象包。
- 离开 CooLink 后，Coo 说的话变成通知，在通知里就能回复。
- 打开悬浮显示，Coo 就站在别的应用上面。默认关，要一项系统权限。

和 Coopanion 逐项的对照见[功能清单](docs/features.md)。

## 连接电脑

手机和电脑要在同一个网络里。在电脑上 Coopanion 的「习惯 → 其他设备」里打开「允许手机和其他电脑连接」，点「生成配对码」，再到手机上扫码，或选中电脑后输入配对码。

手机和电脑直接相连，不经过我们的服务器。这段连接没有加密，请只在信得过的网络里用。

## 构建

需要 Git、Node.js 22 或更新的版本、JDK 17 或更新的版本，以及安卓 SDK（build-tools 和 `android-36` 或更新的平台）。在 Windows 上构建过，macOS 和 Linux 没有试过。

```
git clone --recurse-submodules https://github.com/Pal-AI-Lab/CooLink.git
cd CooLink
npm install
npm run sync
npm run build:android
```

安装包在 `dist/coolink.apk`，用本机的安卓调试密钥签名。`npm run sync` 从子模块里取形象包的代码和贴图，并打包 Cortico Link 的库。

## 开发

`npm run dev` 之后打开 <http://127.0.0.1:4371/?mock>，在浏览器里就能看界面，Coo 的回答是写好的。去掉 `?mock` 会连真的电脑。

调界面用 <http://127.0.0.1:4371/preview>：一台能转屏、折叠、弹键盘的手机，旁边选机型、系统设置和场景，改了 `app/` 里的文件，画面自己更新。`npm run check:ui` 在 13 种窗口里走一遍每一种样子，画面存到 `dist/ui/`。

| 路径 | 内容 |
|---|---|
| `app/` | 界面，普通 ES 模块，没有框架 |
| `world/` | CooLink 的 World：给 Coo 的工具、提示词和事件，在手机的网页里跑 |
| `android/` | 安卓外壳，纯 Java，没有第三方依赖 |
| `preview/` | 调试台（`workbench.*`），和不需要电脑和手机的界面预览，后者用 `npm run build:preview` 打出来 |
| `scripts/`、`test/` | 构建和检查用的脚本，连测用的 Core |
| `vendor/coopanion` | 子模块，跟 Coopanion 的 `dev/0.3.0` 分支 |

- [架构](docs/architecture.md)：界面、设备、Coo 的来源怎么分开，iOS 做到哪里，窗口怎么分档。
- [设计依据](docs/design.md)：界面为什么是这样。加新东西前先看。
- [安卓外壳](docs/android.md)：做法、试过什么、没试过什么。
- [Cortico Link 的用法](docs/link.md)：连接、配对、对话记录用到的接口。

## 贡献

先看 [CONTRIBUTING.md](CONTRIBUTING.md)。提 PR 要签一份[贡献者许可协议](CLA.md)，在 PR 里回一条评论就行。安全问题走 [SECURITY.md](SECURITY.md)。

## 许可

[AGPL-3.0-or-later](LICENSE)。用到的第三方代码见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。形象包的贴图不在这个仓库里，构建时从 Coopanion 取。
