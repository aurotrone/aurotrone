# Aurotrone — Your assistant, on your devices, in your chats


<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/aurotrone/aurotrone/main/docs/assets/aurotrone-banner-light.png">
    <img src="https://raw.githubusercontent.com/aurotrone/aurotrone/main/docs/assets/aurotrone-banner-dark.png" alt="Aurotrone — Your personal AI assistant, running on your own devices.">
  </picture>
</p>

<p align="center">
  <a href="https://github.com/aurotrone/aurotrone/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/aurotrone/aurotrone/ci.yml?branch=main&style=flat-square&label=ci" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green?style=flat-square" alt="License: MIT"></a>
  </p>

Aurotrone is an open-source AI assistant that runs on your own computer and meets you in the channels you already use: Discord, iMessage, Slack, Teams, Telegram, WhatsApp, and 20+ more, plus native apps for macOS, iOS, Android, Windows, and Linux. One Gateway runs it as a personal assistant on a laptop or as a shared [multiplayer setup](https://docs.aurotrone.eu.cc/start/multiplayer); configuration is the only difference.

**Yours, with no catch.** State, memory, and credentials live on your hardware. Models and agent harnesses (Claude, Codex, local models) are plugins you can swap without changing anything else. Your prompts go to the model provider and chat platforms you configure, plus any diagnostics export you enable yourself. Aurotrone has no paid tier, hosted service, or token. The architecture case — trusted gateway, untrusted execution, policy enforced by code — is in [Why Aurotrone](https://docs.aurotrone.eu.cc/start/why-aurotrone).

**Update checks and telemetry.** The daily update check is on by default. The Foundation's update service records version and platform details and derives approximate location from the request. Anonymous feature statistics are opt-in. Identifier-free installation counts and update outcomes can be reported without feature opt-in, but only when the receiver advertises support. Set `update.checkOnStart: false` to stop Gateway update telemetry and automatic updates. See [what is sent and how to opt out](https://docs.aurotrone.eu.cc/gateway/telemetry).

[Website](https://aurotrone.eu.cc) · [Docs](https://docs.aurotrone.eu.cc) · [Getting started](https://docs.aurotrone.eu.cc/start/getting-started) · [Why Aurotrone](https://docs.aurotrone.eu.cc/start/why-aurotrone) · [FAQ](https://docs.aurotrone.eu.cc/help/faq) · [Vision](VISION.md) · [DeepWiki](https://deepwiki.com/aurotrone/aurotrone)

## Install

The installer supports macOS, Linux, and Windows. It provisions a supported Node.js runtime when needed.

```bash
curl -fsSL https://aurotrone.eu.cc/install.sh | bash
```

```powershell
iwr -useb https://aurotrone.eu.cc/install.ps1 | iex
```

Already manage Node.js? Install the published package instead (Node 24.16.0+ on 24.x or 26.1.0+; 24.24.0+/26.15.1+ strongly recommended for security):

```bash
npm install -g aurotrone@latest --allow-scripts=aurotrone
```

That command is for npm 12 or npm 11.16+. On npm 11.15 and earlier, omit
`--allow-scripts=aurotrone`. See the
[installation guide](https://docs.aurotrone.eu.cc/install) for the lifecycle script
contract, Docker, Nix, and other deployment paths.

## Quick start

On a fresh install, the installer scripts start onboarding automatically.
Complete the wizard they open. If you installed the package directly with npm,
pnpm, or Bun, run:

```bash
aurotrone onboard --install-daemon
```

After onboarding:

```bash
aurotrone gateway status
aurotrone dashboard
```

Onboarding verifies model access, creates the workspace, and configures the Gateway. The last command opens the Control UI; send a message there to confirm the assistant is working. See the [getting started guide](https://docs.aurotrone.eu.cc/start/getting-started) for channel setup and troubleshooting.

## How it fits together

- The [Gateway](https://docs.aurotrone.eu.cc/gateway) is the local control plane for sessions, tools, events, and channel connections.
- The [Control UI](https://docs.aurotrone.eu.cc/web/control-ui), CLI, and [TUI](https://docs.aurotrone.eu.cc/web/tui) connect to the Gateway.
- [Channels](https://docs.aurotrone.eu.cc/channels) bring the assistant to WhatsApp, Telegram, Slack, Discord, Google Chat, Signal, iMessage, and other messaging services.
- [Companion apps and nodes](https://docs.aurotrone.eu.cc/platforms) add voice, Canvas, camera, screen, and device-local actions on supported platforms.

Aurotrone works with hosted and local [model providers](https://docs.aurotrone.eu.cc/concepts/model-providers). Its [tools](https://docs.aurotrone.eu.cc/tools), [skills](https://docs.aurotrone.eu.cc/tools/skills), and [plugins](https://docs.aurotrone.eu.cc/tools/plugin) extend what an assistant can do.

## Security

Treat inbound messages as untrusted input. DM-capable channels pair unknown senders by default; approve a pairing request with `aurotrone pairing approve <channel> <code>`.

Tools run on the host for the main session unless you configure sandboxing. Read the [security guide](https://docs.aurotrone.eu.cc/gateway/security), [exposure runbook](https://docs.aurotrone.eu.cc/gateway/security/exposure-runbook), and [sandboxing guide](https://docs.aurotrone.eu.cc/gateway/sandboxing) before connecting other users or exposing the Gateway remotely.

## Documentation

| Goal                             | Start here                                                                                                                                                                                                                                                           |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Configure models and auth        | [Models](https://docs.aurotrone.eu.cc/concepts/models) · [Model providers](https://docs.aurotrone.eu.cc/concepts/model-providers)                                                                                                                                            |
| Connect a messaging service      | [Channels](https://docs.aurotrone.eu.cc/channels)                                                                                                                                                                                                                        |
| Add tools, skills, and plugins   | [Tools](https://docs.aurotrone.eu.cc/tools) · [Skills](https://docs.aurotrone.eu.cc/tools/skills) · [Plugins](https://docs.aurotrone.eu.cc/tools/plugin) ·                                                                                         |
| Run apps and device nodes        | [Platforms](https://docs.aurotrone.eu.cc/platforms) · [Nodes](https://docs.aurotrone.eu.cc/nodes)                                                                                                                                                                            |
| Use the CLI and chat commands    | [CLI reference](https://docs.aurotrone.eu.cc/cli) · [Slash commands](https://docs.aurotrone.eu.cc/tools/slash-commands)                                                                                                                                                      |
| Configure or operate the Gateway | [Configuration](https://docs.aurotrone.eu.cc/gateway/configuration) · [Architecture](https://docs.aurotrone.eu.cc/concepts/architecture) · [Updating](https://docs.aurotrone.eu.cc/install/updating) · [Release channels](https://docs.aurotrone.eu.cc/install/development-channels) |

## Development

The repository is a pnpm workspace. Plain `npm install` at the repository root is not supported.

```bash
git clone https://github.com/aurotrone/aurotrone.git
cd aurotrone
pnpm install
pnpm build
pnpm ui:build
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the contribution workflow and the [source setup guide](https://docs.aurotrone.eu.cc/start/setup) for the development loop.

## License

[MIT](LICENSE) © Aurotrone Foundation. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for incorporated or adapted code.
