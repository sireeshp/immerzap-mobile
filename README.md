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
| Removing a push token on sign-out: no endpoint; the app unregisters the phone instead | backend |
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
- **Not sold in the app yet:** paid passes, add-ons, collectables, talent bookings and wallet top-up have no store product. Card payment for merchandise needs a payment page or the Stripe SDK.
- **Captions** are drawn by the app over the player, so they do not show in full screen, picture-in-picture or Cardboard.
- **Report and block** are offered only on names in game and fantasy tables. There is no unblock, and blocking hides nothing yet.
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
