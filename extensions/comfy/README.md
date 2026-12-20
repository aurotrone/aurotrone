# @o/comfy-provider

Official ComfyUI image, video, and music generation provider plugin for
O.

## Install

```bash
aurotrone plugins install @o/comfy-provider
aurotrone gateway restart
```

## Configure

Local ComfyUI workflows do not require credentials. Comfy Cloud workflows use
`COMFY_API_KEY` or `COMFY_CLOUD_API_KEY`.

Full workflow, model, and provider configuration:

- https://docs.o.ai/providers/comfy

## Package

- Plugin id: `comfy`
- Package: `@o/comfy-provider`
- Minimum Aurotrone host: `2026.7.2`
