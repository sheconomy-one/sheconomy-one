# SHErpa database design

Reuse commerce, community, class, chat, and profile tables.

Owner-scoped SHErpa tables from `supabase/migrations/20261219133000_sherpa_action_engine.sql`:

- `sherpa_workflows`
- `sherpa_workflow_steps`
- `sherpa_action_requests`
- `sherpa_action_approvals`
- `sherpa_action_results`
- `sherpa_action_audit`
- `sherpa_idempotency_keys`

Learning events: `sherpa_learning_events`.

No new tables were required for the cart/wishlist/order/shop/profile tools.
Apply future schema on developer first.
