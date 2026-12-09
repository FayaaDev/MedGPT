# MedGPT

## Run the actual app

- Use the **root** `compose.yaml` and [README.md](README.md). `open-webui/docker-compose.yaml` and its Makefile launch the upstream Ollama stack, a different app configuration.
- `sh tools/model/serve-chat.sh` runs a warm, native llama.cpp server for Apple Silicon Metal. It needs both pinned GGUF files from the README. Docker Desktop reaches it at `host.docker.internal:11435`; llama.cpp itself binds to `127.0.0.1:11435`.
- WebUI is available directly at `http://127.0.0.1:3087` by default. Optional Portless maps `http://medgpt.localhost:1355` to that port. A Portless 502 can mean the container is stopped: check `docker compose ps`, `http://127.0.0.1:3087/health`, and `http://127.0.0.1:11435/health` before changing the proxy. The `medgpt_webui-data` volume holds uploads, accounts, and history.
- `.opencode/plugins/howtorun/tui.ts` reads the first `sh` block from the root README. Keep that structure or update the reader when changing run instructions.

## Change and verify

- `tools/model/Dockerfile.webui` builds the bundled frontend with Bun-installed dependencies, adds `pypdf` to the upstream slim image, and copies the local backend overrides listed in the Dockerfile. `docker compose up -d --build --wait` checks WebUI and the local llama.cpp server. For checkout frontend checks, work in `open-webui/` and use `bun run check` or `bunx vitest run <test-path>`.
- `compose.yaml` sets the model prompt and capabilities. Keep `file_context: true` with `builtin_tools: false` for direct report text: browser chats have session IDs and take a different path than bare `/api/chat/completions` calls. When changing attachments, verify a synthetic PDF and image together in the browser, then ask a follow-up without reattaching.
- `docker compose config --quiet` validates root config; `sh -n tools/model/serve-chat.sh` checks launcher syntax. The README lists checks for PDF extraction, upload limits, and PDF-plus-image chat in disposable containers with external networking disabled.
- `example/` is reference material. The Bun extractor under `tools/model/medgemma-2/` is a separate text-only experiment. See `tools/model/README.md` for the standalone samples and the historical MedJ fixture results.
