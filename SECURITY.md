# Security Policy

## Reporting a vulnerability

Report it through [private vulnerability reporting](https://github.com/Pal-AI-Lab/CooLink/security/advisories/new).
Only the maintainers can read the report. Do not open a public issue for it.

Include the CooLink version or commit, the phone and its Android version, the version of Coopanion or
Cortico on the computer, the steps that reproduce it, and what an attacker gains.

## Supported versions

CooLink is in beta. Fixes land on `main`; earlier commits are not patched.

## Scope

In scope: everything in this repository, including the Android shell, the page, the figure packs' sandbox
on the phone and the pairing on the phone's side.

Out of scope:

- The connection between the phone and the computer is not encrypted. This is known and documented in the README.
- Coopanion and Cortico themselves. Report those to [Coopanion](https://github.com/Pal-AI-Lab/Coopanion/security/advisories/new) or [Cortico](https://github.com/Pal-AI-Lab/Cortico/security/advisories/new).

## 中文

发现安全问题请通过[私密漏洞报告](https://github.com/Pal-AI-Lab/CooLink/security/advisories/new)提交，只有维护者能看到内容。不要开公开 issue。

报告里写明 CooLink 的版本或提交、手机型号和安卓版本、电脑上 Coopanion 或 Cortico 的版本、复现步骤、攻击者能得到什么。

CooLink 还是测试版，修复合进 `main`，旧提交不单独打补丁。手机和电脑之间的连接没有加密，这一点已知，写在 README 里。Coopanion 和 Cortico 本身的问题报给它们各自的仓库。
