# Open WebUI typecheck

As of December 8, 2026, the bundled Open WebUI passes `bun run check` with **0 errors and 163 warnings**.

## Baseline and progress

All runs used the same locked dependencies in Docker with Node 22.23.5 and Bun 1.4.0.

| Checkout | Errors | Warnings | Files with diagnostics |
| --- | ---: | ---: | ---: |
| Clean Open WebUI v0.13.5 (`926f826eaef6179c092a936eede6c7363e425975`) | 5,365 | 193 | 328 |
| MedGPT before the first cleanup | 5,349 | 193 | 327 |
| MedGPT after the first cleanup | 3,410 | 193 | 277 |
| MedGPT after the second cleanup | 2,760 | 186 | 264 |
| MedGPT after the full cleanup | 0 | 163 | 82 |

The pre-cleanup MedGPT diagnostics were all present upstream. Comparing diagnostics by file, severity, and message showed 1,939 errors removed in the first cleanup and another **650 errors and 7 warnings removed** in the second. Neither pass added diagnostics or changed compiler settings.

- All 1,258 translation-store diagnostics were eliminated by typing the context registered by the root layout.
- [`MessageInput.svelte`](open-webui/src/lib/components/chat/MessageInput.svelte) went from 106 errors to zero. [`NoteEditor.svelte`](open-webui/src/lib/components/notes/NoteEditor.svelte) went from 187 to zero. [`Chat.svelte`](open-webui/src/lib/components/chat/Chat.svelte) went from 179 to 56.
- Shared API, store, and component types were aligned with the values they receive. The cleanup also fixed upload-result handling and the Google Drive upload's reference to an undefined token.
- The second cleanup cleared [`utils/index.ts`](open-webui/src/lib/utils/index.ts) (137 errors), [`ModelEditor.svelte`](open-webui/src/lib/components/workspace/Models/ModelEditor.svelte) (98), [`Messages.svelte`](open-webui/src/lib/components/chat/Messages.svelte) (97), [`RichTextInput.svelte`](open-webui/src/lib/components/common/RichTextInput.svelte) (90), and [`InputVariablesModal.svelte`](open-webui/src/lib/components/chat/MessageInput/InputVariablesModal.svelte) (84). It also cleared 100 errors in the rich-text extensions.
- The full cleanup typed the remaining API responses, shared stores, socket and DOM events, and component props. It also fixed stale props and missing runtime references. Strict checking and JavaScript checking are still enabled.

## Remaining warnings

The remaining warnings include ambiguous self-closing HTML elements, unused CSS and props, reactive declarations, and accessibility issues. They do not make the typecheck fail.

With frontend dependencies installed, run `bun run check --output machine` from `open-webui/` to get the current diagnostics. The command runs `svelte-kit sync` before `svelte-check`. Upstream's [typecheck workflow is disabled](open-webui/.github/workflows/lint-frontend.disabled), and [MedGPT's Dockerfile](tools/model/Dockerfile.webui) builds the frontend with Vite separately.

## Why the production build could pass with errors

Vite transpiles the Svelte and TypeScript source into JavaScript. The separate `svelte-check` command also checks JavaScript and validates component props, nullability, and types under TypeScript's strict settings. In the 2,760-error baseline, 1,970 diagnostics mentioned implicit `any`, most often in parameters, state, or property access. Other causes included values inferred as `{}` or `never`, possibly absent DOM and API values, stale component props, and missing declarations for JavaScript dependencies.

## First cleanup verification

- The root Docker build, Compose configuration check, and model launcher syntax check passed.
- All four frontend tests passed. Inline and block math tokenization matched upstream on a synthetic sample.
- Disposable regression checks passed for PDF extraction, upload limits, and PDF-plus-PNG delivery to the model on two chat turns.
- In the final Docker image, a synthetic note persisted after reload. MedGPT read a synthetic PDF and PNG on the first chat turn and answered a follow-up without new attachments.

## Second cleanup verification

- The full Docker typecheck reproduced the baseline before changes. After the cleanup, every remaining diagnostic matched the baseline.
- All four existing frontend tests and five disposable utility tests passed. ProseMirror checks covered block moves, completion acceptance, IME handling, and multiline replacement.
- Disposable checks passed for PDF extraction, upload limits, and two chat turns with a synthetic PDF and PNG.
- `docker compose build webui`, `docker compose config --quiet`, and `sh -n tools/model/serve-chat.sh` passed. Browser interactions were not retested.

## Full cleanup verification

- The pinned Docker typecheck exited 0 after checking 3,820 files. All four frontend tests passed.
- `docker compose build webui`, `docker compose config --quiet`, and `sh -n tools/model/serve-chat.sh` passed.
- Disposable checks passed for PDF extraction, upload limits, and delivery of PDF text and PNG bytes to a fake provider on two chat turns. A browser smoke test confirmed sign-in, both uploads, a follow-up without new attachments, and chat history after reload.

The changes were verified locally and were not deployed.
