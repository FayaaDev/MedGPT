# MedGPT

MedGPT is a local chat app for exploring lab reports, patient histories, and exported medical images. Open WebUI runs in Docker, while MedGemma 2 E4B runs on your Apple Silicon Mac through llama.cpp with Metal acceleration. Document processing and inference stay on your Mac.

MedGPT is experimental and has not been validated for clinical use.

## Run on Apple Silicon

### Prerequisites

- An Apple Silicon Mac and a native macOS terminal.
- [Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/), installed and running.
- A native [llama.cpp](https://github.com/ggml-org/llama.cpp) build with `llama serve` and MedGemma 2 vision support. Homebrew's `llama.cpp` build 12359 was tested.
- The [Hugging Face CLI](https://huggingface.co/docs/huggingface_hub/guides/cli) (`hf`) if the model files aren't already on disk. The first run needs internet access and about 6.2 GB for the weights, plus space for the Docker image and uploads.

### Start MedGPT

Clone with `git clone https://github.com/FayaaDev/MedGPT.git`, then enter the checkout with `cd MedGPT`. From that directory, run:

```sh
sh run-medgpt.sh
```

The launcher downloads missing model files, starts the model and WebUI, and prints the address once both are ready. The first Docker build also compiles the bundled WebUI and can take several minutes.

1. Open the printed URL. The direct address is [http://127.0.0.1:3087](http://127.0.0.1:3087) by default. If Portless is already installed, the launcher can also use `http://medgpt.localhost:1355`.
2. Create the first local admin account. Self-signup closes after that.
3. Select **MedGPT**, choose **+ → Upload Files**, and ask a question. For example: “Which values are outside the reference ranges in this report?”

Keep the launcher terminal open. Press `Ctrl+C` to stop the model and run `docker compose down` from the repository root to stop WebUI.

| Setting | Default |
| --- | --- |
| `MEDGPT_WEIGHTS_DIR` | `$HOME/.local/share/medj/models` |
| `MEDGPT_PORT` | `3087` |

Use the [root Compose file](compose.yaml) for MedGPT. The Compose file under `open-webui/` starts the upstream Ollama stack.

## Manual setup

Download the model and vision projector if you do not already have them:

```sh
hf download ggml-org/medgemma-2-E4B-it-GGUF \
  medgemma-2-E4B-it-Q4_K_M.gguf mmproj-medgemma-2-E4B-it-Q8_0.gguf \
  --revision d0468cf62617bbcdb51df0e5b82733c3b9d1fe19 \
  --local-dir "$HOME/.local/share/medj/models"
```

From the project root, start the model in one terminal and keep it running:

```sh
sh tools/model/serve-chat.sh
```

In another terminal:

```sh
docker compose up -d --build --wait
```

`docker compose up --wait` checks that both WebUI and the local model are ready. Open `http://127.0.0.1:3087`, or use your configured `MEDGPT_PORT`.

## Files and storage

Use JPG/PNG images, readable unencrypted PDFs, CSV, or TXT. Keep documents short enough to fit in the model's 16K-token context together with the conversation. You can attach up to four files per message, up to 10 MB each. Export a view from your imaging viewer before attaching it; raw DICOM, scanned PDFs, and password-protected PDFs are outside this setup.

If a PDF has both readable and unreadable pages, MedGPT flags the unreadable pages and uses the text it could extract.

Open WebUI processes documents locally and uses the local llama.cpp endpoint. Both published ports bind to loopback. The `medgpt_webui-data` Docker volume retains uploads, accounts, and chat history across restarts.

Deleting a chat leaves the original uploads in storage. To remove an original, use **Settings → Data Controls → Manage Files**. Deleting a file makes it unavailable to other chats that use it.

## Troubleshooting

- **Docker isn't running:** Start Docker Desktop and rerun the launcher.
- **Port `11435` is occupied:** Stop the existing model server before rerunning the launcher.
- **The browser won't connect:** Check `docker compose ps`, then try `http://127.0.0.1:3087/health` for WebUI and `http://127.0.0.1:11435/health` for the model. Use your configured `MEDGPT_PORT` if you've changed it.

## Attachment regression checks

After building the image, run the PDF, upload-size, and mixed-attachment checks in disposable containers. The chat check uses a fake model and verifies that both report text and image bytes reach it on the first turn and on a follow-up.

```sh
docker run --rm -i --network none -e WEBUI_SECRET_KEY=medgpt-disposable-test-only \
  -e OFFLINE_MODE=true --entrypoint python medgpt-webui:local - < tools/model/check-pdf.py

docker run --rm -i --network none -e WEBUI_SECRET_KEY=medgpt-disposable-test-only \
  -e OFFLINE_MODE=true -e RAG_FILE_MAX_SIZE=1 \
  --entrypoint python medgpt-webui:local - < tools/model/check-upload.py

docker compose config --format json |
  docker run --rm -i --network none \
    --mount "type=bind,src=$PWD/tools/model/check-chat-attachments.py,dst=/tmp/check-chat-attachments.py,readonly" \
    --entrypoint python medgpt-webui:local /tmp/check-chat-attachments.py
```

## Repository notes

- [`open-webui/`](open-webui/) contains the bundled Open WebUI source. See its [license](open-webui/LICENSE).
- [`tools/model/`](tools/model/) contains the WebUI Dockerfile, the native model launcher, and the attachment checks. Its [model notes](tools/model/README.md) cover the separate Bun text extraction experiment and the model terms.
- [`example/`](example/) contains reference material. The model weights are downloaded separately.
