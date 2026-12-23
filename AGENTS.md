# SHEconomy agents

SHErpa is the only assistant. Route with `routeSherpaAgent` in `lib/ai/orchestrator.ts`.
Keep `POST /v1/assist` and `POST /v1/rank` compatible.

Writes go through `lib/ai/tools.ts` and confirmation. Never silent-publish.
Resolve the signed-in user from the session. Ignore client user and shop IDs.

Develop on `develop` against developer Supabase first. Do not deploy production
or merge to `main` without the release gate.

Branch flow is always `develop` → `staging` → `main`. `develop` never merges
directly into `main`; only `staging` may open a PR into `main`, and only
`develop` may merge into `staging`.

See `docs/sherpa/PROGRESS.md` and `.cursor/rules/sherpa-*.mdc`.
