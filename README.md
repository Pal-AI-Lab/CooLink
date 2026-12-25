# CooLink

English ｜ [简体中文](README_zh.md)

[Coopanion](https://github.com/Pal-AI-Lab/Coopanion) on your phone. Coo still lives on your computer, and the phone is another body for it: it stands at the bottom of the screen, you can pet it, talk to it and dress it up, and ask it about things on the computer.

> **Beta (0.1.0-beta.1)**
>
> - There is no released package yet. For now you build it yourself.
> - It needs Coopanion 0.3.0 or Cortico 0.3.0. Both are still in development, on the `dev/0.3.0` branch of their repositories.
> - Android only, version 11 or later. The interface is in Simplified Chinese only.
> - So far it has run on an Android 14 emulator. It has not been tried on a real phone.
> - Until the stable release, the name of its World and the way settings and conversations are stored may change, with no promise of migration.

<p align="center"><img src="docs/images/screens.png" alt="Four CooLink screens: Coo talking, Coo asking a question, the conversation, and dressing Coo" width="960"></p>

## What it does

- Pet Coo, poke it, pick it up and throw it.
- Type, send pictures, hold the microphone to talk, or tap it to keep listening. Speech is recognized by the service built into the phone's system.
- When Coo asks something, tap an option or write your own answer.
- Read the conversation, including what you and Coo said on the computer.
- Change the figure, its colors and accessories, and import Coopanion figure packs.
- After you leave CooLink, what Coo says arrives as a notification you can reply to.
- Turn on floating to have Coo stand over other apps. It is off by default and needs a system permission.

The [feature list](docs/features.md) (in Chinese) compares it with Coopanion item by item.

## Connecting to the computer

The phone and the computer have to be on the same network. In Coopanion, open **Habits → Other devices**, allow phones and other computers to connect, and create a pairing code. Then scan the code with the phone, or pick the computer there and type the code.

The phone talks to the computer directly, not through a server of ours. This connection is not encrypted, so use it only on a network you trust.

## Building

You need Git, Node.js 22 or later, JDK 17 or later, and the Android SDK (build-tools and platform `android-36` or later). It has been built on Windows; macOS and Linux are untested.

```
git clone --recurse-submodules https://github.com/Pal-AI-Lab/CooLink.git
cd CooLink
npm install
npm run sync
npm run build:android
```

The package is `dist/coolink.apk`, signed with your machine's Android debug key. `npm run sync` takes the figure code and textures from the submodule and bundles the Cortico Link library.

## Development

Run `npm run dev` and open <http://127.0.0.1:4371/?mock> to see the interface in a browser with scripted answers. Without `?mock` it connects to a real computer.

To work on the interface, use <http://127.0.0.1:4371/preview>: a phone that turns, folds and has a keyboard, with the model, the system's settings and scenes to pick beside it. The screen updates itself when a file in `app/` changes. `npm run check:ui` walks through every state of the screens in 13 windows and keeps screenshots in `dist/ui/`.

| Path | What is in it |
|---|---|
| `app/` | The interface: plain ES modules, no framework |
| `world/` | CooLink's World: the tools, prompt and events it gives Coo. It runs in the page on the phone |
| `android/` | The Android shell: plain Java, no third-party dependencies |
| `preview/` | The workbench (`workbench.*`), and a preview that needs neither a computer nor a phone, built with `npm run build:preview` |
| `scripts/`, `test/` | Scripts for building and checking, and a Core to test against |
| `vendor/coopanion` | Submodule, following Coopanion's `dev/0.3.0` branch |

The documents are in Chinese: [architecture](docs/architecture.md), [design](docs/design.md), [the Android shell](docs/android.md), and [how it uses Cortico Link](docs/link.md).

## Contributing

Start with [CONTRIBUTING.md](CONTRIBUTING.md). A pull request needs a signed [contributor license agreement](CLA.md); signing is one comment on the pull request. Report security problems through [SECURITY.md](SECURITY.md).

## License

[AGPL-3.0-or-later](LICENSE). Third-party code is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). The figures' textures are not in this repository; the build takes them from Coopanion.
