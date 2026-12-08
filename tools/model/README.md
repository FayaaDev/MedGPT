# MedGemma 2 local inference

To reuse the inference runner or clinical extractor in another Bun project, copy [`medgemma-2/`](medgemma-2/README.md).

Google [announced MedGemma 2](https://research.google/blog/introducing-medgemma-2-our-most-capable-open-model-for-health-ai-developers/) and dates its initial release to **2026-12-03** in the [model card](https://developers.google.com/health-ai-developer-foundations/medgemma/model-card). The Gemma 4–based variants are E4B for edge/workstation use and 26B MoE (4B active parameters) for servers. The card notes that its safety evaluation used primarily English prompts; it does not establish Arabic clinical extraction accuracy.

The [HAI-DEF Terms of Use](https://developers.google.com/health-ai-developer-foundations/terms) and incorporated [Prohibited Use Policy](https://developers.google.com/health-ai-developer-foundations/prohibited-use-policy) govern the weights; the terms separately identify Apache 2.0 for deliverable source code. The terms include redistribution obligations and applicable health regulatory requirements.

| Checkpoint checked | Hub revision | Access and compatibility evidence |
| --- | --- | --- |
| [`google/medgemma-2-E4B-it`](https://huggingface.co/google/medgemma-2-E4B-it) | `394ee9f08c07a240872abc64a7b63e0bb8cbc13b` | BF16 weights: 16.0 GB on disk. Gated; anonymous pinned config returned `401 GatedRepo`. |
| [`litert-community/medgemma-2-e4b-it-litert-lm`](https://huggingface.co/litert-community/medgemma-2-e4b-it-litert-lm) | `077ef7b1dcf9f25bc846966d45fbe7f9264a3ddc` | Desktop artifact: 4.69 GB on disk. Google lists macOS and recommends 12 GB+ devices for the mixed-precision build. Gated; anonymous pinned artifact returned `401 GatedRepo`. |
| [`ggml-org/medgemma-2-E4B-it-GGUF`](https://huggingface.co/ggml-org/medgemma-2-E4B-it-GGUF) | `d0468cf62617bbcdb51df0e5b82733c3b9d1fe19` | Public GGUF conversion of the Google E4B checkpoint; [Google's local setup guide](https://developers.google.com/health-ai-developer-foundations/medgemma/get-started) links this collection. Q4_K_M text weights: 5,648,984,352 bytes. |

The experiment uses the public Q4_K_M conversion of MedGemma 2 E4B with llama.cpp Metal on Apple Silicon. No gated weights were accessed, and BF16 accuracy was not benchmarked.

**Decision:** Go for local experimentation on the target Mac. No-go for relying on the extractor for clinical use. The sample demonstrates offline execution and source-backed output, with observed omissions and classification sensitivity.

## Reproduce

Tested with `hf` **2.4.0**, Bun **1.4.0** and llama.cpp **1.0.0** (build **12359**, commit **`b1b770d90`**, Darwin arm64). The runtime must provide `llama serve`. From the working tree root, set `weights` to an absolute directory outside the checkout and download the pinned file once:

```sh
weights="$HOME/.local/share/medj/models"
file=medgemma-2-E4B-it-Q4_K_M.gguf
HF_HUB_DISABLE_IMPLICIT_TOKEN=1 HF_HUB_DISABLE_TELEMETRY=1 \
  hf download ggml-org/medgemma-2-E4B-it-GGUF "$file" \
    --revision d0468cf62617bbcdb51df0e5b82733c3b9d1fe19 \
    --local-dir "$weights"
printf '%s  %s\n' 05504e11c3876b474142ef414604e72b179eb4e826f68887b9be90b7265c470d "$weights/$file" \
  | shasum -a 256 -c -
export MEDJ_MEDGEMMA_MODEL="$weights/$file"
```

The extractor reads one `{"segments":[{"id":"…","text":"…"}]}` from stdin and emits one `{"events":[…]}` on stdout. It takes an absolute local model path and starts one llama.cpp process per call using `--offline` and a private Unix socket. It emits timings or a failure message to stderr. Exit status is nonzero on failure; the caller owns semantic validation. The context is 8,192 tokens and generation is capped at 3,072 tokens. Each invocation includes model startup.

From the MedGPT checkout root, run the standalone [Arabic](synthetic-arabic.json) and [mixed-language](synthetic-mixed.json) samples and capture elapsed time and max RSS in bytes on macOS:

```sh
for language in arabic mixed; do
  /usr/bin/time -l /usr/bin/sandbox-exec \
    -p '(version 1) (allow default) (deny network* (remote ip))' \
    bun tools/model/extract.ts < "tools/model/synthetic-$language.json"
done
```

The sandbox profile is just for demonstrating offline execution. A separate `curl --noproxy '*' http://1.1.1.1/` under the profile failed with `Operation not permitted`.

The end-to-end fixture results below come from the original MedJ project. Its `tools/model/check-fixture.ts` used MedJ's root `src/` modules and the reference case in `fixtures/README.md`.

## Results

Host: **Mac16,10**, Apple M4 (10 CPU cores), arm64, **24 GiB unified memory**, macOS 26.6.2 (25G83). `llama serve --list-devices` reported the Apple M4 Metal device. The following single-request samples ran sequentially on **2026-12-03** with IP networking blocked; max RSS is the value reported by macOS `time -l`, not total system or Metal memory.

| Synthetic case | Model startup | Inference | End to end | Max RSS |
| --- | ---: | ---: | ---: | ---: |
| Arabic narrative and lab | 2.225 s | 14.724 s | 17.07 s | 5,171,511,296 bytes (4.82 GiB) |
| Mixed Arabic and English | 1.821 s | 20.197 s | 22.16 s | 5,940,396,032 bytes (5.53 GiB) |

- Arabic: two symptom quotes preserve the stated duration and denial of swelling. The lab quote preserves `١١٫٢ g/dL` and the report date, but `value` and `unit` are missing. The Arabic example can also produce English labels.
- Mixed: the model preserves month precision for the shoulder symptom and physiotherapy referral, separates imaging encounter/report dates, includes both imaging findings and `studyAccession: "M42"`, and leaves the medication discontinuation date null. A separate visit event was not extracted from either fixture.
- In the initial spike, a second offline run through MedJ's `localExtractor` and `validateEvents` accepted all 7 events (3 Arabic, 4 mixed), and an independent exact-substring check confirmed each quote. The integration now asks the model to select source segment IDs, and uses the retained text as the displayed quote. Type classification and optional fields can vary; ambiguous or unsupported values need review. These tests do not establish clinical accuracy or large-document performance.
- MedJ's full synthetic fixture check with remote IP networking denied passed on the same Mac. Batch 1 yielded six dated visits, batch 2 yielded eight, and retrying all 14 selected files yielded no additions. The Feb 27 diary became the latest symptom, the referral reason went from unclear to cited, both budesonide directions remained visible, and both originals matched the Feb 18 written report. The ambiguous portal note and undated vitals stayed in review. The Dec 5 rerun also verified the reported FEV1/FVC of 0.80 appears once on the spirometry visit and the asthma question appears in the specialist opening summary with its source citation. At the time, prototype acceptance was pending in MedJ's `docs/pilot-readiness.md` (`medj-5v214`).
