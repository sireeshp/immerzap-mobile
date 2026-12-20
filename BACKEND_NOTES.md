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

## Changes of 19 December 2026: payments, credits, identity

**Payments: open Stripe's page.** Every card purchase now returns `checkoutUrl` by default (top-up, shop order, auction, collectable, pass, wardrobe item, stadium upgrade, talent booking, add-on, creator tier). Open that address (show it as a QR code in the headset). No card screen is needed in the app. Send `hosted: false` only if the app still draws its own Stripe sheet.

**Credits differ by how the user pays.** Show the numbers the server gives; never hard-code 500 / 2000.
- `GET /credits/packs` returns `channel`, the packs with `grantsCredits` for this app, each plan's `monthlyCredits`, and `websiteNote`.
- When `websiteNote` is not null, show its `text` and link to its `url` ("more credits on our website"). When it is null, show no mention of the website: the store does not allow it there.
- `/subscriptions/tiers`, `/me/subscription/addons` and `/commerce/store-products` give the same per-app numbers.
- Always send `X-App-Store` and `X-App-Platform`, or the app is treated as the dearest store.

**Wallet top-up adds the card fee.** The reply has `amount_minor_units` (charged), `fee_minor_units` and `walletCredit_minor_units` (added to the wallet). Show all three before the user pays.

**Creator tiers renew monthly** (or yearly) until cancelled with `DELETE /athletes/{id}/subscribe`. Say so on the subscribe button.

**Identity check.** `POST /me/kyc/session` now returns `verificationUrl`: open it (QR code in the headset). Stripe asks for the ID and a selfie there. Then poll `GET /me/kyc/status`. Do not upload photos or call `/me/kyc/session/complete` when `verificationUrl` is present.

**Account and family** (new routes): `POST /auth/refresh`; `POST /me/email/verify` and `/me/phone/verify` with `{code}` (a changed email or phone applies only after this); `GET /me/avatars`, `PUT /me/avatar`; `GET /me/earnings`; `POST`/`DELETE` `/me/replays` and `/me/downloads`; `GET /me/family-invites` and accept or decline.

**Parental controls.** Refusals are 403 with `reason: "parental_controls"`. `GET /app/access` returns `parental.timeUp`: stop playback when it is true.

**Betting and casino.** The play currency is now `CHIPS`. Betting replies include `limits` (`minStake`, `maxStake`, `maxSelections`). `/casino/games` includes wheel `segments` and plinko `payouts`.

## Live tables, several bets, offers (19 December 2026)

All casino play is demo chips. Amounts are minor units.

**Live tables.** `GET /casino/tables` lists `roulette-1`, `dragon-tiger-1`, `baccarat-1`, `andar-bahar-1`, `sic-bo-1`, `crash-1`, each with its `channel`, limits, paytable and rules.

- Websocket: send `{"op":"subscribe","channel":"casino:roulette-1"}` on `/realtime/ws` (one channel per message). Frames have `type: "state"` and `payload`: `tableId`, `round`, `phase`, `secondsLeft`, `seedHash`; in `result` also `result` and `seed`. The current state arrives at once.
- Phases: `betting`, `closed`, `result`. Table rounds take 30 s (20 / 5 / 5). Crash has `betting` (8 s), `flying` (with `multiplier`, no `secondsLeft`) and `result` (with `result.crashPoint`, 4 s). The multiplier grows as `e^(growthPerSecond × t)`, so the app can animate between frames.
- Bet: `POST /casino/tables/{id}/bets` with `{"bets":[{"params":{"bet":"red"},"stakeMinorUnits":100}],"round":123}`. `round` is optional. 409 when betting is closed; at most 20 bets a round.
- Crash: `params` is `{}` or `{"autoCashOut":2.0}`. `POST /casino/tables/crash-1/cashout` takes your bets out at the multiplier showing (409 if not flying).
- Payout: subscribe to `user:{userId}` for `casino_result` frames, or read `GET /casino/tables/{id}/bets`.
- History for everyone: `GET /casino/tables/{id}/results?limit=20`.
- `GET /casino/tables/{id}` returns the same state if the socket is down.

**Several bets in one roulette spin** (single-player game): `POST /casino/games/roulette/play` with `params: {"bets":[{"bet":"red","stakeMinorUnits":100},{"bet":"number","number":17,"stakeMinorUnits":100}]}`. `stakeMinorUnits` must equal the total. `result.bets` gives each return.

**Paytables and rules.** Every item in `/casino/games` now has `paytable`, `segments` or `payouts`, and `rules` where the table has any. `pays` is the total returned per unit staked (2 is even money).

**Play Safe.** `POST /me/play-session` when the casino or betting screen opens (optional `{"reminderMinutes":45}`, 0 to turn off). `GET /me/play-session` returns `active`, `startedAt`, `seconds`, `rounds`, `stakedMinorUnits`, `returnedMinorUnits`, `netMinorUnits`, `reminderMinutes`, `reminderDue`. A session ends after 30 minutes idle.

**Friends online.** While the websocket is open the user shows as online. Send `{"op":"presence","activity":{"type":"casino","name":"Roulette"}}` when the screen changes. `GET /me/friends/online` lists people who follow each other with you; `activity` is null if they turned activity off.

**Offers on collectables.** `POST /nft/{id}/offer` now returns 404 for a piece that does not exist and only takes fan-owned pieces that are not yours. `GET /nft/offers` returns `made` and `received`. The owner calls `POST /nft/offers/{offerId}/accept` or `/decline`; the buyer can `DELETE /nft/offers/{offerId}`. After acceptance the buyer pays with `POST /nft/{id}/buy` within 48 hours.

**Bundles.** `POST /commerce/phygital/{id}/redeem` works once per unit bought: 403 not bought, 409 already redeemed, 404 no such bundle.

## Game shows (19 December 2026)

35 room games share one set of routes, plus Global Game Night. The flow, each game's move and the night routes are in `immerzap-api/docs/GAME_SHOWS.md`. Draw from `GET /game-shows/catalog`; hide games with `available: false`. Also new: `craps` and `three_card_poker` under `/casino/games` (actions `play` / `fold` for three card poker).

## AI match host (20 December 2026)

One host for a friends' group through a whole match: predictions, quizzes, insights and reactions, each person in their own language and held back by their own stream delay. Routes, fields and the `host:{sessionId}` websocket channel: `immerzap-api/docs/MATCH_HOST.md`, section "For the apps". Draw each turn by its `slot` (`full`, `side_panel`, `lower_third`, `pitch`, `ticker`); label `simulated` matches; hide the feature on a 403 `match_host`. Not deployed yet.

## Phone and headset (20 December 2026, not yet deployed)

- Input: the server reads `X-App-Platform` (ios, android, web = touch) and the Meta store (= vr). Send `X-Input-Class: vr | touch` to say so outright; headset apps outside the Meta store should.
- `GET /game-shows/catalog`: each game has `crossPlay` (`full`, `ranked_by_input`, `headset_to_play`), `touchEdition` (label these "Touch Edition") and, for ranked games, `controls.touch` / `controls.vr`.
- Ranked games: `GET /game-shows/leaderboard?board=touch|vr&gameId=…`. `all` and `night` still count everyone together.
- Shadow Chase 360: a phone that joins becomes a spectator; the same account joining from a headset in the lobby gets a seat.
- Continue in headset: `POST /me/handoff {"roomId": …}`, then on the headset `POST /me/handoff/{code}/claim` and `POST /game-shows/rooms/{roomId}/join`. The seat and score stay; the game does not restart.
- Casino, live table and betting responses carry `chipsNotice` ("Play chips — no cash value"). Show it wherever chips appear, in place of "Demo".
`POST|GET /admin/scoring/matches`, `POST|DELETE /admin/scoring/matches/{id}/key`; scorer page `/scoring`. See docs/MATCH_HOST.md.

## Content modules and Play sections

- `GET /content/{contentId}/experience`: `kind`, `surface` (the centre of the layout), `projection` and `modules` (each with a `zone`: main, social, info, utility). Switched-off features are left out. A module being listed does not mean the item has data for it; hide an empty panel.
- `GET /experience/types`: every kind and module. `GET /experience/play-menu`: the Play menu, games only.
- Admin setting `experience.modules` changes the set for a kind. An item can carry its own `experienceKind` or `experienceModules`.

## Server-driven switches (20 December 2026, not yet deployed)

The server removes anything switched off from layout, containers, screens, content, casino lists and the Play menu. Render only what is sent: keep no list of your own for menus, shelves or games. A screen or card may return 403 `feature_disabled`; go back and refresh the layout.

## Collaborations and white label (not deployed yet)
- Draw `collaborations[]` on any item that carries it, and on `/app/layout`. Always show `label` when it is not empty ("Paid partnership").
- White-label builds send `X-Tenant: <slug>` on `/app/layout` and use the returned `branding` (null = default look).
- For watch parties and game shows call `GET /experience/collaborations?target=<id>`.

## Games on the Play screen (not deployed yet)
`/containers/container_play` now has `GameGrid` shelves. Each card: `contentType: "game.play"`, `gameId`, `playAt`.
Handle the tap (Expo: `src/components/openItem.ts`; Unity: `ContentTap.cs`), otherwise it opens a plain detail page:
- `playAt` `/casino/games` → that casino game; `/betting/matches` → Bet; `/fantasy/matches` → Fantasy; `/challenges` → friends' games
- `/game-shows/rooms` → create a room: `POST /game-shows/rooms {gameId, ...}` (Expo already does this in `PlayDrawer.start`).

## Cards and Home (not deployed yet)
- Draw `actions[]` as the card's buttons (first = main): `watch`, `resume`, `watch_together`, `play_along`, `play`, `invite`, `join`, `view_odds`, `join_contest`, `predict`, `open_ad`.
- Show `info.badgeLabel` ("LIVE"), `audienceCount` when present, and `sponsorBadge.label` / logo.
- Put the module with `position: "center"` in the middle panel.
- The server now sends `continue_watching` on Home when signed in: drop the app's own row when it is there.
- `AdBanner` / `ad.banner`: draw `ad.imageUrl`, mark it "Advertisement", open `ad.ctaUrl` (not a detail page). Send `X-Device-Class` (`headset`, `phone`, `tv`, `web`).

## Shelf display (not deployed yet)
Each module has `display.style` (`banner`, `row`, `grid`, `list`) and `display.cardSize` (`small`, `medium`, `large`); use them instead of guessing from `moduleType` (keep the old guess when `display` is absent). `featuredDisplay` is the same for the featured item.

## Play panels, game art, private rooms, adverts (not deployed yet)
- Play is 4 modules (`panel_play_*`): one headset panel / phone tab each. Items carry `group` for sub-headings; an advert card can sit inside a panel.
- Each `game.play` card: its own 16:9 picture (`images/games/v1/{gameId}.jpg`, no lettering), `info.title`, `info.subtitle` ("Social strategy · 6-12 players") and `info.description` (how to play). Draw the title yourself; tap = Play, "Invite friends" is secondary.
- `/game-shows/games` records also carry `imageUrl`.
- Private rooms need an invite code: `POST /rooms/{id}/join {inviteCode}` or `POST /rooms/join-by-code`; owner renews it with `POST /rooms/{id}/invite-code`.
- Adverts come from our backend only (including exchange fill). No ad SDK.

## Make and host your own game (not deployed yet)
Contract: `immerzap-api/docs/GAME_BUILDER.md`.
