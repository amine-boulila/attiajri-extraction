# Migration Guide: Ollama (dev) → vLLM (production)

> **For**: System supervisor / Production deployer  
> **Prepared by**: Amine Boulila — AI Intern  
> **Project**: Attijari Bank Document Intelligence — `attijari-extraction`

---

## Overview

During development, the AI extraction pipeline calls a **locally-hosted Ollama** server
running a fine-tuned `Qwen` model to extract structured fields from OCR'd bank documents.

For production you will replace Ollama with a **vLLM inference server** running a larger,
more capable model. The integration point is a single OpenAI-compatible HTTP endpoint,
so the change is minimal and entirely controlled by environment variables — no major code
refactoring is required.

---

## Architecture Recap

`
PDF → watcher → Redis queue → worker → pipeline/extractor.py → LLM (Ollama / vLLM)
                                             ↓
                                        PostgreSQL → backend API → frontend
`

The LLM call lives in one file: **`pipeline/src/extractor.py`**

The worker resolves the LLM URL and model from **environment variables** defined in
`docker-compose.yml` (and overridable via a `.env` file in the repo root).

---

## What Changes

### Variables to Replace

| Variable | Dev value (Ollama) | Prod value (vLLM) |
|---|---|---|
| `OLLAMA_HOST` | `http://host.docker.internal:11434` | `http://<vllm-server-ip>:<port>` |
| `OLLAMA_MODEL` | `qwen3-attijari-v5` | Your large model name (e.g. `Qwen/Qwen2.5-72B-Instruct`) |
| `OLLAMA_TIMEOUT_SECONDS` | `120` | `300` (larger model = slower, increase as needed) |
| `OLLAMA_TEMPERATURE` | `0` | `0` (keep deterministic) |
| `OLLAMA_NUM_CTX` | *(not set = model default)* | Set to model's max context window if needed |

> **IMPORTANT**: vLLM exposes an **OpenAI-compatible REST API** (`/v1/chat/completions`).
> The current pipeline uses the **Ollama REST API** (`/api/chat`).
> The request/response shape is slightly different — see the **Code Change** section below.

---

## Step-by-Step Migration

### 1. Start the vLLM Server

On your GPU server, install vLLM and launch it:

`ash
pip install vllm

python -m vllm.entrypoints.openai.api_server \
  --model Qwen/Qwen2.5-72B-Instruct \
  --dtype bfloat16 \
  --max-model-len 32768 \
  --port 8080 \
  --host 0.0.0.0
`

Tips:
- Use `--tensor-parallel-size N` to split across multiple GPUs (e.g. `--tensor-parallel-size 4` for 4xA100).
- Use `--gpu-memory-utilization 0.90` to maximize VRAM usage.
- The server is ready when you see: `INFO: Application startup complete.`

Verify it works:

`ash
curl http://<vllm-server-ip>:8080/v1/models
# Should list your loaded model
`

---

### 2. Update docker-compose.yml — Worker Environment

Open `docker-compose.yml` and find the `worker:` service's `environment:` block
(around line 328). Replace the Ollama block:

`yaml
# ── vLLM (PRODUCTION) ─────────────────────────────────────────────────────
OLLAMA_HOST:             http://<vllm-server-ip>:8080
OLLAMA_MODEL:            Qwen/Qwen2.5-72B-Instruct
OLLAMA_TIMEOUT_SECONDS:  "300"
OLLAMA_TEMPERATURE:      "0"
`

> **NOTE**: The environment variable names keep the `OLLAMA_` prefix intentionally
> to avoid renaming every variable everywhere. The variable now simply points to your
> vLLM server instead of Ollama.

---

### 3. Update pipeline/src/extractor.py — Swap the API Call

vLLM uses the OpenAI-compatible endpoint `/v1/chat/completions` instead of Ollama's
`/api/chat`. The request and response shapes are different.

Find the function `_call_ollama_via_http` (around line 346) and replace it with:

`python
def _call_vllm_via_http(
    source_name: str,
    messages: list[dict[str, str]],
) -> str:
    """Call a vLLM server using the OpenAI-compatible /v1/chat/completions endpoint."""
    payload = {
        "model": OLLAMA_MODEL,
        "messages": messages,
        "temperature": OLLAMA_TEMPERATURE,
        "stream": False,
    }
    if OLLAMA_NUM_CTX is not None:
        payload["max_tokens"] = OLLAMA_NUM_CTX  # vLLM uses max_tokens, not num_ctx

    response = requests.post(
        f"{OLLAMA_HOST.rstrip('/')}/v1/chat/completions",
        json=payload,
        timeout=OLLAMA_TIMEOUT_SECONDS,
    )
    response.raise_for_status()
    data = response.json()

    # OpenAI response shape: data["choices"][0]["message"]["content"]
    try:
        content = data["choices"][0]["message"]["content"]
    except (KeyError, IndexError) as e:
        raise ValueError(f"Unexpected vLLM response shape: {data}") from e

    usage = data.get("usage", {})
    print(f"vLLM token usage for {source_name}: {usage}")
    return content
`

Then update `call_qwen` to call the new function:

`python
def call_qwen(source_name: str, ocr_text: str) -> str:
    messages = build_qwen_messages(source_name, ocr_text)
    save_raw_prompt(source_name, messages)
    return _call_vllm_via_http(source_name, messages)
`

**Optional — keep Ollama as dev fallback**:
Add a `USE_VLLM` env variable so devs can still use Ollama locally:

`python
import os
USE_VLLM = os.getenv("USE_VLLM", "false").lower() in {"1", "true", "yes"}

def call_qwen(source_name: str, ocr_text: str) -> str:
    messages = build_qwen_messages(source_name, ocr_text)
    save_raw_prompt(source_name, messages)
    if USE_VLLM:
        return _call_vllm_via_http(source_name, messages)
    try:
        return _call_ollama_via_sdk(source_name, messages)
    except Exception:
        return _call_ollama_via_http(source_name, messages)
`

Then in `docker-compose.yml` under `worker.environment`, set:
`yaml
USE_VLLM: "true"
`

---

### 4. Network Access

The vLLM server is a remote machine, not the local host.

- Replace `host.docker.internal` with the server's static IP:
  `yaml
  OLLAMA_HOST: http://192.168.1.50:8080
  `
- Ensure port `8080` (or your chosen port) is open on the vLLM machine.
- The Docker host must be able to reach the vLLM server:
  `ash
  curl http://<vllm-server-ip>:8080/v1/models
  `
- The `extra_hosts: host.docker.internal` entry in the worker service is no longer
  needed and can be removed.

---

### 5. Rebuild and Restart

`ash
docker compose build worker
docker compose up -d worker
docker compose logs -f worker
`

Expected logs:
`
worker | INFO: job received
worker | vLLM token usage for my-document.pdf: {"prompt_tokens": 4521, "completion_tokens": 312, "total_tokens": 4833}
worker | INFO: document completed
`

---

### 6. (Optional) Prompt Tuning

The extraction prompt is in: `pipeline/prompts/extraction_prompt.txt`

Larger models may not need the same strict few-shot examples as the fine-tuned dev model:
- Simplify the system prompt (larger models follow instructions more reliably).
- You can add `"response_format": {"type": "json_object"}` to the vLLM request payload
  to enforce JSON output — Qwen2.5-72B-Instruct supports this.

---

## Environment Variable Reference

| Variable | Description | Default |
|---|---|---|
| `OLLAMA_HOST` | Base URL of the LLM server | `http://127.0.0.1:11434` |
| `OLLAMA_MODEL` | Model name as registered on the server | `qwen3-attijari-v5` |
| `OLLAMA_TIMEOUT_SECONDS` | HTTP request timeout in seconds | `120` |
| `OLLAMA_TEMPERATURE` | Sampling temperature (0 = deterministic) | `0` |
| `OLLAMA_NUM_CTX` | Max context/output tokens (optional) | *(server default)* |
| `OCR_LANGUAGES` | Tesseract languages | `fra+ara` |
| `OCR_PREPROCESSING_ENABLED` | Enable image preprocessing before OCR | `true` |

---

## Troubleshooting

| Symptom | Likely Cause | Fix |
|---|---|---|
| `Connection refused` | vLLM not running or wrong IP/port | Check server is up, open firewall port |
| `Timeout` | Model too slow | Increase `OLLAMA_TIMEOUT_SECONDS` |
| `KeyError: choices` | Old Ollama code hitting vLLM endpoint | Apply Step 3 code change |
| `Model not found` | Wrong model name | Run `curl .../v1/models` to see exact name |
| `CUDA OOM` | Model too large for VRAM | Use `--tensor-parallel-size` or quantized variant |
| Empty extraction results | Prompt incompatible with new model | Review `extraction_prompt.txt` |

---

## Contact

For questions about the extraction pipeline, OCR settings, or the fine-tuned Qwen dev model:

**Amine Boulila** — AI Intern
