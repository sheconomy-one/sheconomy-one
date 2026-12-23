# SHErpa testing

Unit (`yarn test:unit`):

- `tests/unit/ai/orchestrator.test.ts` — 40-agent map + legacy family
- `tests/unit/ai/workflows.test.ts` — confirmation, expiry, replay, idempotency
- `tests/unit/ai/planner-tools.test.ts` — cart/wishlist/order/price phrases, missing input, result copy
- `tests/unit/ai/policy.test.ts` — session, staff, ignored client IDs
- `tests/unit/ai/learning.test.ts` — suggestion ranking, compose/listing chips
- `tests/unit/admin/sherpa-console.test.ts` — `/admin/sherpa` is admin-only
- `tests/unit/community/post-compose-suggestions.test.ts` — photo-caption post seeds and chips

Browser: open SHErpa, ask to create a shop, see the preview, cancel, confirm
only after approval. Ask “show my cart” and “what can you do”. Listing page and
`/profile/%`, `/u/%` still load safely.

Native shares the same JS. Device results are reported only when run.
