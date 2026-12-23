# SHErpa cost optimization

- Reuse the existing CloudFront host and in-app TypeScript tools.
- Reads hit existing Supabase APIs; writes stay confirmation-gated and idempotent where possible.
- Do not add paid model providers or new AWS services without approval.
- Image generation remains quota-bound on developer Gemini.
