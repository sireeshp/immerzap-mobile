# Immerzap Mobile

Polished React Native (Expo) client for the Immerzap content platform. Renders the same `AppLayout` / `ContainerResponse` / `ContentDetail` schemas the Unity client consumes, against the live FastAPI backend.

**Status:** content browsing, video playback, betting markets, fantasy, shop, stats panels — all working. AR / VR are stubbed (Coming Soon CTA) and ready to wire to a native module in a follow-up.

---

## Quick start

You need [Node.js 20+](https://nodejs.org) and Xcode or Android Studio. The app has native modules (sign-in, purchases, alerts), so Expo Go cannot run it: use a development build.

```bash
npm install
npx expo run:ios      # or: npx expo run:android
```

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
| Changing email or phone is not in the app: the API sends a code but returns no `challengeId` and never applies the change | backend |
| Code and email-link sign-in do not ask for the two-step code | backend |
| Replays, downloads and follow suggestions stay empty: nothing on the API fills them | backend |
| Location: a new native build, and location declared in the store privacy forms | app + stores |
| Wallet card top-up is off until an admin creates the `wallet_card_topup` flag. Enable it only where the store allows a web payment, and say so in the review notes. Example, US iPhone: `PUT /admin/feature-flags/wallet_card_topup` with `{"enabled": false, "rules": [{"enabled": true, "stores": ["apple"], "countries": ["US"]}]}`. The country is where the person is, not their App Store country | owner |
| Wallet store purchase: the API must list packs in `/commerce/store-products` (`productType: "wallet"`), verify them as consumables, credit the wallet once and answer `entitlement: "wallet"`. Then create the products in both stores. Hidden until then | backend + stores |
| Game shows: the server hides casino games (including Hold'em) and betting from the Apple and Google apps by default | owner |
| Game shows: crowd games are only tested with 12 players, the question bank is small, and prediction and bingo games have no live sports feed | backend |
| Store purchases are not tied to an account on the server; the app only resends them for the buyer, or on Restore | backend |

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
- **Not sold in the app yet:** paid passes, add-ons and collectables.
- **Location** is used only to send the country and state with requests. It is asked for from a button, never on launch.
- **Analytics** is collected only after the person allows it (asked on Home; changed under Account, Privacy).
- **Captions** are drawn by the app over the player, so they do not show in full screen, picture-in-picture or Cardboard.
- **Blocking** hides the person's posts, comments and chat messages; unblock under Account, Privacy.
- **No offline cache** — pure React Query in-memory. Wire `@tanstack/react-query-persist-client` + AsyncStorage for offline.
- **No analytics / crash reporting** — add Sentry (`npx expo install sentry-expo`) before launch.
- **Splash / app icon are placeholder grey squares** — replace `assets/icon.png` and `assets/splash.png` with your brand assets before publishing.

---

## Tech stack

- **Expo SDK 51** + **Expo Router 3** (file-system routing)
- **React Native 0.74** + TypeScript (strict)
- **React Query 5** for data fetching, caching, retries, refresh
- **expo-video** for HLS / MP4 playback (replaces deprecated `expo-av`)
- **expo-image** for fast, cached images with blur-hash placeholders
- **expo-blur** for the frosted tab bar
- **@expo/vector-icons** (Material Icons)

All Expo-managed — no `pod install` or Gradle to touch until you eject for AR.
