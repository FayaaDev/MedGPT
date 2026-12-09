#!/bin/sh
set -eu

weights=${MEDGPT_WEIGHTS_DIR:-"$HOME/.local/share/medj/models"}
model="$weights/medgemma-2-E4B-it-Q4_K_M.gguf"
projector="$weights/mmproj-medgemma-2-E4B-it-Q8_0.gguf"

if ! command -v llama >/dev/null; then
  echo 'Install a llama.cpp build that provides llama serve (see README.md).' >&2
  exit 1
fi

if [ "${1:-}" = --download ]; then
  set --
  for file in "$model" "$projector"; do
    if [ ! -s "$file" ]; then
      set -- "$@" "${file##*/}"
    fi
  done
  if [ "$#" -gt 0 ]; then
    if ! command -v hf >/dev/null; then
      echo 'Install the Hugging Face CLI (hf) to download the missing model files.' >&2
      exit 1
    fi
    hf download ggml-org/medgemma-2-E4B-it-GGUF "$@" \
      --revision d0468cf62617bbcdb51df0e5b82733c3b9d1fe19 \
      --local-dir "$weights"
  fi
  exit 0
fi

for file in "$model" "$projector"; do
  if [ ! -s "$file" ]; then
    printf 'Missing model file: %s. See README.md for setup.\n' "$file" >&2
    exit 1
  fi
done

exec llama serve --model "$model" --mmproj "$projector" --alias MedGPT \
  --host 127.0.0.1 --port 11435 --offline --no-webui --log-disable \
  --ctx-size 16384 --parallel 1 --gpu-layers all --reasoning off
