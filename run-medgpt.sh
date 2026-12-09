#!/bin/sh
set -eu

cd "$(dirname "$0")"

if [ "$(uname -s)" != Darwin ] || [ "$(uname -m)" != arm64 ]; then
  echo 'Run this command in a native Apple Silicon terminal on macOS.' >&2
  exit 1
fi

if ! command -v docker >/dev/null; then
  echo 'Install Docker Desktop. See README.md for prerequisites.' >&2
  exit 1
fi

if ! docker info >/dev/null 2>&1; then
  echo 'Start Docker Desktop and try again.' >&2
  exit 1
fi
docker compose config --quiet

if nc -z -w 1 127.0.0.1 11435 2>/dev/null; then
  echo 'Model port 11435 is already in use. Stop the existing server and try again.' >&2
  exit 1
fi

sh tools/model/serve-chat.sh --download
sh tools/model/serve-chat.sh &
model_pid=$!
trap 'kill "$model_pid" 2>/dev/null || :; wait "$model_pid" 2>/dev/null || :' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

echo 'Waiting for MedGemma...'
for attempt in $(seq 1 120); do
  if ! kill -0 "$model_pid" 2>/dev/null; then
    echo 'MedGemma exited before it was ready.' >&2
    exit 1
  fi
  if curl -fsS --max-time 1 http://127.0.0.1:11435/health >/dev/null 2>&1; then
    break
  fi
  if [ "$attempt" -eq 120 ]; then
    echo 'Timed out waiting for MedGemma.' >&2
    exit 1
  fi
  sleep 1
done

docker compose up -d --build --wait
address=$(docker compose port webui 8080)
url="http://$address"
if command -v portless >/dev/null; then
  if portless alias medgpt "${address##*:}" &&
    portless proxy start --unprivileged --no-tls -p 1355 &&
    curl -fsS --max-time 5 http://medgpt.localhost:1355/health >/dev/null; then
    url=http://medgpt.localhost:1355
  else
    echo 'Portless is unavailable for MedGPT. Using the direct WebUI address.' >&2
  fi
fi
printf '\nOpen MedGPT: %s\n' "$url"
echo 'Keep this terminal open. Ctrl+C stops MedGemma; docker compose down stops WebUI.'
wait "$model_pid"
