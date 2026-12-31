# Backend request: store builds (iPhone and Android) show no casino or gambling

Written for: the backend team. The mobile app has no store, country or casino rules of its own. It shows only what the server sends, so everything below is a server setting.

## 1. Hide casino and money betting for the Apple and Google stores
- `PUT /admin/feature-flags/casino` → off for stores `apple` and `google` (leave it on for web if wanted).
  The app already hides any feature the layout or access reports as off.
- Any other gambling-like feature (money betting, cash deposit or withdrawal wording) → off for the same stores.
- `GET /betting/experience` for stores `apple` and `google` → mode `predict`, `money: false`, Play Points only.
  Copy must not say bet, cashback, prize, winnings or cash.

## 2. Turn on wallet and digital goods
- `wallet_card_topup` → on. Example from the README:
  `PUT /admin/feature-flags/wallet_card_topup {"enabled": false, "rules": [{"enabled": true, "stores": ["apple"], "countries": ["US"]}]}`
  Apple may reject card payment for digital goods outside the US, so scope it by store and country.
- `digital_goods_checkout` → on.

## 3. Also keep these off for store builds (review risk)
- `tips`, `talent_hire` (real-money transfers or bookings through the wallet).

## 4. Store products (needed before submitting)
- `APPLE_PRODUCT_*` and `GOOGLE_PRODUCT_*` ids for the plans and Play Points packs.
- APNs and FCM keys for push.
- Google sign-in client ids.

## Check after setting
Call `GET /app/layout`, `GET /app/navigation` and `GET /me/access` with the iOS and Android store headers.
Casino and money betting must be missing or `show: false`, and the app then hides them with no new build.
