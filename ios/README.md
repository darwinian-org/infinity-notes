# Oh My Beliefs — iOS shell (Tauri 2)

A thin WKWebView around the same Vite bundle the website serves. The app
ships the frontend shell (HTML/JS/CSS/fonts) inside the bundle and reads all
content — catalog, notes, covers, chat — from the live Worker API, so book
releases reach the app without an app update.

## Why the pieces are what they are

- **CORS**: the WKWebView serves the bundle from `tauri://localhost`
  (or `https://tauri.localhost` if `useHttpsScheme` is ever enabled). Those
  two origins are on the Worker's `ALLOWED_ORIGINS` in every environment;
  unknown origins remain refused. Verified live before the first app build.
- **Offline shell**: fonts are self-hosted at `packages/frontend/public/fonts`
  (OFL notices alongside), so the app's first paint needs no third party.
- **Safe areas**: the site runs with `viewport-fit=cover` and honors
  `env(safe-area-inset-*)` in the topbar, drawer, and book shell; the mobile
  chat sheet follows the visual viewport so the keyboard never covers it.
- **No OTA**: web content changes ride App Store releases only. The bundle's
  `build-commit` meta is the binding evidence for which frontend commit an
  app build wraps.

## Building and running (Simulator)

```sh
# one-time
rustup target add aarch64-apple-ios aarch64-apple-ios-sim
cd ios && npm install && npx tauri ios init

# frontend must be built first — tauri.conf.json points at packages/frontend/dist
npm run build:frontend

# run on a booted simulator
xcrun simctl boot "iPhone 16 Pro"
export PATH="$HOME/.cargo/bin:$PATH"
npx tauri ios dev
```

## Phase 2 gates (in order)

1. **Apple Developer Program enrollment** ($99/yr; organization enrollment
   needs a D-U-N-S number). Everything below keys off the team ID.
2. **Bundle ID**: reserved as `com.darwinian.ohmybeliefs` in
   `tauri.conf.json` — register it in the developer portal and align the
   Xcode project's signing team (`src-tauri/gen/apple` is generated; set the
   team via `tauri ios build` flags or Xcode).
3. **Signing + uploads**: use the `asc-*` skills in
   `~/dev/ios-dev-resources/` (`asc-signing-setup`, `asc-xcode-build`,
   `asc-testflight-orchestration`, `asc-wall-submit`).
4. **Universal links**: add the `associated-domains` entitlement for
   `ohmybeliefs.com`, and serve `/.well-known/apple-app-site-association`
   from the site (Cloudflare Pages `public/`) mapping `/books/*` to this
   app's application ID (`<TEAMID>.com.darwinian.ohmybeliefs`). The SPA
   router already resolves those paths client-side.
5. **Review readiness**: run the `appstore-review` audit from
   `~/dev/ios-dev-resources/repos/3paws-ai/mobile-ai-skills/` plus the
   release/privacy/security checklists from
   `repos/rshankras/claude-code-apple-skills/`. Privacy label: no accounts,
   no tracking, no analytics; disclose that chat text is processed by the
   server-side AI.
6. **Rights (owner action)**: App Store distribution is a new channel for
   quotation-scoped content — confirm the approved scopes cover it in the
   private rights registry before submission (see GOVERNANCE.md).

## Generated files

`src-tauri/gen/` (Xcode project), `src-tauri/target/`, and `node_modules/`
are gitignored. Regenerate icons with `npm run icon` after changing
`app-icon.svg`.
