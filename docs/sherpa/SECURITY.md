# SHErpa security

- Never trust client-supplied user IDs or shop IDs. Resolve `auth.getUser()` and
  `getMyShop()`.
- Private tools require a session. Guests can still chat, search, and view a cart.
- Writes need a fresh, unused approval owned by the same user.
- Approvals expire after 30 minutes and cannot be replayed.
- Hide A39 admin tools from non-staff (`canAccessStaffConsole`).
- `/admin/sherpa` is admin-only.
- No service-role key in the client.
- Payments, KYC, refunds, payouts, publish, message send, and account deletion stay on the
  existing secure screens.
- Listing drafts must not invent fabric, weight, or certifications.
- Workflow tables are owner-only RLS. Do not enable RLS on unrelated tables in
  this pass.
