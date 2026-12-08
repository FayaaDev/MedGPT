# Standalone MedGemma 2 for Bun

Copy this directory into your project. It has no npm dependencies. The runner uses Bun 1.4, `llama serve` from llama.cpp build **12359** (`b1b770d90`), and a local MedGemma 2 E4B GGUF. It was verified on Apple Silicon with Metal.

Reuse an existing `medgemma-2-E4B-it-Q4_K_M.gguf`, or download the pinned conversion once:

```sh
weights="$HOME/.local/share/medgemma-2"
file=medgemma-2-E4B-it-Q4_K_M.gguf
hf download ggml-org/medgemma-2-E4B-it-GGUF "$file" \
  --revision d0468cf62617bbcdb51df0e5b82733c3b9d1fe19 \
  --local-dir "$weights"
printf '%s  %s\n' 05504e11c3876b474142ef414604e72b179eb4e826f68887b9be90b7265c470d "$weights/$file" \
  | shasum -a 256 -c -
export MEDGEMMA_MODEL="$weights/$file"
```

The weights are subject to the [HAI-DEF Terms of Use](https://developers.google.com/health-ai-developer-foundations/terms).

## Run your own prompt

```ts
import { complete } from "./medgemma-2/inference";

const modelPath = process.env.MEDGEMMA_MODEL!;
const reply = await complete(modelPath, {
  messages: [{ role: "user", content: "Define spirometry in one sentence." }],
  max_tokens: 128,
});
```

`complete` accepts an absolute model path and a text chat request, optionally with a JSON schema. Each call starts llama.cpp offline on a private Unix socket and stops it afterward. The context is 8,192 tokens. Timing goes to stderr.

## Extract source-backed clinical events

```ts
import { extractClinicalEvents } from "./medgemma-2/extract";
import { validateEvents } from "./medgemma-2/events";

const segments = [
  { id: "s1", text: "Test date: 2026-01-10" },
  { id: "s2", text: "Hemoglobin: 11.2 g/dL" },
];
const proposals = await extractClinicalEvents(segments, process.env.MEDGEMMA_MODEL!);
const { events, rejected } = validateEvents(proposals, { segments });
```

Pass one document's text segments per call, with unique IDs. `extractClinicalEvents` proposes events and resolves citations against those segments. `validateEvents` checks citations, wording, dates, and measurements against the source. Both keep a lab's value and unit only when the event's quote supports the pair. Pass the same segments to both functions. OCR, document storage, timeline grouping, and MedJ's page-based enrichment are outside this module.

The CLI writes raw proposals as one `{"events":[...]}` object to stdout; validate them before using them. CLI errors go to stderr and exit nonzero.

```sh
bun medgemma-2/extract.ts <<'JSON'
{"segments":[{"id":"s1","text":"Test date: 2026-01-10"},{"id":"s2","text":"Hemoglobin: 11.2 g/dL"}]}
JSON
```
