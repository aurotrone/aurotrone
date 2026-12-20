---
summary: "Generated inventory of Aurotrone plugins shipped in core, published externally, or kept source-only"
read_when:
  - You are deciding whether a plugin ships in the core npm package or installs separately
  - You are updating bundled plugin package metadata or release automation
  - You need the current internal vs external plugin list
title: "Plugin inventory"
---

<!-- Generated file. Do not edit by hand.
Run `pnpm plugins:inventory:gen` to rebuild it. -->

This page lists every Aurotrone plugin with its package, install route, and
description. Operators use it to find a plugin and to see whether that plugin
needs a separate install. Maintainers use it to check bundled plugin metadata
and release automation.

## Definitions

- **Core npm package:** built into the `aurotrone` npm package and available without a separate plugin install.
- **Official external package:** O-maintained plugin omitted from the core npm package, kept in this official inventory, and installed on demand through ClawHub and/or npm.
- **Source checkout only:** repo-local plugin omitted from published npm artifacts and not advertised as an installable package.

Source checkouts are different from npm installs: after `pnpm install`, bundled
plugins load from `extensions/<id>` so local edits and package-local workspace
dependencies are available.

## Install a plugin

Use the install route in each entry to decide whether install is needed. Plugins
that say `included in Aurotrone` are already present in the core package.
Official external packages need one install. Installation applies to the running
local Gateway without restarting it; start the Gateway if it was stopped.

For example, Discord is an official external package:

```bash
aurotrone plugins install @o/discord
aurotrone plugins inspect discord --runtime --json
```

Package specs, including `@o/*`, install from ClawHub by default. Only
bare plugin ids without a version or tag retain bundled and official catalog
shortcuts. Use `clawhub:@o/discord`
or `npm:@o/discord` when you need an explicit source. After install,
follow the plugin's setup doc, such as [Discord](/channels/discord), to add
credentials and channel config. See
[Manage plugins](/plugins/manage-plugins) for update, uninstall, and publishing
commands.

Each entry lists the package, distribution route, and description.

## Core npm package

80 plugins

- **[a2a](/plugins/reference/a2a)** (`@o/a2a`) - included in O. A2A v1.0 Agent-to-Agent protocol channel plugin.

- **[active-memory](/plugins/reference/active-memory)** (`aurotrone`) - included in O. Runs bounded pre-reply memory retrieval and implements per-agent Remember across conversations for eligible private conversations.

- **[admin-http-rpc](/plugins/admin-http-rpc)** (`@o/admin-http-rpc`) - included in O. Aurotrone admin HTTP RPC endpoint.

- **[advisor](/plugins/reference/advisor)** (`@o/advisor`) - included in O. Reviews ongoing agent work on the session's own model and offers one short correction.

- **[agent-guidance](/plugins/agent-guidance)** (`@o/agent-guidance`) - included in O. Shares instruction files across selected agents without editing their workspace files.

- **[agentsapi](/plugins/agentsapi)** (`@o/agentsapi`) - included in O. OpenAI Agents API harness with hosted or self-hosted sessions.

- **[alibaba](/plugins/reference/alibaba)** (`@o/alibaba-provider`) - included in O. Adds video generation provider support.

- **[anthropic](/plugins/reference/anthropic)** (`@o/anthropic-provider`) - included in O. Anthropic models, Claude CLI, and native Claude session catalog.

- **[apple-fm](/plugins/apple-fm)** (`@o/apple-fm-provider`) - included in O. On-device Apple Intelligence inference for lightweight setup and short tasks.

- **[autoreview](/plugins/reference/autoreview)** (`@o/autoreview`) - included in O. Review changes in the current sandbox with the installed Auto Review helper.

- **[azure-speech](/plugins/reference/azure-speech)** (`@o/azure-speech`) - included in O. Azure AI Speech text-to-speech (MP3, native Ogg/Opus voice notes, PCM telephony).

- **[beam](/plugins/beam)** (`@o/beam`) - included in O. Receive coding-session snapshots for viewing and Team handoff.

- **[bifrost](/plugins/reference/bifrost)** (`@o/bifrost-provider`) - included in O. Adds Bifrost model provider support to O.

- **[bonjour](/plugins/reference/bonjour)** (`@o/bonjour`) - included in O. Advertise the local Aurotrone gateway over Bonjour/mDNS.

- **[browser](/plugins/reference/browser)** (`@o/browser-plugin`) - included in O. Adds agent-callable tools.

- **[canvas](/plugins/reference/canvas)** (`@o/canvas-plugin`) - included in O. Presents hosted widget documents on paired macOS panels.

- **[clawrouter](/plugins/reference/clawrouter)** (`@o/clawrouter`) - included in O. Adds ClawRouter model provider support to O.

- **[cloudflare](/plugins/cloudflare)** (`@o/cloudflare`) - included in Aurotrone, and also from npm or ClawHub: `@o/cloudflare`. Cloudflare R2 storage for named Aurotrone storage locations.

- **[code-mode-quickjs](/plugins/reference/code-mode-quickjs)** (`@o/code-mode-quickjs`) - included in O. Hardened JavaScript execution for Code Mode using QuickJS in WebAssembly.

- **[copilot-proxy](/plugins/reference/copilot-proxy)** (`@o/copilot-proxy`) - included in O. Adds Copilot Proxy model provider support to O.

- **[crabbox](/plugins/reference/crabbox)** (`@o/crabbox-provider`) - included in O. Cloud worker provider and lease-backed sandbox backend for the Crabbox CLI.

- **[cua-computer](/plugins/reference/cua-computer)** (`@o/cua-computer`) - included in O. Experimental CUA Driver computer control for macOS, Windows, and Linux node hosts.

- **[deep-research](/plugins/reference/deep-research)** (`@o/deep-research`) - included in O. Bounded research with source-backed findings and explicit gaps.

- **[deepgram](/plugins/reference/deepgram)** (`@o/deepgram-provider`) - included in O. Deepgram audio transcription with Nova and Flux models, plus realtime speech recognition.

- **[device-pair](/plugins/reference/device-pair)** (`aurotrone`) - included in O. Generate setup codes and approve device pairing requests.

- **[document-extract](/plugins/reference/document-extract)** (`@o/document-extract-plugin`) - included in O. Extract text and fallback page images from local document attachments.

- **[elevenlabs](/plugins/reference/elevenlabs)** (`@o/elevenlabs-speech`) - included in O. Adds media understanding provider support. Adds realtime transcription provider support. Adds text-to-speech provider support.

- **[fal](/plugins/reference/fal)** (`@o/fal-provider`) - included in O. Adds fal model provider support to O.

- **[file-transfer](/plugins/reference/file-transfer)** (`@o/file-transfer`) - included in O. Fetch, list, and write files on paired nodes via dedicated node commands. Bypasses bash stdout truncation by using base64 over node.invoke for binaries up to 16 MB.

- **[geolocation](/plugins/geolocation)** (`@o/geolocation-plugin`) - included in O. Resolves client IP addresses to a coarse city using a locally cached IP-geolocation database.

- **[github](/plugins/github)** (`@o/github`) - included in O. Public GitHub link previews and document reader.

- **[github-copilot](/plugins/reference/github-copilot)** (`@o/github-copilot-provider`) - included in O. Adds GitHub Copilot model provider support to O.

- **[google](/plugins/reference/google)** (`@o/google-plugin`) - included in O. Adds Google, Google Gemini CLI, Google Vertex model provider support to O.

- **[huggingface](/plugins/reference/huggingface)** (`@o/huggingface-provider`) - included in O. Inference Providers and optional Hub tools for models, datasets, Spaces, and papers.

- **[imap](/plugins/reference/imap)** (`@o/imap`) - included in O. Watch IMAP mailboxes and dispatch authenticated incoming email to isolated agent sessions.

- **[kie](/plugins/reference/kie)** (`@o/kie-provider`) - included in O. Adds Kie model provider support to O.

- **[knowledge](/plugins/knowledge)** (`@o/knowledge`) - included in O. Evidence-backed knowledge, inspectable in O.

- **[linux-node](/plugins/reference/linux-node)** (`@o/linux-node`) - included in O. Desktop notifications, camera capture, and location for Linux node hosts.

- **[litellm](/plugins/reference/litellm)** (`@o/litellm-provider`) - included in O. Adds LiteLLM model provider support to O.

- **[llama-cpp](/plugins/llama-cpp)** (`@o/llama-cpp-provider`) - included in Aurotrone, and also from npm or ClawHub: `@o/llama-cpp-provider`. Managed and external llama.cpp servers for GGUF chat, embeddings and local images.

- **[llm-task](/plugins/reference/llm-task)** (`@o/llm-task`) - included in O. Generic JSON-only LLM tool for structured tasks callable from workflows.

- **[llmman](/plugins/reference/llmman)** (`@o/llmman-provider`) - included in O. Adds llmman model provider support to O.

- **[lmstudio](/plugins/reference/lmstudio)** (`@o/lmstudio-provider`) - included in O. Adds LM Studio model provider support to O.

- **[logbook](/plugins/logbook)** (`@o/logbook`) - included in O. Automatic work journal: captures periodic screen snapshots from a paired node and turns them into a reviewable timeline of your day.

- **[mcp-events](/plugins/reference/mcp-events)** (`@o/mcp-events`) - included in O. Subscribe to events from configured MCP accounts and trigger authored automations.

- **[mcp-relay](/plugins/mcp-relay)** (`@o/mcp-relay`) - included in O. Connect remote MCP clients to your Aurotrone Gateway.

- **[memory-core](/plugins/reference/memory-core)** (`@o/memory-core`) - included in O. Adds agent-callable tools.

- **[memory-wiki](/plugins/memory-wiki)** (`@o/memory-wiki`) - included in O. Persistent wiki compiler and Obsidian-friendly knowledge vault for O.

- **[microsoft](/plugins/reference/microsoft)** (`@o/microsoft-speech`) - included in O. Adds text-to-speech provider support.

- **[microsoft-foundry](/plugins/reference/microsoft-foundry)** (`@o/microsoft-foundry`) - included in O. Adds Microsoft Foundry model provider support to O.

- **[migrate-claude](/plugins/reference/migrate-claude)** (`@o/migrate-claude`) - included in O. Imports Claude Code and Claude Desktop instructions, MCP servers, skills, and safe configuration into O.

- **[migrate-hermes](/plugins/reference/migrate-hermes)** (`@o/migrate-hermes`) - included in O. Imports Hermes configuration, memories, skills, and supported credentials into O.

- **[minimax](/plugins/reference/minimax)** (`@o/minimax-provider`) - included in O. Adds MiniMax, MiniMax Portal model provider support to O.

- **[nvidia](/plugins/reference/nvidia)** (`@o/nvidia-provider`) - included in O. Adds NVIDIA model provider support to O.

- **[oc-path](/plugins/oc-path)** (`@o/oc-path`) - included in O. Adds the aurotrone path CLI for oc:// workspace file addressing.

- **[ollama](/plugins/reference/ollama)** (`@o/ollama-provider`) - included in O. Adds Ollama, Ollama Cloud model provider support to O.

- **[omlx](/plugins/reference/omlx)** (`@o/omlx-provider`) - included in O. Adds Omlx model provider support to O.

- **[onepassword](/plugins/onepassword)** (`@o/onepassword`) - included in O. 1Password SecretRef resolver and curated agent broker with approval policy and SQLite audit history.

- **[openai](/plugins/reference/openai)** (`@o/openai-provider`) - included in O. Adds OpenAI model provider support to O.

- **[opencode-go](/plugins/reference/opencode-go)** (`@o/opencode-go-provider`) - included in O. Adds OpenCode Go model provider support to O.

- **[openrouter](/plugins/reference/openrouter)** (`@o/openrouter-provider`) - included in O. Adds OpenRouter model provider support to O.

- **[policy](/plugins/reference/policy)** (`@o/policy`) - included in O. Adds policy-backed doctor checks for workspace conformance.

- **[reef](/plugins/reference/reef)** (`@o/reef`) - included in O. Guarded end-to-end encrypted claw channel.

- **[requesty](/plugins/reference/requesty)** (`@o/requesty-provider`) - included in O. Adds Requesty model provider support to O.

- **[rerank](/plugins/reference/rerank)** (`@o/rerank-provider`) - included in O. Use any /rerank endpoint as a Decision model.

- **[runway](/plugins/reference/runway)** (`@o/runway-provider`) - included in O. Adds video generation provider support.

- **[senseaudio](/plugins/reference/senseaudio)** (`@o/senseaudio-provider`) - included in O. Adds media understanding provider support.

- **[session-share](/plugins/session-share)** (`@o/session-share`) - included in O. Read-only Aurotrone sessions on paired gateways.

- **[sglang](/plugins/reference/sglang)** (`@o/sglang-provider`) - included in O. Adds SGLang model provider support to O.

- **[skill-workshop](/plugins/reference/skill-workshop)** (`@o/skill-workshop`) - included in O. Learned skills each agent saves from its own work.

- **[talk-voice](/plugins/reference/talk-voice)** (`aurotrone`) - included in O. Manage Talk voice selection (list/set).

- **[telegram](/plugins/reference/telegram)** (`@o/telegram`) - included in O. Aurotrone Telegram channel plugin.

- **[together](/plugins/reference/together)** (`@o/together-provider`) - included in O. Adds Together model provider support to O.

- **[tts-local-cli](/plugins/reference/tts-local-cli)** (`@o/tts-local-cli`) - included in O. Adds text-to-speech provider support.

- **[vault](/plugins/vault)** (`@o/vault`) - included in O. HashiCorp Vault SecretRef provider integration.

- **[vllm](/plugins/reference/vllm)** (`@o/vllm-provider`) - included in O. Adds vLLM model provider support to O.

- **[web-readability](/plugins/reference/web-readability)** (`@o/web-readability-plugin`) - included in O. Extract readable article content from local HTML web fetch responses.

- **[workboard](/plugins/workboard)** (`@o/workboard`) - included in O. Dashboard workboard for agent-owned issues and sessions.

- **[x](/plugins/reference/x)** (`@o/x`) - included in O. Allowlisted X mentions and public replies.

- **[xai](/plugins/reference/xai)** (`@o/xai-plugin`) - included in O. xAI provider for Grok models, Grok web and X search, code execution, speech, and media generation.

## Official external packages

104 plugins

- **[abliteration](/plugins/reference/abliteration)** (`@o/abliteration-provider`) - npm or ClawHub: `@o/abliteration-provider`. Aurotrone Abliteration provider plugin.

- **[acpx](/plugins/reference/acpx)** (`@o/acpx`) - npm or ClawHub: `@o/acpx`. Aurotrone ACP runtime backend with plugin-owned session and transport management.

- **[amazon-bedrock](/plugins/reference/amazon-bedrock)** (`@o/amazon-bedrock-provider`) - npm or ClawHub: `@o/amazon-bedrock-provider`. Aurotrone Amazon Bedrock provider plugin with model discovery, embeddings, and guardrail support.

- **[amazon-bedrock-mantle](/plugins/reference/amazon-bedrock-mantle)** (`@o/amazon-bedrock-mantle-provider`) - npm or ClawHub: `@o/amazon-bedrock-mantle-provider`. Aurotrone Amazon Bedrock Mantle provider plugin for OpenAI Responses, Chat Completions, and Anthropic Messages routing.

- **[anthropic-vertex](/plugins/reference/anthropic-vertex)** (`@o/anthropic-vertex-provider`) - npm or ClawHub: `@o/anthropic-vertex-provider`. Aurotrone Anthropic Vertex provider plugin for Claude models on Google Vertex AI.

- **[arcee](/plugins/reference/arcee)** (`@o/arcee-provider`) - npm or ClawHub: `@o/arcee-provider`. Adds Arcee model provider support to O.

- **[baseten](/plugins/reference/baseten)** (`@o/baseten-provider`) - npm or ClawHub: `@o/baseten-provider`. Aurotrone Baseten provider plugin.

- **[brave](/plugins/reference/brave)** (`@o/brave-plugin`) - npm or ClawHub: `@o/brave-plugin`. Aurotrone Brave Search provider plugin for web search.

- **[buzz](/plugins/reference/buzz)** (`@o/buzz`) - npm or ClawHub: `@o/buzz`. Connect Aurotrone agents to Buzz rooms.

- **[byteplus](/plugins/reference/byteplus)** (`@o/byteplus-provider`) - npm or ClawHub: `@o/byteplus-provider`. Adds BytePlus, BytePlus Plan model provider support to O.

- **[celeris](/plugins/reference/celeris)** (`@o/celeris`) - npm or ClawHub: `@o/celeris`. Adds Celeris model provider support to O.

- **[cerebras](/plugins/reference/cerebras)** (`@o/cerebras-provider`) - npm or ClawHub: `@o/cerebras-provider`. Adds Cerebras model provider support to O.

- **[chutes](/plugins/reference/chutes)** (`@o/chutes-provider`) - npm or ClawHub: `@o/chutes-provider`. Adds Chutes model provider support to O.

- **[clickclack](/plugins/reference/clickclack)** (`@o/clickclack`) - npm or ClawHub: `@o/clickclack`. Aurotrone ClickClack channel plugin.

- **[cloudflare-ai-gateway](/plugins/reference/cloudflare-ai-gateway)** (`@o/cloudflare-ai-gateway-provider`) - npm or ClawHub: `@o/cloudflare-ai-gateway-provider`. Adds Cloudflare AI Gateway model provider support to O.

- **[codex](/plugins/reference/codex)** (`@o/codex`) - npm or ClawHub: `@o/codex`. Codex app-server harness and native session catalog.

- **[cohere](/plugins/reference/cohere)** (`@o/cohere-provider`) - npm or ClawHub: `@o/cohere-provider`. Aurotrone Cohere provider plugin.

- **[comfy](/plugins/reference/comfy)** (`@o/comfy-provider`) - npm or ClawHub: `@o/comfy-provider`. Adds ComfyUI model provider support to O.

- **[copilot](/plugins/copilot)** (`@o/copilot`) - npm or ClawHub: `@o/copilot`. Registers the GitHub Copilot agent runtime.

- **[deepinfra](/plugins/reference/deepinfra)** (`@o/deepinfra-provider`) - npm or ClawHub: `@o/deepinfra-provider`. Adds DeepInfra model provider support to O.

- **[deepseek](/plugins/reference/deepseek)** (`@o/deepseek-provider`) - npm or ClawHub: `@o/deepseek-provider`. Adds DeepSeek model provider support to O.

- **[diagnostics-otel](/plugins/reference/diagnostics-otel)** (`@o/diagnostics-otel`) - npm or ClawHub: `@o/diagnostics-otel`. Aurotrone diagnostics OpenTelemetry exporter for metrics, traces, and logs.

- **[diagnostics-prometheus](/plugins/reference/diagnostics-prometheus)** (`@o/diagnostics-prometheus`) - npm or ClawHub: `@o/diagnostics-prometheus`. Aurotrone diagnostics Prometheus exporter for runtime metrics.

- **[diffs](/plugins/reference/diffs)** (`@o/diffs`) - npm or ClawHub: `@o/diffs`. Aurotrone read-only diff viewer plugin and file renderer for agents.

- **[diffs-language-pack](/plugins/reference/diffs-language-pack)** (`@o/diffs-language-pack`) - npm or ClawHub: `@o/diffs-language-pack`. Adds syntax highlighting for languages outside the default diffs viewer set.

- **[discord](/plugins/reference/discord)** (`@o/discord`) - npm or ClawHub: `@o/discord`. Aurotrone Discord channel plugin for channels, DMs, commands, and app events.

- **[duckduckgo](/plugins/reference/duckduckgo)** (`@o/duckduckgo-plugin`) - npm or ClawHub: `@o/duckduckgo-plugin`. Adds web search provider support.

- **[exa](/plugins/reference/exa)** (`@o/exa-plugin`) - npm or ClawHub: `@o/exa-plugin`. Adds web search provider support.

- **[facetime](/plugins/facetime)** (`@o/facetime`) - npm or ClawHub: `@o/facetime`. Experimental FaceTime realtime voice carrier for Aurotrone agents.

- **[fastino](/plugins/reference/fastino)** (`@o/fastino-provider`) - npm or ClawHub: `@o/fastino-provider`. Native GLiDE Boolean, Choice and Score decisions.

- **[featherless](/plugins/reference/featherless)** (`@o/featherless-provider`) - npm or ClawHub: `@o/featherless-provider`. Aurotrone Featherless AI provider plugin.

- **[feishu](/plugins/reference/feishu)** (`@o/feishu`) - npm or ClawHub: `@o/feishu`. Aurotrone Feishu/Lark channel plugin for chats and workplace tools (community maintained by @m1heng).

- **[firecrawl](/plugins/reference/firecrawl)** (`@o/firecrawl-plugin`) - npm or ClawHub: `@o/firecrawl-plugin`. Adds agent-callable tools. Adds web fetch provider support. Adds web search provider support.

- **[fireworks](/plugins/reference/fireworks)** (`@o/fireworks-provider`) - npm or ClawHub: `@o/fireworks-provider`. Adds Fireworks model provider support to O.

- **[fish-audio-speech](/plugins/reference/fish-audio-speech)** (`@o/fish-audio-speech`) - npm or ClawHub: `@o/fish-audio-speech`. Fish Audio hosted text-to-speech with streaming, voice notes, and telephony output.

- **[gmi](/plugins/reference/gmi)** (`@o/gmi-provider`) - npm or ClawHub: `@o/gmi-provider`. Aurotrone GMI Cloud provider plugin.

- **[google-meet](/plugins/google-meet)** (`@o/google-meet`) - npm or ClawHub: `@o/google-meet`. Aurotrone Google Meet participant plugin for joining calls through Chrome or Twilio transports.

- **[googlechat](/plugins/reference/googlechat)** (`@o/googlechat`) - npm or ClawHub: `@o/googlechat`. Aurotrone Google Chat channel plugin for spaces and direct messages.

- **[gradium](/plugins/reference/gradium)** (`@o/gradium-speech`) - npm or ClawHub: `@o/gradium-speech`. Adds text-to-speech provider support.

- **[groq](/plugins/reference/groq)** (`@o/groq-provider`) - npm or ClawHub: `@o/groq-provider`. Adds Groq model provider support to O.

- **[imessage](/plugins/reference/imessage)** (`@o/imessage`) - npm or ClawHub: `@o/imessage`. Aurotrone iMessage channel plugin using imsg on a signed-in Mac.

- **[inworld](/plugins/reference/inworld)** (`@o/inworld-speech`) - npm or ClawHub: `@o/inworld-speech`. Inworld streaming text-to-speech (MP3, OGG_OPUS, PCM telephony).

- **[irc](/plugins/reference/irc)** (`@o/irc`) - npm or ClawHub: `@o/irc`. Aurotrone IRC channel plugin.

- **[kilocode](/plugins/reference/kilocode)** (`@o/kilocode-provider`) - npm or ClawHub: `@o/kilocode-provider`. Adds Kilocode model provider support to O.

- **[kimi](/plugins/reference/kimi)** (`@o/kimi-provider`) - npm or ClawHub: `@o/kimi-provider`. Adds Kimi, Kimi Code, Kimi Coding model provider support to O.

- **[levanto](/plugins/reference/levanto)** (`@o/levanto`) - npm or ClawHub: `@o/levanto`. Native Yes/No, Choice, Scale, Sort, and Tags decisions with explicit abstention.

- **[line](/plugins/reference/line)** (`@o/line`) - npm or ClawHub: `@o/line`. Aurotrone LINE channel plugin for LINE Bot API chats.

- **[liquid-ai](/plugins/reference/liquid-ai)** (`@o/liquid-ai-provider`) - npm or ClawHub: `@o/liquid-ai-provider`. Adds Liquid AI model provider support to O.

- **[lobster](/plugins/reference/lobster)** (`@o/lobster`) - npm or ClawHub: `@o/lobster`. Lobster workflow tool plugin for typed pipelines and resumable approvals.

- **[longcat](/plugins/reference/longcat)** (`@o/longcat-provider`) - npm or ClawHub: `@o/longcat-provider`. Aurotrone LongCat provider plugin.

- **[matrix](/plugins/reference/matrix)** (`@o/matrix`) - npm or ClawHub: `@o/matrix`. Aurotrone Matrix channel plugin for rooms and direct messages.

- **[mattermost](/plugins/reference/mattermost)** (`@o/mattermost`) - npm or ClawHub: `@o/mattermost`. Aurotrone Mattermost channel plugin.

- **[memory-lancedb](/plugins/memory-lancedb)** (`@o/memory-lancedb`) - npm or ClawHub: `@o/memory-lancedb`. Aurotrone LanceDB-backed long-term memory plugin with auto-recall, auto-capture, and vector search.

- **[meta](/plugins/reference/meta)** (`@o/meta-provider`) - npm or ClawHub: `@o/meta-provider`. Adds Meta model provider support to O.

- **[mistral](/plugins/reference/mistral)** (`@o/mistral-provider`) - npm or ClawHub: `@o/mistral-provider`. Adds Mistral model provider support to O.

- **[moonshot](/plugins/reference/moonshot)** (`@o/moonshot-provider`) - npm or ClawHub: `@o/moonshot-provider`. Adds Moonshot model provider support to O.

- **[msteams](/plugins/reference/msteams)** (`@o/msteams`) - npm or ClawHub: `@o/msteams`. Aurotrone Microsoft Teams channel plugin for bot conversations.

- **[muse](/plugins/muse)** (`@o/muse`) - npm or ClawHub: `@o/muse`. Runs Meta models through the Muse Code CLI.

- **[mxc](/plugins/reference/mxc)** (`@o/mxc-sandbox`) - npm or ClawHub: `@o/mxc-sandbox`. OS-level sandboxed tool execution via MXC: runs commands in a Windows ProcessContainer with configured MXC policy files.

- **[nace](/plugins/reference/nace)** (`@o/nace`) - npm or ClawHub: `@o/nace`. Adds Nace model provider support to O.

- **[nextcloud-talk](/plugins/reference/nextcloud-talk)** (`@o/nextcloud-talk`) - npm or ClawHub: `@o/nextcloud-talk`. Aurotrone Nextcloud Talk channel plugin for conversations.

- **[nostr](/plugins/reference/nostr)** (`@o/nostr`) - npm or ClawHub: `@o/nostr`. Aurotrone Nostr channel plugin for NIP-04 encrypted direct messages.

- **[novita](/plugins/reference/novita)** (`@o/novita-provider`) - npm or ClawHub: `@o/novita-provider`. Adds Novita, Novita AI, Novitaai model provider support to O.

- **[onnx](/plugins/onnx)** (`@o/onnx`) - npm or ClawHub: `@o/onnx`. Local typed decisions using pinned ONNX classifiers.

- **[opencode](/plugins/reference/opencode)** (`@o/opencode-provider`) - npm or ClawHub: `@o/opencode-provider`. Adds OpenCode model provider support to O.

- **[openshell](/plugins/reference/openshell)** (`@o/openshell-sandbox`) - npm or ClawHub: `@o/openshell-sandbox`. Aurotrone sandbox backend for the NVIDIA OpenShell CLI with mirrored local workspaces and SSH command execution.

- **[parallel](/tools/parallel-search)** (`@o/parallel-plugin`) - npm or ClawHub: `@o/parallel-plugin`. Adds Parallel model provider support to O.

- **[particle](/plugins/reference/particle)** (`@o/particle-provider`) - npm or ClawHub: `@o/particle-provider`. Adds Particle model provider support to O.

- **[perplexity](/plugins/reference/perplexity)** (`@o/perplexity-plugin`) - npm or ClawHub: `@o/perplexity-plugin`. Adds Perplexity Decisions model provider support to O.

- **[pixverse](/plugins/reference/pixverse)** (`@o/pixverse-provider`) - npm or ClawHub: `@o/pixverse-provider`. Aurotrone PixVerse video generation provider plugin.

- **[qianfan](/plugins/reference/qianfan)** (`@o/qianfan-provider`) - npm or ClawHub: `@o/qianfan-provider`. Adds Qianfan model provider support to O.

- **[qqbot](/plugins/reference/qqbot)** (`@tencent-connect/o-qqbot`) - npm. Aurotrone QQ Bot channel plugin for group and direct-message workflows.

- **[qwen](/plugins/reference/qwen)** (`@o/qwen-provider`) - npm or ClawHub: `@o/qwen-provider`. Adds Qwen, Qwen Cloud, Model Studio, DashScope, Qwen Token Plan, Bailian Token Plan model provider support to O.

- **[radius](/plugins/reference/radius)** (`@o/radius-provider`) - npm or ClawHub: `@o/radius-provider`. Radius model gateway provider.

- **[raft](/plugins/reference/raft)** (`@o/raft`) - npm or ClawHub: `@o/raft`. Aurotrone Raft channel plugin for secure CLI wake bridges.

- **[searxng](/plugins/reference/searxng)** (`@o/searxng-plugin`) - npm or ClawHub: `@o/searxng-plugin`. Adds web search provider support.

- **[signal](/plugins/reference/signal)** (`@o/signal`) - npm or ClawHub: `@o/signal`. Aurotrone Signal channel plugin.

- **[slack](/plugins/reference/slack)** (`@o/slack`) - npm or ClawHub: `@o/slack`. Aurotrone Slack channel plugin for channels, DMs, commands, and app events.

- **[slack-huddles](/plugins/slack-huddles)** (`@o/slack-huddles`) - npm or ClawHub: `@o/slack-huddles`. Join Slack huddles through a dedicated Slack user in Chrome.

- **[sms](/plugins/reference/sms)** (`@o/sms`) - npm or ClawHub: `@o/sms`. Twilio SMS/MMS channel plugin for Aurotrone messages.

- **[stepfun](/plugins/reference/stepfun)** (`@o/stepfun-provider`) - npm or ClawHub: `@o/stepfun-provider`. Adds StepFun, StepFun Plan model provider support to O.

- **[subq](/plugins/subq)** (`@o/subq`) - npm or ClawHub: `@o/subq`. SubQ Snap typed decisions (not a conversational model).

- **[synology-chat](/plugins/reference/synology-chat)** (`@o/synology-chat`) - npm or ClawHub: `@o/synology-chat`. Synology Chat channel plugin for Aurotrone channels and direct messages.

- **[synthetic](/plugins/reference/synthetic)** (`@o/synthetic-provider`) - npm or ClawHub: `@o/synthetic-provider`. Adds Synthetic model provider support to O.

- **[tavily](/plugins/reference/tavily)** (`@o/tavily-plugin`) - npm or ClawHub: `@o/tavily-plugin`. Adds agent-callable tools. Adds web search provider support.

- **[team-reports](/plugins/team-reports)** (`@o/team-reports`) - npm or ClawHub: `@o/team-reports`. Daily, weekly, and monthly team activity reports from GitHub and Discord, with model-written summaries, shown in the Aurotrone app.

- **[teams-meetings](/plugins/teams-meetings)** (`@o/teams-meetings`) - npm or ClawHub: `@o/teams-meetings`. Join Microsoft Teams meetings as a Chrome browser guest.

- **[tencent](/plugins/reference/tencent)** (`@o/tencent-provider`) - npm or ClawHub: `@o/tencent-provider`. Adds Tencent TokenHub, Tencent Tokenplan model provider support to O.

- **[tlon](/plugins/reference/tlon)** (`@o/tlon`) - npm or ClawHub: `@o/tlon`. Aurotrone Tlon/Urbit channel plugin for chat workflows.

- **[tokenjuice](/plugins/reference/tokenjuice)** (`@o/tokenjuice`) - npm or ClawHub: `@o/tokenjuice`. Compacts exec and bash tool results with tokenjuice reducers.

- **[twitch](/plugins/reference/twitch)** (`@o/twitch`) - npm or ClawHub: `@o/twitch`. Aurotrone Twitch channel plugin for chat and moderation workflows.

- **[typesafe](/plugins/typesafe)** (`@o/typesafe`) - npm or ClawHub: `@o/typesafe`. Typed decision provider for hosted Jev and local System One models.

- **[venice](/plugins/reference/venice)** (`@o/venice-provider`) - npm or ClawHub: `@o/venice-provider`. Adds Venice model provider support to O.

- **[vercel-ai-gateway](/plugins/reference/vercel-ai-gateway)** (`@o/vercel-ai-gateway-provider`) - npm or ClawHub: `@o/vercel-ai-gateway-provider`. Adds Vercel AI Gateway model provider support to O.

- **[voice-call](/plugins/voice-call)** (`@o/voice-call`) - npm or ClawHub: `@o/voice-call`. Aurotrone voice-call plugin for Twilio, Telnyx, and Plivo phone calls.

- **[volcengine](/plugins/reference/volcengine)** (`@o/volcengine-provider`) - npm or ClawHub: `@o/volcengine-provider`. Adds Volcengine, Volcengine Plan model provider support to O.

- **[voyage](/plugins/reference/voyage)** (`@o/voyage-provider`) - npm or ClawHub: `@o/voyage-provider`. Adds embedding provider support, including memory search.

- **[vydra](/plugins/reference/vydra)** (`@o/vydra-provider`) - npm or ClawHub: `@o/vydra-provider`. Adds Vydra model provider support to O.

- **[whatsapp](/plugins/reference/whatsapp)** (`@o/whatsapp`) - npm or ClawHub: `@o/whatsapp`. Aurotrone WhatsApp channel plugin for WhatsApp Web chats.

- **[xiaomi](/plugins/reference/xiaomi)** (`@o/xiaomi-provider`) - npm or ClawHub: `@o/xiaomi-provider`. Adds Xiaomi, Xiaomi Token Plan model provider support to O.

- **[zai](/plugins/reference/zai)** (`@o/zai-provider`) - npm or ClawHub: `@o/zai-provider`. Adds Z.AI model provider support to O.

- **[zalo](/plugins/reference/zalo)** (`@o/zalo`) - npm or ClawHub: `@o/zalo`. Aurotrone Zalo channel plugin for bot and webhook chats.

- **[zalouser](/plugins/zalouser)** (`@o/zalouser`) - npm or ClawHub: `@o/zalouser`. Aurotrone Zalo Personal Account plugin via native zca-js integration.

- **[zoom-meetings](/plugins/zoom-meetings)** (`@o/zoom-meetings`) - npm or ClawHub: `@o/zoom-meetings`. Join Zoom meetings as a Chrome browser guest.

## Source checkout only

3 plugins

- **[qa-channel](/plugins/reference/qa-channel)** (`@o/qa-channel`) - source checkout only. Aurotrone QA synthetic channel plugin.

- **[qa-lab](/plugins/reference/qa-lab)** (`@o/qa-lab`) - source checkout only. Aurotrone QA lab plugin with private debugger UI and scenario runner.

- **[visitor-access](/plugins/reference/visitor-access)** (`@o/visitor-access`) - source checkout only. Manage expiring visitor grants through one Cloudflare Access email policy.

## How this page is built

Aurotrone generates this page from the top-level
`extensions/*/o.plugin.json` manifests and the root npm package
`files` exclusions. Optional `package.json` metadata enriches package and
distribution details. Regenerate the page with:

```bash
pnpm plugins:inventory:gen
```
