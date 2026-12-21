# SHErpa feature inventory

Coverage is taken from current source, not aspirational APIs. Paths are the real implementations.

| Feature ID | Module | Route / screen | Source | Operation | API | Confirm | Risk | Specialist | Tool | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| F01 | Assistant | SHErpa sheet | `lib/ai/client.ts` | Chat Q&A | `POST /v1/assist` | n/a | low | A01 | n/a | live |
| F02 | Assistant | SHErpa sheet | `lib/ai/planner.ts` | List capabilities | tool registry | no | low | A01 | `capabilities.list` | live |
| F03 | Shop | seller create | `lib/shop/shop.service.ts` | Check name | `checkShopNameAvailability` | no | low | A10 | `shop.check_name` | live |
| F04 | Shop | seller create | `lib/ai/client.ts` | Draft shop | `draftShopWithAi` | no | low | A10 | `shop.draft` | live |
| F05 | Shop | seller create | `lib/shop/shop.service.ts` | Create shop | `createShop` | yes | high | A10 | `shop.create` | live |
| F06 | Shop | shop settings | `lib/shop/shop.service.ts` | Update description | `updateShop` | yes | high | A10 | `shop.update` | live |
| F07 | Listings | listing form | `lib/ai/client.ts` | Draft listing | text / `draftListingFromImage` | no | low | A12 | `product.draft_*` | live |
| F08 | Listings | listing form | `listing-publish.orchestrator.ts` | Save draft | `publishListing` draft only | yes | high | A12 | `product.save_draft` | live |
| F09 | Inventory | seller listings | `lib/listing/listing.service.ts` | View / set stock | `listings.quantity` via `updateListing` | write yes | high | A14 | `inventory.view` / `inventory.update` | live |
| F10 | Pricing | seller listings | `lib/listing/listing.service.ts` | Set price | `updateListing` | yes | high | A15 | `price.update` | live |
| F11 | Cart | `/cart` | `commerce/lib/cart.ts` | View cart | `fetchCartItems` | no | low | A05 | `cart.view` | live |
| F12 | Cart | PDP | `commerce/lib/cart.ts` | Add | `addListingToCart` | yes | medium | A05 | `cart.add` | live |
| F13 | Cart | `/cart` | `commerce/lib/cart.ts` | Quantity / remove | `updateCartItemQuantity` / `removeCartItem` | yes | medium | A05 | `cart.update_quantity` / `cart.remove` | live |
| F14 | Wishlist | wishlist | `commerce/lib/wishlist.ts` | View / add / remove | wishlist APIs | writes yes | medium | A04 | `wishlist.*` | live |
| F15 | Offers | checkout / PDP | `commerce/lib/discounts.ts` | List coupons | `fetchAvailableOffers` | no | low | A19 | `coupon.list` | live |
| F16 | Orders | buyer orders | `commerce/lib/buyer-account.ts` | Lookup / track | `fetchCustomerOrderHistory` | no | medium | A06 | `order.lookup` / `order.track` | live |
| F17 | Search | marketplace | `commerce/lib/commerce.ts` | Search | `searchListingsPage` | no | low | A37 | `search.listings` | live |
| F18 | Shop | seller dashboard | `lib/shop/shop.service.ts` | Shop health | `getShopDashboard` | no | medium | A21 | `shop.health` | live |
| F19 | Account | profile | `lib/profile/profile.service.ts` | View / update bio | `getProfile` / `updateProfile` | write yes | medium | A36 | `profile.view` / `profile.update` | live |
| F20 | Support | help | `lib/help/support.ts` | Open ticket | `createSupportTicket` | yes | medium | A02 | `support.ticket.create` | live |
| F21 | Community | composer | `lib/ai/client.ts` | Draft post | `draftPostWithAi` | user posts on screen | low | A24 | `post.draft` | live |
| F22 | Co-Work | meetings | `lib/ai/client.ts` | Draft meeting | `draftMeetingWithAi` | user confirms on screen | low | A34 | `meeting.draft` | live |
| F23 | Admin | `/admin/sherpa` | `features/admin/components/AdminSherpaManager.tsx` | Tool registry | staff session | n/a | medium | A39 | n/a | live, staff-only |
| F24 | Checkout | `/checkout` | existing checkout screens | Pay | PayU / checkout | secure screen | high | A05 | blocked `payment.charge` | deep-link only |
| F25 | Finance | vendor wallet | existing payout screens | Payout / refund | existing finance APIs | secure screen | high | A22 | blocked | deep-link only |
| F26 | KYC | vendor KYC | existing KYC screens | Submit KYC | existing KYC | secure screen | high | A08 | blocked `kyc.submit` | deep-link only |
| F27 | Chat | `/chat` | existing chat | Send message | existing chat APIs | secure screen | high | A28 | blocked `message.send` | draft/help only |
| F28 | Class | `/class` | existing class screens | Create / publish course | existing class APIs | screen | high | A32 | none yet | understand only |
| F29 | Community | feed / jobs / events | existing community | Publish post / job | existing APIs | screen | high | A23 | none yet | understand / draft |

## Persistence already in use

`ai_sessions`, `ai_messages`, `conversation_context`, `support_knowledge_base`,
`ai_analytics`, `support_tickets`.

Owner-scoped SHErpa tables: `sherpa_workflows`, `sherpa_workflow_steps`,
`sherpa_action_requests`, `sherpa_action_approvals`, `sherpa_action_results`,
`sherpa_action_audit`, `sherpa_idempotency_keys`, `sherpa_learning_events`.

## Known limits

- Owned AWS Python host source is not in this repo.
- Checkout payment, refunds, payouts, KYC, publish, message send, and account deletion stay on existing secure screens.
- Native device pass is unclaimed until a simulator or device is actually run.
- Full class / chat / community publish tools are not executed by SHErpa yet.
