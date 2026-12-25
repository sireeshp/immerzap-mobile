# Immerzap Mobile

Polished React Native (Expo) client for the Immerzap content platform. Renders the same `AppLayout` / `ContainerResponse` / `ContentDetail` schemas the Unity client consumes, against the live FastAPI backend.

**Status:** features follow the backend; what still needs work outside the app is listed under *Needed before these work for real users*. AR / VR are stubbed (Coming Soon CTA) and ready to wire to a native module in a follow-up.
physical merchandise or discount coupons 
---

## Quick start

You need [Node.js 20+](https://nodejs.org) and Xcode or Android Studio. The app has native modules (sign-in, purchases, alerts), so Expo Go cannot run it: use a development build.

```bash
npm install
npx expo run:ios      # or: npx expo run:android
```

---

## Tests

```bash
npm run typecheck
npm test              # unit tests, no server
npm run test:e2e      # the app's API client against the real backend
npm run test:smoke    # every screen rendered with real backend data
npm run test:all      # typecheck and all three
```

The e2e and smoke tests start `e2e/local_api.py`: the backend in `../immerzap-api` (or `IMMERZAP_API_DIR`) with its `.venv`, on an in-memory database at `127.0.0.1:8787`. It reads no `.env` file and has no Stripe, store, storage or email keys, so card payments, store purchases, photo uploads, SMS and email delivery are **not** covered: test those on real devices against QA.

---

## What's in the box

- **6 bottom tabs** matching `AppLayout.navigation.items`: Home, Live, Social, Bet, Play, Shop.
- **Each tab** fetches `GET /containers/{id}` and renders modules as horizontal scroll rows (or vertical lists for Bet/Shop/Social where density matters).
- **Tap any tile** → modal detail screen with poster, metadata, play button, AR/VR CTAs (stubbed), context panels (stats, betting markets, fantasy, shop merch), premium upsell.
- **Tap play** → `expo-video` plays the `info.primaryUrl`. Picture-in-picture, fullscreen, and native controls included.
- **Pull-to-refresh** on every tab.
- **Skeleton loaders** while data loads, friendly empty / error states with retry.
- **Haptic feedback** on every interaction.

---

## Guests, sign-in and shelves

- Guests browse and watch; sign-in is asked only when something needs an account. Their half-watched videos stay on the phone (`src/watch/local.ts`); after sign-in the app asks "Add to your account?" ("Not mine" leaves them on the phone).
- After an account's first sign-in on a phone, the interests step is shown once.
- Shelves follow the server's `display` (`banner`, `row`, `grid` or `list`; `small`, `medium` or `large`). Without it, `src/components/shelf.ts` uses the server's own defaults.
- Cards draw the server's `actions`, audience count, sponsor badge and "Paid partnership" label; `game.play` cards open the game.
- Handoff works both ways: "Continue in headset" (game seat or video) and Account → "Continue from headset". Game-room voice is the call `game_{roomId}`, shared with the headset app.
- Advert cards send `impression` (half visible for a second) and `companion_click` with the tracking id, only with analytics consent. The `signin_hint` switch turns the guest hint off.
- Panels (`panel_*` modules, as on Play) are tabs, with each item's `group` as a sub-heading. Private rooms are entered with their invite code.
- Games people make: Game shows → "Make your own game" (AI draft or by hand, drawn from `GET /game-shows/builder`), My games, open rooms and shared games, invites and stats.
- White label: set `expo.extra.tenant` in app.json. The server's name, logo and colours then dress Home and the tab bar (the installed app's name and icon are still set at build time).

## Games on the phone

| Kind | Layout and controls |
|---|---|
| Casino, live tables, Hold'em | Game on top, history, analytics and rules in tabs, bets in a bottom sheet. Turns to landscape. Play money is marked "Play chips — no cash value" |
| Under a match (detail and watch screens) | A Play drawer below the video; room games and the match host open inside it. Betting and fantasy open their own screens |
| Penalty, bowling / darts | Flick / drag and release, with a tap fallback |
| Lightstick | Tap or wave the phone |
| Don't Turn Around, scavenger hunt | Drag to look around, or move the phone |
| Game shows | Stage, your move, then People, Chat, Scores and Voice tabs |

- **Touch Edition** games keep separate phone and headset leaderboards.
- **Continue in headset** (People tab) gives a one-time code from `POST /me/handoff`. The headset app has to claim it.
- **Voice** in a game room is the call `game_{roomId}` (`POST /rooms/game_{roomId}/livekit-token`), the same one the headset app joins. The server mints a token for any signed-in person who knows the name.

## Backend

Base URLs are in `app.json` → `extra` (`apiBaseUrl` = live, `qaApiBaseUrl` = QA). Development builds have a LIVE / QA switch on the account screen (profile icon); release builds always use live. Request headers, sign-in and errors are handled in `src/api/http.ts`.

Guests can browse and watch; sign-in is asked for to play, chat, buy or react. Tabs and feature cards follow `/app/layout`.

### Needed before these work for real users

| What | Where |
|---|---|
| Apple sign-in: the API must accept `com.immerzap.mobile` (`IOS_BUNDLE_ID`) | backend |
| Google sign-in: set `googleWebClientId` and `googleIosClientId` in `app.json`, and the same ids on the API, then rebuild. The button is hidden until then | app + backend |
| Subscriptions: create store products and set `APPLE_PRODUCT_*` / `GOOGLE_PRODUCT_*` and store credentials | stores + backend |
| Alerts: APNs and FCM keys for Expo push | EAS |
| Paid passes and AI credit packs: the API lists no store products for them, so the app does not sell them | backend |
| Creator channel subscriptions: create the store products (`creator.<athleteId>.<tierId>`) | stores |
| Push taps: the push carries the alert's data but not its `open` target, so most taps land on Alerts | backend |
| Tips and paid bookings are taken from the wallet, not through the stores, so Apple or Google may reject a build that offers them. Turn off `tips` (and `talent_hire`, which hides all of Talent) for store builds | owner |
| Code and email-link sign-in do not ask for the two-step code | backend |
| Location: a new native build, and location declared in the store privacy forms | app + stores |
| Wallet card top-up is off until an admin creates the `wallet_card_topup` flag. Enable it only where the store allows a web payment, and say so in the review notes. Example, US iPhone: `PUT /admin/feature-flags/wallet_card_topup` with `{"enabled": false, "rules": [{"enabled": true, "stores": ["apple"], "countries": ["US"]}]}`. The country is where the person is, not their App Store country | owner |
| Wallet store purchase: the API must list packs in `/commerce/store-products` (`productType: "wallet"`), verify them as consumables, credit the wallet once and answer `entitlement: "wallet"`. Then create the products in both stores. Hidden until then | backend + stores |
| Buying collectables, bids, offers, paid wardrobe items and stadium upgrades are off until an admin creates the `digital_goods_checkout` flag (same shape as `wallet_card_topup`). These are digital goods paid by card or wallet balance: turn it on only where the store allows that | owner |
| Custom merchandise: the server refuses every order (`custom_orders_not_open`), so the app shows a preview only | backend |
| Follow suggestions are always empty | backend |
| Backend work in progress on 20 December (scoring API, content experience modules, betting lobby) has no app screens yet; check its contracts once it is committed | app + backend |
| Match host: the backend part is not deployed yet, and no live data supplier is connected, so only simulated matches can be hosted. The app hides it until the server lists `match_host` | backend |
| A bundle that comes with a product can only be claimed by typing its code: the API has no list of them | backend |
| Game shows: the server hides casino games (including Hold'em) and betting from the Apple and Google apps by default | owner |
| Game shows: crowd games are only tested with 12 players, the question bank is small, and prediction and bingo games have no live sports feed | backend |

## Project structure

```
immerzap-app/
├── app/                          # Expo Router file-based routing
│   ├── _layout.tsx               # Root: QueryProvider, stack nav
│   ├── (tabs)/
│   │   ├── _layout.tsx           # Bottom tab bar (blurred glass)
│   │   ├── index.tsx             # → Home
│   │   ├── live.tsx              # → Live
│   │   ├── social.tsx
│   │   ├── bet.tsx
│   │   ├── play.tsx
│   │   └── shop.tsx
│   └── detail/
│       └── [moduleId]/
│           └── [contentId].tsx   # Modal detail screen
├── src/
│   ├── api/
│   │   ├── client.ts             # fetch wrapper + React Query hooks
│   │   └── QueryProvider.tsx
│   ├── components/
│   │   ├── Badge.tsx
│   │   ├── ContentCard.tsx       # The workhorse tile (3 variants)
│   │   ├── ContextPanelView.tsx  # Stats / Betting / Fantasy / Shop renderer
│   │   ├── FeaturedHero.tsx
│   │   ├── ModuleRow.tsx
│   │   └── States.tsx            # Skeletons, empty, error
│   ├── screens/
│   │   └── ContainerScreen.tsx   # Shared by all 6 tabs
│   ├── theme/
│   │   ├── tokens.ts             # Colors, spacing, type, helpers
│   │   └── icons.ts              # Server iconName → MaterialIcons
│   └── types/
│       └── content.ts            # TS mirror of Pydantic schemas
├── app.json
├── package.json
└── tsconfig.json
```

---

## Adding AR / VR later

The detail screen already shows AR / VR action chips (disabled with "coming soon" tooltips). When you're ready to wire them up:

1. Pick a native AR library — recommended: `@viro-community/react-viro` for fast start, or write a custom Swift/Kotlin module via `expo-modules-core` for fuller control.
2. Run `eas build --profile development --platform ios` (and `--platform android`) to create a Dev Client that includes the native AR module. You'll install this dev client on your phone instead of Expo Go.
3. Create new routes like `app/ar/[contentId].tsx` and `app/vr/[contentId].tsx`.
4. Wire the existing chips in `app/detail/[moduleId]/[contentId].tsx` to navigate to those routes.

No rewrite needed — Expo Dev Client is functionally equivalent to bare React Native, just with better tooling.

---

## Building for App Store / Play Store

```bash
npm install -g eas-cli
eas login
eas build:configure
eas build --platform ios          # produces TestFlight build
eas build --platform android      # produces Play Internal Testing AAB
eas submit                         # automated store upload
```

Full guide: [docs.expo.dev/build](https://docs.expo.dev/build/introduction/).

---

## Known limitations (today)

- **AR & VR are stubbed** — chips show "coming soon" tooltips. See above.
- **Passes, add-ons and AI credits** show a store price only once the product exists in App Store Connect / Play Console.
- **Location** is used only to send the country and state with requests. It is asked for from a button, never on launch.
- **Analytics** is collected only after the person allows it (asked on Home; changed under Account, Privacy).
- **Captions** are drawn by the app over the player, so they do not show in full screen, picture-in-picture or Cardboard.
- **Blocking** hides the person's posts, comments and chat messages; unblock under Account, Privacy.
- **Not checked on a real phone:** flick, drag, wave and tilt controls, and landscape. The simulator cannot do them; tune `src/shows/gesture.ts` after playing.
- **Gaze Predict** offers large tiles, not taps on the video: the server sends names, with no positions in the picture.
- **No crash reporting** — add one (for example `@sentry/react-native`) before launch.

---

## Tech stack

- **Expo SDK 58** + **Expo Router** (file-system routing)
- **React Native 0.88** + TypeScript (strict)
- **React Query 5** for data fetching, caching, retries, refresh
- **expo-video** for HLS / MP4 playback (replaces deprecated `expo-av`)
- **expo-image** for fast, cached images with blur-hash placeholders
- **expo-blur** for the frosted tab bar
- **@expo/vector-icons** (Material Icons)

All Expo-managed — no `pod install` or Gradle to touch until you eject for AR.

## Talking with the AI

`src/voice` speaks the server's realtime voice protocol from a web view, so no native module is needed. It asks `POST /ai/voice/session` for the socket only after the microphone is open. The server chooses the voice and tools, and speaks English, Hindi, Arabic, Spanish and French.

- **Assistant** (`/voice`): the account screen shows it when `GET /screens` has `screen_voice`. It can only navigate, search and open a game's page (`src/voice/commands.ts`); it cannot buy, bet, delete or send.
- **Game builder**: "Talk it through with AI" shows when `GET /game-shows/builder` says `ai.voice.available`. The model fills the form; the person taps Save.
- A native rebuild is needed for the new iOS microphone wording. Voice goes to an AI service, so the privacy policy and store data forms should say so.

## Who is watching

`src/watch/audience.ts` sends `POST /audience/heartbeat` while a video plays (video page and watch parties): when it starts, every 30 seconds, and once with `stopped: true` on pause or exit. Adverts are not counted.

## Paid digital things

Passes, add-ons and AI credit packs are bought through the App Store or Google Play when `GET /commerce/store-products` lists them and the store has a product with that id (`sku`). Create AI credit packs as **consumable** products, add-ons and passes as **non-consumable**. Card and wallet payment also show where the server's `digital_goods_checkout` switch allows it for the store and country.

## Drawing on a party's video

Flat and 360° videos only. Points are fractions of the video frame. A drawing shows within 10 seconds of the moment it was drawn (`videoSec` 0: always), matching the headset.

## Attention samples

`src/analytics/attention.tsx` reports how long a video, context panel or advert was on screen (`POST /attention/samples`), only with analytics consent, and stops when the server replies `mode: "off"`.

## Protected video, address proof

A video marked `access.protected` cannot be downloaded. Proof of address is under Account.

## Website

`npm run web:build` writes the site to `dist/`; `npm run web:serve` shows it locally.
`SITE_URL` sets the address used in the sitemap and share links (default `https://app.immerzap.com`),
and `API_URL` the catalogue it reads. Rebuild when the catalogue changes: search engines see the
videos that existed at build time.

- Wide screens get a header menu instead of the phone's tab bar, and a footer.
- The build adds a page per video (title, description, share image, structured data), `sitemap.xml`
  and `robots.txt`. The pages search engines should find are listed in `src/web/pages.json`.
- On the host, serve `/x` from `x.html`, and addresses with ids (`/shop/abc`) from the matching
  `[id].html`; `scripts/web/serve.mjs` shows the rules.
- **Offline:** the site installs as an app (`public/manifest.webmanifest`). Its files and pictures
  already seen are kept by `public/sw.js` (at most 150 pictures), and API answers in IndexedDB, wiped
  at sign-out. Videos are never kept. Nothing lands in the person's files. It is off in development.
- 360° videos need the video host to send `Access-Control-Allow-Origin` for the site's address.
- Not on the website: offline downloads and in-app store purchases.

## Screenshots and video for the stores, decks and docs

```bash
npm run shots                                   # iPhone 18 Pro Max (6.9") and iPad Pro 13"
npm run shots -- --rebuild "iPhone 18 Pro"      # rebuild the app first, choose phones
npm run shots -- --no-video
```

`scripts/shots/capture.sh` starts the real API on this Mac (`e2e/local_api.py`: in-memory, no keys, live demo content), builds the app for the iOS simulator, makes a fresh phone (nobody signed in, welcome not yet seen) and shows each screen listed in `scripts/shots/scenes.txt`. Add a screen there to get it in the set. It records a tour video of the screens marked `v`. Everything it starts, it stops.

Output, in `store-assets/<device>/` (not committed): `screenshots/` (all), `store/` (the best ones), `video/tour.mp4` and `tour.gif`, `contact-sheet.png`.

How it moves around: a development build asks a tiny local server (`scripts/shots/control.py`) which screen to show (`src/dev/ShotDriver.tsx`) and `app/shot.tsx` signs in with the demo account. Both do nothing in a release build. Needs Xcode, ffmpeg, Python 3 and the `immerzap-api` checkout with its `.venv`. Not done: Android (no emulator build set up), and screens that need a tap, such as the later welcome slides or a playing video.
