# MedGPT

Use Open WebUI to ask about lab reports and exported medical images. MedGemma 2 runs on your Mac and diagnoses images, patient histories, and lab reports.

## One-time setup

On Apple Silicon, install Docker Desktop, Portless, Hugging Face CLI, and a llama.cpp build with `llama serve` and MedGemma 2 vision (tested build 12359). Download the model and vision projector, if not already present, and register the Portless alias once:

```sh
hf download ggml-org/medgemma-2-E4B-it-GGUF \
  medgemma-2-E4B-it-Q4_K_M.gguf mmproj-medgemma-2-E4B-it-Q8_0.gguf \
  --revision d0468cf62617bbcdb51df0e5b82733c3b9d1fe19 \
  --local-dir "$HOME/.local/share/medj/models"

portless alias medgpt 3087
```

## Run

From the project root, start the model in one terminal and keep it running:

```sh
sh tools/model/serve-chat.sh
```

In another terminal:

```sh
docker compose up -d --build --wait
portless proxy start --unprivileged --no-tls -p 1355
```

Open [MedGPT](http://medgpt.localhost:1355) and create the first local admin account. Self-signup is closed after that. Select **MedGPT**, attach files using **+ → Upload Files**, and ask a question. `MEDGPT_WEIGHTS_DIR` overrides the model directory. If you override the Docker port with `MEDGPT_PORT`, update the Portless alias to match.

The first image build also compiles the bundled WebUI. `docker compose up --wait` checks that both WebUI and the local model are ready.

## Files and storage

Use JPG/PNG images, readable unencrypted PDFs, CSV, or TXT. Keep documents short enough to fit in the model's 16K-token context together with the conversation. You can attach up to four files per message, up to 10 MB each. Export a view from your imaging viewer before attaching it; raw DICOM, scanned PDFs, and password-protected PDFs are outside this setup.

If a PDF has both readable and unreadable pages, MedGPT flags the unreadable pages and uses the text it could extract.

Open WebUI processes documents locally and uses the local llama.cpp endpoint. Both published ports bind to loopback. The `medgpt_webui-data` Docker volume retains uploads, accounts, and chat history across restarts.

Deleting a chat leaves the original uploads in storage. To remove an original, use **Settings → Data Controls → Manage Files**. Deleting a file makes it unavailable to other chats that use it.

Stop Open WebUI with `docker compose down` and stop the model with `Ctrl+C` in its terminal.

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
