# 贡献

CooLink 用 AGPL-3.0-or-later 发布，现在是测试版。它用到的 [Coopanion](https://github.com/Pal-AI-Lab/Coopanion)（AGPL-3.0-or-later）和 [Cortico](https://github.com/Pal-AI-Lab/Cortico)（MIT）是子模块，许可各归各。

## 提 issue 之前

- 一个 issue 只报一个问题：实际发生了什么、期望怎样、怎么复现。
- 写明手机型号、安卓版本、CooLink 的版本（设置页最下面），以及电脑上 Coopanion 或 Cortico 的版本。
- 电脑上的 Coopanion 自己的问题，提到 [Coopanion](https://github.com/Pal-AI-Lab/Coopanion/issues)。
- 安全问题走 [SECURITY.md](SECURITY.md)，不开公开 issue。

## 提 PR 之前

**一条规则**：提交的代码你要能解释清楚，包括用编码代理写的部分。做不到的 PR 会被关掉。

签一份贡献者许可协议（[CLA.md](CLA.md)）。第一次提 PR 时机器人会在评论里贴出协议链接，在 PR 里回一条评论「我已阅读 CLA 文件,并在此签署 CLA」即可，不用签纸。签一次覆盖你之后在这个仓库的所有 PR。在 Coopanion 签过的，这里要另签一次。

CLA 给的是一份宽授权：你保留自己那部分的版权，同时允许本项目以任何许可再授权这些贡献。签过之后，你的贡献会以 AGPL-3.0 对所有人发布，与项目其余部分一致。

只改错别字、注释或文档的 PR 不需要 CLA。机器人认不出这类 PR，仍然会来要签名，由维护者直接放行。

动界面之前先看[设计依据](docs/design.md)，动连接之前先看 [Cortico Link 的用法](docs/link.md)。

## 不收什么

- 第三方素材（角色原画、参考图、音频、模型权重）。要用的话先开 issue，由维护者单独同意。
- 没有现场的防御。拦截、重试、兜底、上限都要有发生过的失败作依据。
- 替 Coo 做决定的机制。程序和 World 把事实交给 Coo，由 Coo 判断。
