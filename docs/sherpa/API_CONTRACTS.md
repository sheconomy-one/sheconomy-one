# SHErpa API contracts

Keep:

- `POST /v1/assist`
- `POST /v1/rank`
- `GET /health` on `https://d314vqsvc8rb4h.cloudfront.net`

App-side action engine is in-process (`prepareSherpaTurn`, `confirmAndExecuteSherpaWorkflow`). It is not a second public AI backend.

Edge fallback remains `supabase/functions/ai-assist`.
