# SHErpa known issues

- Owned AWS Python source is not in this repository. `/health` is reachable; model changes on that host need host access.
- Gemini image generation on developer can return quota `limit: 0`.
- Class creation, chat send, community publish, checkout payment, refunds, payouts, and KYC are not executed by SHErpa tools.
- `/admin/sherpa` shows the signed-in staff user's workflows only. Owner RLS does not expose other members' chats.
- Native iOS/Android SHErpa pass is unclaimed until a device or simulator is run.
