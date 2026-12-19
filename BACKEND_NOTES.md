# Backend notes: what to fix and add in the mobile app

Written for: whoever works on `immerzap-mobile`.
Date: 2026-12-19. Found by reading both codebases. Nothing was run against a live server.
Backend repo: `../immerzap-api` (`ADMIN_API.md` has the access rules, `SPORTS_BUDDY.md` the buddy).
The new backend work is **not committed or deployed yet**, so test against a build of it.

## Summary

- Paths, methods and request bodies the app sends today match the backend. No call was found that hits a missing route.
- The problems are in how some responses are handled (part 1) and in features the app does not use yet (part 2).
- Most items in `BACKEND_BRIEF.md` are done: sign-in, device headers, plan names, signed watch calls, share links, cache clearing, TV sign-in approval, devices list, push tokens, purchase approvals, passes, fantasy, user games, casino, AI Studio, identity check. Still open from it: Apple sign-in (part 3).

---

## Part 1. Fix

### 1.1 The refusal reason is thrown away

`src/api/http.ts:80-95` keeps `data.detail` and drops `data.reason`. The server refuses with:

```json
403 {"detail": "feature_disabled", "feature": "betting", "reason": "region_not_allowed"}
403 {"detail": "Age verification required", "feature": "casino", "reason": "verify_age"}
```

Keep `reason` (and `feature`) on `ApiError`. Then:

| reason | do |
|---|---|
| `switched_off`, `region_not_allowed`, `region_not_licensed` | leave the screen (as now) |
| `location_unknown`, `location_conflict` | show the message, offer retry |
| `verify_age`, `verify_identity` | button to `/account/verify` |
| `self_excluded` | show the message, no retry |
| `sign_in` | open sign-in |

### 1.2 Moderation codes are shown to people as raw text

Posts, comments, chat (channel, room, DM), questions, profile, talent profile, shout-outs and game titles can return `422 {"detail": "content_blocked"}` or `"content_held_for_review"`. `Problem` (`src/components/ui.tsx`) prints that string. Map both to plain sentences.

Posts, comments and chat messages that are held can also come back `200` with `"hidden": true`. Only the author sees them. Label them "Waiting for review".

### 1.3 "JOIN LIVE CHAT" does nothing

`app/detail/[moduleId]/[contentId].tsx:773-790` only tracks an event. `liveChat.roomId` works with:

```
GET  /chat/{roomId}/messages   -> {"messages": [{messageId, userId, displayName, text, timestamp, avatarUrl}], "totalCount"}
POST /chat/{roomId}/messages   {"text"}   (sign-in)
```

This shape differs from `src/social/Chat.tsx` (`items`, `id`, `user_id`), so map it. Poll it: `liveChat.provider` says `firebase`, but that payload is a server placeholder. The server keeps these messages in memory only.

### 1.4 A DM thread can be duplicated

`src/social/dm.ts:16-19` looks for the saved thread id in `GET /dms`, which returns at most 20 threads. An older thread is not found and a new group is made. Check with `GET /dms/{savedId}/messages` instead (404 means you are not in it).

### 1.5 Blocked people: only the first page is filtered

`src/social/api.ts:36-41` reads one page of `GET /me/blocked`. It returns `nextPageUrl`; follow it.

### 1.6 Analytics stops flushing after the app is backgrounded

`app/_layout.tsx:43-49` calls `endSession()` on background (which clears the timer in `src/analytics/tracker.ts`) and never calls `beginSession()` on return. Events then go only when 20 pile up.

### 1.7 Small clean-up

- `app/shop/[id].tsx:27-32`: `unit_price_minor` and `currency` are ignored now; the server prices the cart. Show the price from the returned cart.
- The comment at the top of `app/shop/checkout.tsx` is out of date (see 2.3).

---

## Part 2. Add

Do the first two before the rest. Rules for showing anything still come from the server.

### 2.1 `GET /app/access` (what this person may see and use)

`/app/layout` already hides what is off for the store and country. It does not say what the person still has to do. This does:

```json
{"location": {"country": "GB", "state": ""},
 "features": {"paid_games": {"show": true, "allowed": false, "reason": "verify_age",
              "needs": "verify_age", "money": true,
              "limits": {"minAge": 18, "maxStakeMinor": null, "dailyStakeMinor": null}}}}
```

- Show a feature only if `show`. Let it be used only if `allowed`.
- `needs` is `sign_in`, `verify_age`, `verify_identity` or null.
- `limits` is present only when the feature is on.
- Refetch after sign-in, sign-out, identity check and on app resume.
- Optional: `X-Geo-Country` / `X-Geo-State` headers from real device location. They can only restrict, never unlock. Do not add a location permission without asking the owner.

### 2.2 Search

The app has no search screen.

- Catalogue: `GET /search?q=&content_type=` -> `{query, count, results: [content items]}`; `GET /search/trending`; `GET /search/spoken?q=`.
- People: `GET /users/search?q=` (sign-in, at least 2 characters) -> `{items: [{userId, displayName, handle}]}`. Use it to start a message, gift a pass and send a collectable, instead of typing a user ID (`app/passes.tsx`, `app/collectables/[id].tsx`, `app/social/messages.tsx`).
- Athletes: `GET /athletes?q=&sport=` -> `{items: [{athleteId, displayName, handle, avatarUrl, bio, sport, isSubscribed, tiers}]}`. The app can only reach channels today through talent profiles.

### 2.3 Merchandise payment (PAY button is disabled)

`app/shop/checkout.tsx`: physical goods use Stripe, so this can be turned on.

```
POST /commerce/checkout
{"hosted": true, "shipping_option_id": "standard", "promo_code": "...",
 "shipping_address": {the chosen address object}}
-> {orderId, provider: "stripe", checkoutUrl, total_minor_units, currency}
```

Open `checkoutUrl` in the system browser, then refetch the order. The order exists as `pending` before payment, so an abandoned one stays until cancelled.

Auctions for physical items (no `nft_id`): when it has ended, `current_bidder_id` is the user and `status` is not `paid`, call `POST /commerce/auctions/{id}/pay` -> `{checkoutUrl, ...}`.

Do **not** use `?hosted=true` on `/nft/...` in the app: collectables are digital, and store rules require in-app purchase.

### 2.4 Holder rewards (today the user must type a code)

`app/collectables/index.tsx:19-23` asks for a reward id nobody can know.

- `GET /rewards` -> `{items: [{rewardId, title, description, imageUrl, requiredNftIds, remaining, claimed, claimable, missingNftIds}]}`
- `GET /me/rewards` for claimed ones.
- `POST /rewards/{rewardId}/claim` -> `{rewardId, reward}`; 403 not held, 409 already claimed or none left.

### 2.5 Paid creator channels can now be sold

`app/talent/channel/[id].tsx:202` says "Not sold in the app yet". Paid tiers now have store products.

- Product id: `tiers[].storeProductIds.apple` / `.google` from `GET /athletes` (the channel route includes them too). The default is `creator.<athleteId>.<tierId>` in lower case.
- Buy as a subscription with `expo-iap`, then `POST /commerce/verify` as `src/purchases/store.ts` does. The reply is `{status: "active", entitlement: "creator", athleteId, verified}`.
- `recoverPurchases` will resend these too.
- The products must be created in App Store Connect and Play Console first.
- From a headset: `POST /purchases/approvals` also takes `{"productType": "creator", "productId": "<athleteId>:<tierId>"}`.

### 2.6 Sports Buddy (personal AI commentary)

```
GET  /buddy              -> {languages, modes, voice, minTier, creditsPerLine,
                             preferences: {language, mode, team, voice}}
PUT  /buddy/preferences  {language?, mode?, team?, voice?}
POST /buddy/matches/{matchId}/commentary
  -> {lineId, isNew, text, language, mode, audioUrl, refreshSec}
```

Poll every `refreshSec` while watching; play `audioUrl` only when `isNew`. Errors: 402 not enough AI credits, 403 plan too low or switched off, 404 nothing has happened yet, 503 unavailable.

### 2.7 Paid-entry games

- `GET /paid-games?matchId=` -> `{items: [{gameId, title, matchId, questions, entryFeeMinorUnits, currency, prizeMinorUnits, platformFeePercent, players, maxPlayers, minPlayers, payoutMode, closesAt, status, outcome}]}`
- `GET /paid-games/{id}`
- `POST /paid-games/{id}/enter` `{"answers": {...}}` (questions look like those in user games). 402 wallet too low, 403 limit or requirement, 409 closed or full, 451 not available here.
- `GET /me/paid-games` adds `myAnswers, score, wonMinorUnits, refunded`.

By default the server switches this off for Apple and Google store apps, and no country is allowed until an admin adds one. Show it only when `/app/access` says `paid_games.show`.

### 2.8 Wallet top-up (ask the owner first)

`POST /wallet/topup {"amount_minor_units", "currency": "USD", "hosted": true}` -> `{checkoutUrl, total_minor_units, currency}`. Only USD (the wallet's currency) is accepted.

**Decision needed:** the brief says digital goods in the phone app use Apple / Google. A card top-up of wallet money is likely to fail store review. Do not build it until the owner decides.

### 2.9 Video clips on moments

`GET /matches/{id}/moments` items now also carry `clipUrl`, `thumbnailUrl`, `clipStatus` (`queued`, `ready`, `failed`). In `src/play/Moment.tsx`, play `clipUrl` from 0 when it is set; otherwise keep seeking in `videoUrl`.

### 2.10 Safety and privacy (stores check these)

- Report a comment: `POST /comments/{id}/report {"reason"}` (posts and users can be reported, comments cannot).
- Unblock: `DELETE /users/{id}/block`, with a blocked list from `GET /me/blocked`.
- Consent: `GET /consent/me` -> `{flags: {analytics, marketing, personalisation, thirdPartySharing}}`; `POST /consent/me` with the changed flags. The app sends behavioural analytics without asking. The server now drops them for signed-in users who saved `analytics: false`, but not for guests or people who never chose, so the app must still ask.
- Privacy: `GET /me/privacy`; `POST /me/privacy {profileVisibility, showActivity, allowDms, discoverable}`.
- Data export: `POST /me/data-export`, then `GET /me/data-export/{jobId}` -> `{status, downloadUrl}`.

### 2.11 Notifications

- Never marked read: `POST /me/notifications/{id}/read`, `POST /me/notifications/read-all`. The list returns `unreadCount` and `nextPageUrl`.
- Taps only handle purchase approvals. Each item has `open`: `{action: "JoinParty", code}` -> `/watch/{code}`; `{action: "OpenScreen", screenId}` -> the matching screen (the ids in `src/api/screenText.ts`, plus `screen_people`, `screen_subscriptions`, `screen_wallet`); `"None"`.
- Settings: `GET` / `POST /me/notification-preferences`.

### 2.12 Lower priority (exists on the server, not used by the app)

| Feature | Routes |
|---|---|
| Live dubbing and captions | `POST /live/{streamId}/listen?language=&dub=`, `POST /content/{id}/dub/{language}` |
| Shared screen in watch party | `sharedScreen` in the party state, `POST /watch/{code}/screen`, `/screen/stop` |
| Tips | `POST /tips {recipientId, amount_minor_units, currency}` (ask the owner: store rules) |
| Booking calls and shout-outs | `POST /bookings`, `POST /talent/{id}/shoutouts` (ask the owner: store rules) |
| Live updates instead of polling | websocket `/realtime/ws` |
| Sign-in options | `/auth/magic-link`, `/auth/otp/start`, `/auth/verify`, `GET /auth/handle/available` |
| Email, phone, connected accounts | `POST /me/email`, `/me/phone`, `/me/connected-accounts/{provider}` |
| Browse, follow suggestions, replays, saved downloads | `/browse/categories`, `/me/follow-suggestions`, `/me/replays`, `/me/downloads` |

---

## Parental PIN: the server now enforces it

Once a PIN is set, `POST /me/parental-controls` needs `pin`, and `POST /me/parental-controls/pin` needs `current_pin`. Without them the server accepts the change only for 5 minutes after `/me/parental-controls/verify` succeeded in the same session; after that it answers 403 `pin_required`. In `app/wellbeing/parental.tsx`, send the PIN with the save and the PIN change. Also handle 403 `pin_incorrect` and 429 `pin_locked` (five wrong PINs lock it for 15 minutes).

---

## Part 3. Waiting on the backend owner (not app work)

- Apple sign-in: the API still defaults to `ios_bundle_id = com.immerzap.metaself`; set it to `com.immerzap.mobile` (unless the deployment already overrides it, not checked).
- Google client ids, store products, APNs / FCM keys (as listed in `README.md`).
- Fixed in the backend: `GET /athletes/{id}/channel` tiers now carry `storeProductIds`.
- No store products for passes, add-ons or AI credit packs.
- Now exists: `DELETE /me/push-tokens?token=<expo token>` (or `?device_id=`). Call it before signing out.
- Custom merchandise: `/merch/custom/order` now answers 409 `custom_orders_not_open` until payment exists. Keep ordering disabled.

---

## Subscriptions now end (backend change, 2026-12-19)

- A paid plan or athlete membership stops at the end of its paid period unless it was renewed.
- Card payments for athlete memberships are one-off. `renewsAt` in `GET /me/athlete-subscriptions` is then the **end date**: show "Ends on", and offer to pay again once it has passed. Paying early adds time.
- Store purchases (Apple, Google, Meta) are re-checked with the store by the server. Still send new purchases, renewals and restores to `POST /commerce/verify` as the store reports them: it is the quickest way to restore access, and the only way for purchases made before this change.
- `POST /commerce/verify` answers 402 `subscription_not_active` for a subscription that has already ended. Do not treat it as a failed purchase to retry: finish the store transaction and show the plan as ended.
- `POST /commerce/verify` also answers 409 `purchase_belongs_to_another_account`: a store purchase works for the first Immerzap account that used it. Ask the person to sign in to that account, or contact support. Sending the same credit pack again adds no more credits.
