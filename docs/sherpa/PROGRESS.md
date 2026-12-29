# SHErpa progress

## This pass

- SHErpa chat now prefers the live edge model for every turn, including guests.
  The owned `/v1/assist` host stays the compatible fallback. Catalog template
  replies are rejected so a buyer or seller question is answered as a conversation.
- The same sheet covers buyer and seller features. Writes still need confirmation.
  Payments, refunds, payouts, KYC, publish, and account deletion stay on the secure screens.

## Previous pass

- Audited the existing TypeScript action engine, 40 specialists, and owned host `/health`
- Expanded the tool registry with real cart, wishlist, order tracking, coupon,
  inventory, price, shop description, profile, and capabilities operations
- Wired community, class, chat, co-work, notification, and help tools to existing
  APIs. Writes stay confirmation-gated and use the signed-in session.
- Planner asks for missing listing, job, event, group, class, chat, and meeting
  IDs instead of guessing. Listing pages resolve a slug to the listing ID.
- Approvals and stale waiting workflows expire to `EXPIRED`
- Workflow cards show verified live results instead of a generic success line
- Staff-only `/admin/sherpa` control centre lists tools, blocked actions, and the
  staff user's own workflows
- Unit coverage for planner phrases, expiry, policy, route context, and admin
  path access

## Blockers

- Owned AWS Python source is not in this repo. Engine lives in TypeScript here.
- Staging/production/AWS deploys are out of scope until develop is verified.
- Native device pass is not claimed unless a simulator is run.
- Developer `public` still has RLS disabled on unrelated tables (`meetings`,
  `programs`, `companypages`, `follows`, …). That needs a separate policy
  migration; this pass does not auto-enable those.
- Listing publish, payments, refunds, payouts, KYC, account deletion, and
  community post publish stay on the existing secure screens.
- Class lesson publish stays on class screens. Event create does not also post
  to the community feed.

## Out of scope until later develop work

Automations runner, owned-host RAG rewrite, voice output, document pipelines,
production admin AI ops, and any production write.
