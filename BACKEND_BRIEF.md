# Backend integration brief: mobile (Expo)

Written for: the developer (or Claude session) working on this mobile app.

## Where the backend is

- Repo: /Users/sireeshpangaluri/Desktop/Projects/immerzap/immerzap-api (read `UI_UNITY_GUIDE.md` for request and response shapes, `FEATURE_STATUS.md` for status).
- Test against QA: https://immerzap-qa-api.whiteground-0801026d.uksouth.azurecontainerapps.io
  (it may be switched off; `bash scripts/demo_power.sh qa-on` in the backend repo starts it).
  Add a way to switch the base URL. Live (https://api.immerzap.com) does not have these features yet.

## Decisions already made

- Guests can browse and watch. Sign-in is asked for only to play, chat or buy.
- The server decides what is shown. Build tabs, menus and containers from `/app/layout`; keep no
  feature or country rules in the app. `403 feature_disabled` means hide that screen.
- Ask the user before making any other UX decision.
- Digital goods bought in the phone app use Apple / Google in-app purchase. Physical goods and the web
  use Stripe.

## Fix first (found by reading the code, not by running it)

1. There is no sign-in; `src/state/session.ts` sends a placeholder token. Use `/auth/signin`, Apple and
   Google, and send `Authorization: Bearer <token>`. Keep tokens in SecureStore. Handle 2FA
   (`two_factor_required`) and 401.
2. Send `X-Device-Id`, `X-Device-Name`, `X-App-Platform: ios|android`, `X-App-Store: apple|google`.
3. Stop sending `X-User-Age-Verified: 1` by default.
4. Plans are `free`, `plus`, `pro`, `vip`. The app knows `premium`/`ppv`, so paid content shows unlocked.
5. The watch API calls carry no sign-in.
6. Share links should be `/watch/{id}`, not `immerzap.com/c/...`.
7. Apple sign-in: the app is `com.immerzap.mobile`, the API expects `com.immerzap.metaself` by default.
   Tell the backend owner before testing.
8. The disk cache is shared between users; clear it on sign-out.

## Then build

- Approve a headset or TV sign-in: scan the QR or type the code (`/auth/device/pending|approve|deny`).
- Signed-in devices list and sign-out.
- Alerts: register the Expo push token with `POST /me/push-tokens` (`"platform": "expo"`).
- Headset purchase requests: an alert of type `purchase_approval` carries `url`; open it in the system
  browser. Do not take that payment inside the app.
- In-app purchases (needs a purchase library and store credentials), passes, fantasy, user games, casino,
  AI Studio, identity check with camera upload.
