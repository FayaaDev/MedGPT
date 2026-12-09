# MedGPT

## Run and build

- Run `sh run-medgpt.sh` or follow the manual setup in the [root README](README.md). Always use root `compose.yaml`; `open-webui/docker-compose.yaml` and its Makefile start upstream Ollama.
- WebUI runs in Docker; `tools/model/serve-chat.sh` runs llama.cpp natively for Metal. It binds at `127.0.0.1:11435`, and Docker reaches it at `host.docker.internal:11435`. Keep the README's manual model download in sync with the two pinned GGUF files in the launcher.
- If optional Portless returns 502, check `docker compose ps` and `/health` on `127.0.0.1:3087` (default WebUI) and `127.0.0.1:11435` (model) before changing the proxy. Keep `medgpt_webui-data` when restarting; it holds accounts, uploads, and chat history.
- [`tools/model/Dockerfile.webui`](tools/model/Dockerfile.webui) builds the bundled frontend with Bun and Node 22, then adds it to the pinned Open WebUI slim image. **Local backend edits reach the image only for files listed in its `COPY` instructions.** The build reuses Pyodide assets from the base image.
- `/howtorun` reads the first `sh` block in the root README via `.opencode/plugins/howtorun/tui.ts`. Keep that block runnable from the checkout.

## Verify changes

- From the root, `docker compose config --quiet` and `sh -n run-medgpt.sh && sh -n tools/model/serve-chat.sh` check config and launcher syntax. `docker compose build webui` needs no running model; `docker compose up -d --build --wait` requires the native model because the health check probes both services.
- From `open-webui/`, install with `ONNXRUNTIME_NODE_INSTALL_CUDA=skip bun install --frozen-lockfile` (uses `package-lock.json`), then run `bun run check` or `bunx vitest run <test-path>`. The Docker build does not typecheck. The `lint:frontend` and `format` scripts rewrite files.
- Preserve the configured prompt in `compose.yaml` unless asked to change it. Keep `file_context: true` with `builtin_tools: false`: browser chats have session IDs, so a bare `/api/chat/completions` request can miss file-context regressions.
- For attachment changes, run the [disposable-container checks](README.md#attachment-regression-checks) after building the image. They use synthetic files and a fake provider, so no running model is needed. Also try a synthetic PDF and image together in the browser, then ask a follow-up without reattaching.
- `example/` is reference material; `tools/model/medgemma-2/` is a separate text-only Bun experiment. Its focused tests run from the root with `bun test tools/model/medgemma-2/extract.test.ts`.
