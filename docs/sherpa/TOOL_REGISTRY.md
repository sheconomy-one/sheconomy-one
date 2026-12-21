# SHErpa tool registry

Typed tools live in `lib/ai/tools.ts`. Execution lives in `lib/ai/execute.ts`.
Every write needs a signed-in session and an explicit confirmation. Client
user/shop IDs are ignored; the engine reads the session and owned shop.

Legend: **U** understand · **E** execute after confirm · **C** confirmation · **X** unsupported this pass

| Tool | API | Mode | Risk |
|---|---|---|---|
| `capabilities.list` | `listSherpaCapabilities` | U | low |
| `shop.check_name` | `checkShopNameAvailability` | U | low |
| `shop.draft` | `draftShopWithAi` | U | low |
| `shop.create` | `createShop` / `seller_create_shop_with_points` | E+C | high |
| `shop.update` | `updateShop` description only | E+C | high |
| `product.draft_from_text` | user text only; no invented fabric/weight/certs | U | low |
| `product.draft_from_image` | `draftListingFromImage` | U | low |
| `product.save_draft` | `listingPublishOrchestrator.publishListing(..., { publishImmediately: false })` | E+C | high |
| `inventory.view` | owned `listings.quantity` | U | medium |
| `inventory.update` | `updateListing({ quantity })` after shop ownership check | E+C | high |
| `price.update` | `updateListing({ price })` after shop ownership check | E+C | high |
| `cart.view` / `cart.open` | `getOrCreateCart` + `fetchCartItems` | U | low |
| `cart.add` | `addListingToCart` via cart identity | E+C | medium |
| `cart.update_quantity` | `updateCartItemQuantity` | E+C | medium |
| `cart.remove` | `removeCartItem` | E+C | medium |
| `wishlist.view` | `fetchWishlistListingIds` | U | low |
| `wishlist.add` | `addWishlistItem` | E+C | medium |
| `wishlist.remove` | `removeWishlistItem` | E+C | medium |
| `coupon.list` | `fetchAvailableOffers` | U | low |
| `support.ticket.create` | `createSupportTicket` | E+C | medium |
| `search.listings` | `searchListingsPage` | U | low |
| `order.lookup` / `order.track` | `fetchCustomerOrderHistory` including tracking numbers | U | medium |
| `shop.health` | `getMyShop` + `getShopDashboard` | U | medium |
| `profile.view` | `getProfile` | U | low |
| `profile.update` | `updateProfile` headline/bio only | E+C | medium |
| `meeting.draft` | `draftMeetingWithAi` | U | low |
| `post.draft` | `draftPostWithAi` | U | low |
| payments, KYC, refunds, payouts, publish, send message, delete | existing secure screens | X | blocked |

Silent publish, auto-run cart writes, and admin tools for non-staff stay blocked.
