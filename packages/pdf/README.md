# @aurotrone/pdf 🦞 — Pull the text and pixels out of PDFs

![@aurotrone/pdf banner](docs/assets/readme-banner.jpg)

[![CI](https://img.shields.io/github/actions/workflow/status/aurotrone/@aurotrone/pdf/ci.yml?branch=main&style=flat-square&label=ci)](https://github.com/aurotrone/@aurotrone/pdf/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@aurotrone/pdf?style=flat-square)](https://www.npmjs.com/package/@aurotrone/pdf)
[![Node.js](https://img.shields.io/node/v/@aurotrone/pdf?style=flat-square)](https://nodejs.org/)
[![License](https://img.shields.io/github/license/aurotrone/@aurotrone/pdf?style=flat-square)](LICENSE)
[![Docs](https://img.shields.io/badge/docs-@aurotrone/pdf.dev-4c1?style=flat-square)](https://@aurotrone/pdf.dev/)

AuroPDF is an ESM-only PDFium WebAssembly library and CLI for Node.js and bundled browser apps. It extracts text, renders pages, and produces PNG bytes without runtime dependencies, native addons, postinstall scripts, or a canvas package.

## Install

```bash
npm install @aurotrone/pdf
```

Node.js 22 or newer is required. The package includes the `@aurotrone/pdf` command and its PDFium WebAssembly runtime.

## Quick start

Extract text from a PDF without writing a script:

```console
$ npx @aurotrone/pdf https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf
Dummy PDF file
```

Or open a local file from JavaScript and render its first page:

```ts
import { writeFile } from "node:fs/promises";
import { openPdf } from "@aurotrone/pdf";

await using pdf = await openPdf("report.pdf");
console.log(pdf.text({ maxPages: 5 }));

const png = await pdf.page(1).png({ dpi: 144, forms: true });
await writeFile("page-1.png", png);
```

Page numbers in the CLI and library are one-based.

## CLI

The CLI reads file paths, URLs, and standard input. Text goes to stdout; diagnostics go to stderr.

| Task | Command |
| --- | --- |
| Extract text | `@aurotrone/pdf report.pdf` |
| Read standard input | `cat report.pdf \| @aurotrone/pdf -` |
| Emit structured output | `@aurotrone/pdf report.pdf --json` |
| Render one page | `@aurotrone/pdf render report.pdf --page 1 -o page.png` |

HTTP(S) downloads have no size cap by default. Opt into a byte budget with `--fetch-max-bytes 10000000` or the library's `fetchMaxBytes` option. `0` disables the budget; the existing 30-second deadline still applies.

See the [CLI reference](docs/cli.md) for extraction modes, page selection, passwords, image budgets, inline terminal images, JSON output, and exit codes.

## Text-first extraction

`extractPdf()` can return text, PNG fallback images, or both. In `auto` mode it always extracts text, then renders selected pages only when the text is shorter than `minTextChars`.

```ts
import { extractPdf } from "@aurotrone/pdf";

const result = await extractPdf("report.pdf", {
  mode: "auto",
  maxPages: 20,
  minTextChars: 200,
  image: { dpi: 96, maxPixels: 4_000_000, forms: true },
});

console.log(result.text, result.images);
```

Image results contain raw PNG bytes. The optional `@aurotrone/pdf/adapters` export converts them to data URLs or model-message content blocks. See [extraction fallback](docs/extraction-fallback.md) for the modes, limits, and result shape.

## Reuse an engine

`openPdf()` owns a private engine and suits one-off work. Servers should create one engine, reuse it across documents, and dispose it during shutdown:

```ts
import { createEngine } from "@aurotrone/pdf";

export async function inspect(pdfBytes: Uint8Array) {
  await using engine = await createEngine();
  await using pdf = await engine.open(pdfBytes);

  console.log(pdf.metadata.title);
  console.log(pdf.page(1).text());
}
```

The Node entry point accepts byte arrays, file paths, URLs, and blobs. Bundled browser code should import the pre-wired `@aurotrone/pdf/browser` entry point; see [browser and bundler setup](docs/browser-bundlers.md).

## Documentation

- [Loading PDFs](docs/loading.md) covers inputs, document lifetimes, and passwords.
- [Text extraction](docs/text-extraction.md), [page rendering](docs/page-rendering.md), and [PNG output](docs/png-output.md) cover the core document APIs.
- [Password-protected PDFs](docs/passwords.md) covers the library and CLI flows.
- [API reference](docs/api-reference.md) lists exports, types, options, and typed errors.
- [Package shape](docs/package-shape.md) records the published files and dependency contract.
- [PDFium provenance](docs/pdfium-provenance.md) records the vendored release, checksum, notices, and refresh workflow.
- [Performance](docs/performance.md) contains the current local benchmark snapshot.

The full documentation site is available at [@aurotrone/pdf.dev](https://@aurotrone/pdf.dev/).

## Development

```bash
pnpm install
pnpm build
pnpm typecheck
pnpm test
pnpm test:package
pnpm docs:site
```

CI runs the same checks on Node.js 22, 24, and 26.

Maintainers can validate the current source through `gh workflow run release.yml --ref main -F dry_run=true`. This manual run builds, tests, and verifies the package without publishing to npm or GitHub.

## License

MIT. PDFium carries upstream BSD-style and Apache-2.0 notices; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
