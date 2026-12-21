# SHErpa model registry

Verified from the live owned host `/health` on 2026-12-21:

| Capability | Current host |
|---|---|
| Chat / assist | `qwen2.5:7b` |
| Embeddings | `BAAI/bge-small-en-v1.5` |
| Listings indexed | host reported 2450 |

The client still calls `POST /v1/assist` and `POST /v1/rank`. Gemini is used by existing image helpers in this repo when quota allows. No new paid provider was added.
