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
- **Official external package:** O-maintained plugin omitted from the core npm package, kept in this official inventory, and installed on demand through AuroHub and/or npm.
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
aurotrone plugins install @aurotrone/discord
aurotrone plugins inspect discord --runtime --json
```

Package specs, including `@aurotrone/*`, install from AuroHub by default. Only
bare plugin ids without a version or tag retain bundled and official catalog
shortcuts. Use `aurohub:@aurotrone/discord`
or `npm:@aurotrone/discord` when you need an explicit source. After install,
follow the plugin's setup doc, such as [Discord](/channels/discord), to add
credentials and channel config. See
[Manage plugins](/plugins/manage-plugins) for update, uninstall, and publishing
commands.

Each entry lists the package, distribution route, and description.

## Core npm package

80 plugins

- **[a2a](/plugins/reference/a2a)** (`@aurotrone/a2a`) - included in O. A2A v1.0 Agent-to-Agent protocol channel plugin.

- **[active-memory](/plugins/reference/active-memory)** (`aurotrone`) - included in O. Runs bounded pre-reply memory retrieval and implements per-agent Remember across conversations for eligible private conversations.

- **[admin-http-rpc](/plugins/admin-http-rpc)** (`@aurotrone/admin-http-rpc`) - included in O. Aurotrone admin HTTP RPC endpoint.

- **[advisor](/plugins/reference/advisor)** (`@aurotrone/advisor`) - included in O. Reviews ongoing agent work on the session's own model and offers one short correction.

- **[agent-guidance](/plugins/agent-guidance)** (`@aurotrone/agent-guidance`) - included in O. Shares instruction files across selected agents without editing their workspace files.

- **[agentsapi](/plugins/agentsapi)** (`@aurotrone/agentsapi`) - included in O. OpenAI Agents API harness with hosted or self-hosted sessions.

- **[alibaba](/plugins/reference/alibaba)** (`@aurotrone/alibaba-provider`) - included in O. Adds video generation provider support.

- **[anthropic](/plugins/reference/anthropic)** (`@aurotrone/anthropic-provider`) - included in O. Anthropic models, Claude CLI, and native Claude session catalog.

- **[apple-fm](/plugins/apple-fm)** (`@aurotrone/apple-fm-provider`) - included in O. On-device Apple Intelligence inference for lightweight setup and short tasks.

- **[autoreview](/plugins/reference/autoreview)** (`@aurotrone/autoreview`) - included in O. Review changes in the current sandbox with the installed Auto Review helper.

- **[azure-speech](/plugins/reference/azure-speech)** (`@aurotrone/azure-speech`) - included in O. Azure AI Speech text-to-speech (MP3, native Ogg/Opus voice notes, PCM telephony).

- **[beam](/plugins/beam)** (`@aurotrone/beam`) - included in O. Receive coding-session snapshots for viewing and Team handoff.

- **[bifrost](/plugins/reference/bifrost)** (`@aurotrone/bifrost-provider`) - included in O. Adds Bifrost model provider support to O.

- **[bonjour](/plugins/reference/bonjour)** (`@aurotrone/bonjour`) - included in O. Advertise the local Aurotrone gateway over Bonjour/mDNS.

- **[browser](/plugins/reference/browser)** (`@aurotrone/browser-plugin`) - included in O. Adds agent-callable tools.

- **[canvas](/plugins/reference/canvas)** (`@aurotrone/canvas-plugin`) - included in O. Presents hosted widget documents on paired macOS panels.

- **[aurorouter](/plugins/reference/aurorouter)** (`@aurotrone/aurorouter`) - included in O. Adds AuroRouter model provider support to O.

- **[cloudflare](/plugins/cloudflare)** (`@aurotrone/cloudflare`) - included in Aurotrone, and also from npm or AuroHub: `@aurotrone/cloudflare`. Cloudflare R2 storage for named Aurotrone storage locations.

- **[code-mode-quickjs](/plugins/reference/code-mode-quickjs)** (`@aurotrone/code-mode-quickjs`) - included in O. Hardened JavaScript execution for Code Mode using QuickJS in WebAssembly.

- **[copilot-proxy](/plugins/reference/copilot-proxy)** (`@aurotrone/copilot-proxy`) - included in O. Adds Copilot Proxy model provider support to O.

- **[crabbox](/plugins/reference/crabbox)** (`@aurotrone/crabbox-provider`) - included in O. Cloud worker provider and lease-backed sandbox backend for the Crabbox CLI.

- **[cua-computer](/plugins/reference/cua-computer)** (`@aurotrone/cua-computer`) - included in O. Experimental CUA Driver computer control for macOS, Windows, and Linux node hosts.

- **[deep-research](/plugins/reference/deep-research)** (`@aurotrone/deep-research`) - included in O. Bounded research with source-backed findings and explicit gaps.

- **[deepgram](/plugins/reference/deepgram)** (`@aurotrone/deepgram-provider`) - included in O. Deepgram audio transcription with Nova and Flux models, plus realtime speech recognition.

- **[device-pair](/plugins/reference/device-pair)** (`aurotrone`) - included in O. Generate setup codes and approve device pairing requests.

- **[document-extract](/plugins/reference/document-extract)** (`@aurotrone/document-extract-plugin`) - included in O. Extract text and fallback page images from local document attachments.

- **[elevenlabs](/plugins/reference/elevenlabs)** (`@aurotrone/elevenlabs-speech`) - included in O. Adds media understanding provider support. Adds realtime transcription provider support. Adds text-to-speech provider support.

- **[fal](/plugins/reference/fal)** (`@aurotrone/fal-provider`) - included in O. Adds fal model provider support to O.

- **[file-transfer](/plugins/reference/file-transfer)** (`@aurotrone/file-transfer`) - included in O. Fetch, list, and write files on paired nodes via dedicated node commands. Bypasses bash stdout truncation by using base64 over node.invoke for binaries up to 16 MB.

- **[geolocation](/plugins/geolocation)** (`@aurotrone/geolocation-plugin`) - included in O. Resolves client IP addresses to a coarse city using a locally cached IP-geolocation database.

- **[github](/plugins/github)** (`@aurotrone/github`) - included in O. Public GitHub link previews and document reader.

- **[github-copilot](/plugins/reference/github-copilot)** (`@aurotrone/github-copilot-provider`) - included in O. Adds GitHub Copilot model provider support to O.

- **[google](/plugins/reference/google)** (`@aurotrone/google-plugin`) - included in O. Adds Google, Google Gemini CLI, Google Vertex model provider support to O.

- **[huggingface](/plugins/reference/huggingface)** (`@aurotrone/huggingface-provider`) - included in O. Inference Providers and optional Hub tools for models, datasets, Spaces, and papers.

- **[imap](/plugins/reference/imap)** (`@aurotrone/imap`) - included in O. Watch IMAP mailboxes and dispatch authenticated incoming email to isolated agent sessions.

- **[kie](/plugins/reference/kie)** (`@aurotrone/kie-provider`) - included in O. Adds Kie model provider support to O.

- **[knowledge](/plugins/knowledge)** (`@aurotrone/knowledge`) - included in O. Evidence-backed knowledge, inspectable in O.

- **[linux-node](/plugins/reference/linux-node)** (`@aurotrone/linux-node`) - included in O. Desktop notifications, camera capture, and location for Linux node hosts.

- **[litellm](/plugins/reference/litellm)** (`@aurotrone/litellm-provider`) - included in O. Adds LiteLLM model provider support to O.

- **[llama-cpp](/plugins/llama-cpp)** (`@aurotrone/llama-cpp-provider`) - included in Aurotrone, and also from npm or AuroHub: `@aurotrone/llama-cpp-provider`. Managed and external llama.cpp servers for GGUF chat, embeddings and local images.

- **[llm-task](/plugins/reference/llm-task)** (`@aurotrone/llm-task`) - included in O. Generic JSON-only LLM tool for structured tasks callable from workflows.

- **[llmman](/plugins/reference/llmman)** (`@aurotrone/llmman-provider`) - included in O. Adds llmman model provider support to O.

- **[lmstudio](/plugins/reference/lmstudio)** (`@aurotrone/lmstudio-provider`) - included in O. Adds LM Studio model provider support to O.

- **[logbook](/plugins/logbook)** (`@aurotrone/logbook`) - included in O. Automatic work journal: captures periodic screen snapshots from a paired node and turns them into a reviewable timeline of your day.

- **[mcp-events](/plugins/reference/mcp-events)** (`@aurotrone/mcp-events`) - included in O. Subscribe to events from configured MCP accounts and trigger authored automations.

- **[mcp-relay](/plugins/mcp-relay)** (`@aurotrone/mcp-relay`) - included in O. Connect remote MCP clients to your Aurotrone Gateway.

- **[memory-core](/plugins/reference/memory-core)** (`@aurotrone/memory-core`) - included in O. Adds agent-callable tools.

- **[memory-wiki](/plugins/memory-wiki)** (`@aurotrone/memory-wiki`) - included in O. Persistent wiki compiler and Obsidian-friendly knowledge vault for O.

- **[microsoft](/plugins/reference/microsoft)** (`@aurotrone/microsoft-speech`) - included in O. Adds text-to-speech provider support.

- **[microsoft-foundry](/plugins/reference/microsoft-foundry)** (`@aurotrone/microsoft-foundry`) - included in O. Adds Microsoft Foundry model provider support to O.

- **[migrate-claude](/plugins/reference/migrate-claude)** (`@aurotrone/migrate-claude`) - included in O. Imports Claude Code and Claude Desktop instructions, MCP servers, skills, and safe configuration into O.

- **[migrate-hermes](/plugins/reference/migrate-hermes)** (`@aurotrone/migrate-hermes`) - included in O. Imports Hermes configuration, memories, skills, and supported credentials into O.

- **[minimax](/plugins/reference/minimax)** (`@aurotrone/minimax-provider`) - included in O. Adds MiniMax, MiniMax Portal model provider support to O.

- **[nvidia](/plugins/reference/nvidia)** (`@aurotrone/nvidia-provider`) - included in O. Adds NVIDIA model provider support to O.

- **[oc-path](/plugins/oc-path)** (`@aurotrone/oc-path`) - included in O. Adds the aurotrone path CLI for oc:// workspace file addressing.

- **[ollama](/plugins/reference/ollama)** (`@aurotrone/ollama-provider`) - included in O. Adds Ollama, Ollama Cloud model provider support to O.

- **[omlx](/plugins/reference/omlx)** (`@aurotrone/omlx-provider`) - included in O. Adds Omlx model provider support to O.

- **[onepassword](/plugins/onepassword)** (`@aurotrone/onepassword`) - included in O. 1Password SecretRef resolver and curated agent broker with approval policy and SQLite audit history.

- **[openai](/plugins/reference/openai)** (`@aurotrone/openai-provider`) - included in O. Adds OpenAI model provider support to O.

- **[opencode-go](/plugins/reference/opencode-go)** (`@aurotrone/opencode-go-provider`) - included in O. Adds OpenCode Go model provider support to O.

- **[openrouter](/plugins/reference/openrouter)** (`@aurotrone/openrouter-provider`) - included in O. Adds OpenRouter model provider support to O.

- **[policy](/plugins/reference/policy)** (`@aurotrone/policy`) - included in O. Adds policy-backed doctor checks for workspace conformance.

- **[reef](/plugins/reference/reef)** (`@aurotrone/reef`) - included in O. Guarded end-to-end encrypted assistant channel.

- **[requesty](/plugins/reference/requesty)** (`@aurotrone/requesty-provider`) - included in O. Adds Requesty model provider support to O.

- **[rerank](/plugins/reference/rerank)** (`@aurotrone/rerank-provider`) - included in O. Use any /rerank endpoint as a Decision model.

- **[runway](/plugins/reference/runway)** (`@aurotrone/runway-provider`) - included in O. Adds video generation provider support.

- **[senseaudio](/plugins/reference/senseaudio)** (`@aurotrone/senseaudio-provider`) - included in O. Adds media understanding provider support.

- **[session-share](/plugins/session-share)** (`@aurotrone/session-share`) - included in O. Read-only Aurotrone sessions on paired gateways.

- **[sglang](/plugins/reference/sglang)** (`@aurotrone/sglang-provider`) - included in O. Adds SGLang model provider support to O.

- **[skill-workshop](/plugins/reference/skill-workshop)** (`@aurotrone/skill-workshop`) - included in O. Learned skills each agent saves from its own work.

- **[talk-voice](/plugins/reference/talk-voice)** (`aurotrone`) - included in O. Manage Talk voice selection (list/set).

- **[telegram](/plugins/reference/telegram)** (`@aurotrone/telegram`) - included in O. Aurotrone Telegram channel plugin.

- **[together](/plugins/reference/together)** (`@aurotrone/together-provider`) - included in O. Adds Together model provider support to O.

- **[tts-local-cli](/plugins/reference/tts-local-cli)** (`@aurotrone/tts-local-cli`) - included in O. Adds text-to-speech provider support.

- **[vault](/plugins/vault)** (`@aurotrone/vault`) - included in O. HashiCorp Vault SecretRef provider integration.

- **[vllm](/plugins/reference/vllm)** (`@aurotrone/vllm-provider`) - included in O. Adds vLLM model provider support to O.

- **[web-readability](/plugins/reference/web-readability)** (`@aurotrone/web-readability-plugin`) - included in O. Extract readable article content from local HTML web fetch responses.

- **[workboard](/plugins/workboard)** (`@aurotrone/workboard`) - included in O. Dashboard workboard for agent-owned issues and sessions.

- **[x](/plugins/reference/x)** (`@aurotrone/x`) - included in O. Allowlisted X mentions and public replies.

- **[xai](/plugins/reference/xai)** (`@aurotrone/xai-plugin`) - included in O. xAI provider for Grok models, Grok web and X search, code execution, speech, and media generation.

## Official external packages

104 plugins

- **[abliteration](/plugins/reference/abliteration)** (`@aurotrone/abliteration-provider`) - npm or AuroHub: `@aurotrone/abliteration-provider`. Aurotrone Abliteration provider plugin.

- **[acpx](/plugins/reference/acpx)** (`@aurotrone/acpx`) - npm or AuroHub: `@aurotrone/acpx`. Aurotrone ACP runtime backend with plugin-owned session and transport management.

- **[amazon-bedrock](/plugins/reference/amazon-bedrock)** (`@aurotrone/amazon-bedrock-provider`) - npm or AuroHub: `@aurotrone/amazon-bedrock-provider`. Aurotrone Amazon Bedrock provider plugin with model discovery, embeddings, and guardrail support.

- **[amazon-bedrock-mantle](/plugins/reference/amazon-bedrock-mantle)** (`@aurotrone/amazon-bedrock-mantle-provider`) - npm or AuroHub: `@aurotrone/amazon-bedrock-mantle-provider`. Aurotrone Amazon Bedrock Mantle provider plugin for OpenAI Responses, Chat Completions, and Anthropic Messages routing.

- **[anthropic-vertex](/plugins/reference/anthropic-vertex)** (`@aurotrone/anthropic-vertex-provider`) - npm or AuroHub: `@aurotrone/anthropic-vertex-provider`. Aurotrone Anthropic Vertex provider plugin for Claude models on Google Vertex AI.

- **[arcee](/plugins/reference/arcee)** (`@aurotrone/arcee-provider`) - npm or AuroHub: `@aurotrone/arcee-provider`. Adds Arcee model provider support to O.

- **[baseten](/plugins/reference/baseten)** (`@aurotrone/baseten-provider`) - npm or AuroHub: `@aurotrone/baseten-provider`. Aurotrone Baseten provider plugin.

- **[brave](/plugins/reference/brave)** (`@aurotrone/brave-plugin`) - npm or AuroHub: `@aurotrone/brave-plugin`. Aurotrone Brave Search provider plugin for web search.

- **[buzz](/plugins/reference/buzz)** (`@aurotrone/buzz`) - npm or AuroHub: `@aurotrone/buzz`. Connect Aurotrone agents to Buzz rooms.

- **[byteplus](/plugins/reference/byteplus)** (`@aurotrone/byteplus-provider`) - npm or AuroHub: `@aurotrone/byteplus-provider`. Adds BytePlus, BytePlus Plan model provider support to O.

- **[celeris](/plugins/reference/celeris)** (`@aurotrone/celeris`) - npm or AuroHub: `@aurotrone/celeris`. Adds Celeris model provider support to O.

- **[cerebras](/plugins/reference/cerebras)** (`@aurotrone/cerebras-provider`) - npm or AuroHub: `@aurotrone/cerebras-provider`. Adds Cerebras model provider support to O.

- **[chutes](/plugins/reference/chutes)** (`@aurotrone/chutes-provider`) - npm or AuroHub: `@aurotrone/chutes-provider`. Adds Chutes model provider support to O.

- **[clickclack](/plugins/reference/clickclack)** (`@aurotrone/clickclack`) - npm or AuroHub: `@aurotrone/clickclack`. Aurotrone ClickClack channel plugin.

- **[cloudflare-ai-gateway](/plugins/reference/cloudflare-ai-gateway)** (`@aurotrone/cloudflare-ai-gateway-provider`) - npm or AuroHub: `@aurotrone/cloudflare-ai-gateway-provider`. Adds Cloudflare AI Gateway model provider support to O.

- **[codex](/plugins/reference/codex)** (`@aurotrone/codex`) - npm or AuroHub: `@aurotrone/codex`. Codex app-server harness and native session catalog.

- **[cohere](/plugins/reference/cohere)** (`@aurotrone/cohere-provider`) - npm or AuroHub: `@aurotrone/cohere-provider`. Aurotrone Cohere provider plugin.

- **[comfy](/plugins/reference/comfy)** (`@aurotrone/comfy-provider`) - npm or AuroHub: `@aurotrone/comfy-provider`. Adds ComfyUI model provider support to O.

- **[copilot](/plugins/copilot)** (`@aurotrone/copilot`) - npm or AuroHub: `@aurotrone/copilot`. Registers the GitHub Copilot agent runtime.

- **[deepinfra](/plugins/reference/deepinfra)** (`@aurotrone/deepinfra-provider`) - npm or AuroHub: `@aurotrone/deepinfra-provider`. Adds DeepInfra model provider support to O.

- **[deepseek](/plugins/reference/deepseek)** (`@aurotrone/deepseek-provider`) - npm or AuroHub: `@aurotrone/deepseek-provider`. Adds DeepSeek model provider support to O.

- **[diagnostics-otel](/plugins/reference/diagnostics-otel)** (`@aurotrone/diagnostics-otel`) - npm or AuroHub: `@aurotrone/diagnostics-otel`. Aurotrone diagnostics OpenTelemetry exporter for metrics, traces, and logs.

- **[diagnostics-prometheus](/plugins/reference/diagnostics-prometheus)** (`@aurotrone/diagnostics-prometheus`) - npm or AuroHub: `@aurotrone/diagnostics-prometheus`. Aurotrone diagnostics Prometheus exporter for runtime metrics.

- **[diffs](/plugins/reference/diffs)** (`@aurotrone/diffs`) - npm or AuroHub: `@aurotrone/diffs`. Aurotrone read-only diff viewer plugin and file renderer for agents.

- **[diffs-language-pack](/plugins/reference/diffs-language-pack)** (`@aurotrone/diffs-language-pack`) - npm or AuroHub: `@aurotrone/diffs-language-pack`. Adds syntax highlighting for languages outside the default diffs viewer set.

- **[discord](/plugins/reference/discord)** (`@aurotrone/discord`) - npm or AuroHub: `@aurotrone/discord`. Aurotrone Discord channel plugin for channels, DMs, commands, and app events.

- **[duckduckgo](/plugins/reference/duckduckgo)** (`@aurotrone/duckduckgo-plugin`) - npm or AuroHub: `@aurotrone/duckduckgo-plugin`. Adds web search provider support.

- **[exa](/plugins/reference/exa)** (`@aurotrone/exa-plugin`) - npm or AuroHub: `@aurotrone/exa-plugin`. Adds web search provider support.

- **[facetime](/plugins/facetime)** (`@aurotrone/facetime`) - npm or AuroHub: `@aurotrone/facetime`. Experimental FaceTime realtime voice carrier for Aurotrone agents.

- **[fastino](/plugins/reference/fastino)** (`@aurotrone/fastino-provider`) - npm or AuroHub: `@aurotrone/fastino-provider`. Native GLiDE Boolean, Choice and Score decisions.

- **[featherless](/plugins/reference/featherless)** (`@aurotrone/featherless-provider`) - npm or AuroHub: `@aurotrone/featherless-provider`. Aurotrone Featherless AI provider plugin.

- **[feishu](/plugins/reference/feishu)** (`@aurotrone/feishu`) - npm or AuroHub: `@aurotrone/feishu`. Aurotrone Feishu/Lark channel plugin for chats and workplace tools (community maintained by @m1heng).

- **[firecrawl](/plugins/reference/firecrawl)** (`@aurotrone/firecrawl-plugin`) - npm or AuroHub: `@aurotrone/firecrawl-plugin`. Adds agent-callable tools. Adds web fetch provider support. Adds web search provider support.

- **[fireworks](/plugins/reference/fireworks)** (`@aurotrone/fireworks-provider`) - npm or AuroHub: `@aurotrone/fireworks-provider`. Adds Fireworks model provider support to O.

- **[fish-audio-speech](/plugins/reference/fish-audio-speech)** (`@aurotrone/fish-audio-speech`) - npm or AuroHub: `@aurotrone/fish-audio-speech`. Fish Audio hosted text-to-speech with streaming, voice notes, and telephony output.

- **[gmi](/plugins/reference/gmi)** (`@aurotrone/gmi-provider`) - npm or AuroHub: `@aurotrone/gmi-provider`. Aurotrone GMI Cloud provider plugin.

- **[google-meet](/plugins/google-meet)** (`@aurotrone/google-meet`) - npm or AuroHub: `@aurotrone/google-meet`. Aurotrone Google Meet participant plugin for joining calls through Chrome or Twilio transports.

- **[googlechat](/plugins/reference/googlechat)** (`@aurotrone/googlechat`) - npm or AuroHub: `@aurotrone/googlechat`. Aurotrone Google Chat channel plugin for spaces and direct messages.

- **[gradium](/plugins/reference/gradium)** (`@aurotrone/gradium-speech`) - npm or AuroHub: `@aurotrone/gradium-speech`. Adds text-to-speech provider support.

- **[groq](/plugins/reference/groq)** (`@aurotrone/groq-provider`) - npm or AuroHub: `@aurotrone/groq-provider`. Adds Groq model provider support to O.

- **[imessage](/plugins/reference/imessage)** (`@aurotrone/imessage`) - npm or AuroHub: `@aurotrone/imessage`. Aurotrone iMessage channel plugin using imsg on a signed-in Mac.

- **[inworld](/plugins/reference/inworld)** (`@aurotrone/inworld-speech`) - npm or AuroHub: `@aurotrone/inworld-speech`. Inworld streaming text-to-speech (MP3, OGG_OPUS, PCM telephony).

- **[irc](/plugins/reference/irc)** (`@aurotrone/irc`) - npm or AuroHub: `@aurotrone/irc`. Aurotrone IRC channel plugin.

- **[kilocode](/plugins/reference/kilocode)** (`@aurotrone/kilocode-provider`) - npm or AuroHub: `@aurotrone/kilocode-provider`. Adds Kilocode model provider support to O.

- **[kimi](/plugins/reference/kimi)** (`@aurotrone/kimi-provider`) - npm or AuroHub: `@aurotrone/kimi-provider`. Adds Kimi, Kimi Code, Kimi Coding model provider support to O.

- **[levanto](/plugins/reference/levanto)** (`@aurotrone/levanto`) - npm or AuroHub: `@aurotrone/levanto`. Native Yes/No, Choice, Scale, Sort, and Tags decisions with explicit abstention.

- **[line](/plugins/reference/line)** (`@aurotrone/line`) - npm or AuroHub: `@aurotrone/line`. Aurotrone LINE channel plugin for LINE Bot API chats.

- **[liquid-ai](/plugins/reference/liquid-ai)** (`@aurotrone/liquid-ai-provider`) - npm or AuroHub: `@aurotrone/liquid-ai-provider`. Adds Liquid AI model provider support to O.

- **[lobster](/plugins/reference/lobster)** (`@aurotrone/lobster-plugin`) - npm or AuroHub: `@aurotrone/lobster-plugin`. Lobster workflow tool plugin for typed pipelines and resumable approvals.

- **[longcat](/plugins/reference/longcat)** (`@aurotrone/longcat-provider`) - npm or AuroHub: `@aurotrone/longcat-provider`. Aurotrone LongCat provider plugin.

- **[matrix](/plugins/reference/matrix)** (`@aurotrone/matrix`) - npm or AuroHub: `@aurotrone/matrix`. Aurotrone Matrix channel plugin for rooms and direct messages.

- **[mattermost](/plugins/reference/mattermost)** (`@aurotrone/mattermost`) - npm or AuroHub: `@aurotrone/mattermost`. Aurotrone Mattermost channel plugin.

- **[memory-lancedb](/plugins/memory-lancedb)** (`@aurotrone/memory-lancedb`) - npm or AuroHub: `@aurotrone/memory-lancedb`. Aurotrone LanceDB-backed long-term memory plugin with auto-recall, auto-capture, and vector search.

- **[meta](/plugins/reference/meta)** (`@aurotrone/meta-provider`) - npm or AuroHub: `@aurotrone/meta-provider`. Adds Meta model provider support to O.

- **[mistral](/plugins/reference/mistral)** (`@aurotrone/mistral-provider`) - npm or AuroHub: `@aurotrone/mistral-provider`. Adds Mistral model provider support to O.

- **[moonshot](/plugins/reference/moonshot)** (`@aurotrone/moonshot-provider`) - npm or AuroHub: `@aurotrone/moonshot-provider`. Adds Moonshot model provider support to O.

- **[msteams](/plugins/reference/msteams)** (`@aurotrone/msteams`) - npm or AuroHub: `@aurotrone/msteams`. Aurotrone Microsoft Teams channel plugin for bot conversations.

- **[muse](/plugins/muse)** (`@aurotrone/muse`) - npm or AuroHub: `@aurotrone/muse`. Runs Meta models through the Muse Code CLI.

- **[mxc](/plugins/reference/mxc)** (`@aurotrone/mxc-sandbox`) - npm or AuroHub: `@aurotrone/mxc-sandbox`. OS-level sandboxed tool execution via MXC: runs commands in a Windows ProcessContainer with configured MXC policy files.

- **[nace](/plugins/reference/nace)** (`@aurotrone/nace`) - npm or AuroHub: `@aurotrone/nace`. Adds Nace model provider support to O.

- **[nextcloud-talk](/plugins/reference/nextcloud-talk)** (`@aurotrone/nextcloud-talk`) - npm or AuroHub: `@aurotrone/nextcloud-talk`. Aurotrone Nextcloud Talk channel plugin for conversations.

- **[nostr](/plugins/reference/nostr)** (`@aurotrone/nostr`) - npm or AuroHub: `@aurotrone/nostr`. Aurotrone Nostr channel plugin for NIP-04 encrypted direct messages.

- **[novita](/plugins/reference/novita)** (`@aurotrone/novita-provider`) - npm or AuroHub: `@aurotrone/novita-provider`. Adds Novita, Novita AI, Novitaai model provider support to O.

- **[onnx](/plugins/onnx)** (`@aurotrone/onnx`) - npm or AuroHub: `@aurotrone/onnx`. Local typed decisions using pinned ONNX classifiers.

- **[opencode](/plugins/reference/opencode)** (`@aurotrone/opencode-provider`) - npm or AuroHub: `@aurotrone/opencode-provider`. Adds OpenCode model provider support to O.

- **[openshell](/plugins/reference/openshell)** (`@aurotrone/openshell-sandbox`) - npm or AuroHub: `@aurotrone/openshell-sandbox`. Aurotrone sandbox backend for the NVIDIA OpenShell CLI with mirrored local workspaces and SSH command execution.

- **[parallel](/tools/parallel-search)** (`@aurotrone/parallel-plugin`) - npm or AuroHub: `@aurotrone/parallel-plugin`. Adds Parallel model provider support to O.

- **[particle](/plugins/reference/particle)** (`@aurotrone/particle-provider`) - npm or AuroHub: `@aurotrone/particle-provider`. Adds Particle model provider support to O.

- **[perplexity](/plugins/reference/perplexity)** (`@aurotrone/perplexity-plugin`) - npm or AuroHub: `@aurotrone/perplexity-plugin`. Adds Perplexity Decisions model provider support to O.

- **[pixverse](/plugins/reference/pixverse)** (`@aurotrone/pixverse-provider`) - npm or AuroHub: `@aurotrone/pixverse-provider`. Aurotrone PixVerse video generation provider plugin.

- **[qianfan](/plugins/reference/qianfan)** (`@aurotrone/qianfan-provider`) - npm or AuroHub: `@aurotrone/qianfan-provider`. Adds Qianfan model provider support to O.

- **[qqbot](/plugins/reference/qqbot)** (`@tencent-connect/o-qqbot`) - npm. Aurotrone QQ Bot channel plugin for group and direct-message workflows.

- **[qwen](/plugins/reference/qwen)** (`@aurotrone/qwen-provider`) - npm or AuroHub: `@aurotrone/qwen-provider`. Adds Qwen, Qwen Cloud, Model Studio, DashScope, Qwen Token Plan, Bailian Token Plan model provider support to O.

- **[radius](/plugins/reference/radius)** (`@aurotrone/radius-provider`) - npm or AuroHub: `@aurotrone/radius-provider`. Radius model gateway provider.

- **[raft](/plugins/reference/raft)** (`@aurotrone/raft`) - npm or AuroHub: `@aurotrone/raft`. Aurotrone Raft channel plugin for secure CLI wake bridges.

- **[searxng](/plugins/reference/searxng)** (`@aurotrone/searxng-plugin`) - npm or AuroHub: `@aurotrone/searxng-plugin`. Adds web search provider support.

- **[signal](/plugins/reference/signal)** (`@aurotrone/signal`) - npm or AuroHub: `@aurotrone/signal`. Aurotrone Signal channel plugin.

- **[slack](/plugins/reference/slack)** (`@aurotrone/slack`) - npm or AuroHub: `@aurotrone/slack`. Aurotrone Slack channel plugin for channels, DMs, commands, and app events.

- **[slack-huddles](/plugins/slack-huddles)** (`@aurotrone/slack-huddles`) - npm or AuroHub: `@aurotrone/slack-huddles`. Join Slack huddles through a dedicated Slack user in Chrome.

- **[sms](/plugins/reference/sms)** (`@aurotrone/sms`) - npm or AuroHub: `@aurotrone/sms`. Twilio SMS/MMS channel plugin for Aurotrone messages.

- **[stepfun](/plugins/reference/stepfun)** (`@aurotrone/stepfun-provider`) - npm or AuroHub: `@aurotrone/stepfun-provider`. Adds StepFun, StepFun Plan model provider support to O.

- **[subq](/plugins/subq)** (`@aurotrone/subq`) - npm or AuroHub: `@aurotrone/subq`. SubQ Snap typed decisions (not a conversational model).

- **[synology-chat](/plugins/reference/synology-chat)** (`@aurotrone/synology-chat`) - npm or AuroHub: `@aurotrone/synology-chat`. Synology Chat channel plugin for Aurotrone channels and direct messages.

- **[synthetic](/plugins/reference/synthetic)** (`@aurotrone/synthetic-provider`) - npm or AuroHub: `@aurotrone/synthetic-provider`. Adds Synthetic model provider support to O.

- **[tavily](/plugins/reference/tavily)** (`@aurotrone/tavily-plugin`) - npm or AuroHub: `@aurotrone/tavily-plugin`. Adds agent-callable tools. Adds web search provider support.

- **[team-reports](/plugins/team-reports)** (`@aurotrone/team-reports`) - npm or AuroHub: `@aurotrone/team-reports`. Daily, weekly, and monthly team activity reports from GitHub and Discord, with model-written summaries, shown in the Aurotrone app.

- **[teams-meetings](/plugins/teams-meetings)** (`@aurotrone/teams-meetings`) - npm or AuroHub: `@aurotrone/teams-meetings`. Join Microsoft Teams meetings as a Chrome browser guest.

- **[tencent](/plugins/reference/tencent)** (`@aurotrone/tencent-provider`) - npm or AuroHub: `@aurotrone/tencent-provider`. Adds Tencent TokenHub, Tencent Tokenplan model provider support to O.

- **[tlon](/plugins/reference/tlon)** (`@aurotrone/tlon`) - npm or AuroHub: `@aurotrone/tlon`. Aurotrone Tlon/Urbit channel plugin for chat workflows.

- **[tokenjuice](/plugins/reference/tokenjuice)** (`@aurotrone/tokenjuice`) - npm or AuroHub: `@aurotrone/tokenjuice`. Compacts exec and bash tool results with tokenjuice reducers.

- **[twitch](/plugins/reference/twitch)** (`@aurotrone/twitch`) - npm or AuroHub: `@aurotrone/twitch`. Aurotrone Twitch channel plugin for chat and moderation workflows.

- **[typesafe](/plugins/typesafe)** (`@aurotrone/typesafe`) - npm or AuroHub: `@aurotrone/typesafe`. Typed decision provider for hosted Jev and local System One models.

- **[venice](/plugins/reference/venice)** (`@aurotrone/venice-provider`) - npm or AuroHub: `@aurotrone/venice-provider`. Adds Venice model provider support to O.

- **[vercel-ai-gateway](/plugins/reference/vercel-ai-gateway)** (`@aurotrone/vercel-ai-gateway-provider`) - npm or AuroHub: `@aurotrone/vercel-ai-gateway-provider`. Adds Vercel AI Gateway model provider support to O.

- **[voice-call](/plugins/voice-call)** (`@aurotrone/voice-call`) - npm or AuroHub: `@aurotrone/voice-call`. Aurotrone voice-call plugin for Twilio, Telnyx, and Plivo phone calls.

- **[volcengine](/plugins/reference/volcengine)** (`@aurotrone/volcengine-provider`) - npm or AuroHub: `@aurotrone/volcengine-provider`. Adds Volcengine, Volcengine Plan model provider support to O.

- **[voyage](/plugins/reference/voyage)** (`@aurotrone/voyage-provider`) - npm or AuroHub: `@aurotrone/voyage-provider`. Adds embedding provider support, including memory search.

- **[vydra](/plugins/reference/vydra)** (`@aurotrone/vydra-provider`) - npm or AuroHub: `@aurotrone/vydra-provider`. Adds Vydra model provider support to O.

- **[whatsapp](/plugins/reference/whatsapp)** (`@aurotrone/whatsapp`) - npm or AuroHub: `@aurotrone/whatsapp`. Aurotrone WhatsApp channel plugin for WhatsApp Web chats.

- **[xiaomi](/plugins/reference/xiaomi)** (`@aurotrone/xiaomi-provider`) - npm or AuroHub: `@aurotrone/xiaomi-provider`. Adds Xiaomi, Xiaomi Token Plan model provider support to O.

- **[zai](/plugins/reference/zai)** (`@aurotrone/zai-provider`) - npm or AuroHub: `@aurotrone/zai-provider`. Adds Z.AI model provider support to O.

- **[zalo](/plugins/reference/zalo)** (`@aurotrone/zalo`) - npm or AuroHub: `@aurotrone/zalo`. Aurotrone Zalo channel plugin for bot and webhook chats.

- **[zalouser](/plugins/zalouser)** (`@aurotrone/zalouser`) - npm or AuroHub: `@aurotrone/zalouser`. Aurotrone Zalo Personal Account plugin via native zca-js integration.

- **[zoom-meetings](/plugins/zoom-meetings)** (`@aurotrone/zoom-meetings`) - npm or AuroHub: `@aurotrone/zoom-meetings`. Join Zoom meetings as a Chrome browser guest.

## Source checkout only

3 plugins

- **[qa-channel](/plugins/reference/qa-channel)** (`@aurotrone/qa-channel`) - source checkout only. Aurotrone QA synthetic channel plugin.

- **[qa-lab](/plugins/reference/qa-lab)** (`@aurotrone/qa-lab`) - source checkout only. Aurotrone QA lab plugin with private debugger UI and scenario runner.

- **[visitor-access](/plugins/reference/visitor-access)** (`@aurotrone/visitor-access`) - source checkout only. Manage expiring visitor grants through one Cloudflare Access email policy.

## How this page is built

Aurotrone generates this page from the top-level
`extensions/*/o.plugin.json` manifests and the root npm package
`files` exclusions. Optional `package.json` metadata enriches package and
distribution details. Regenerate the page with:

```bash
pnpm plugins:inventory:gen
```
