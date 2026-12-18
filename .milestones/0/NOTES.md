# Milestone 0: project setup

## What was built

- App shell: header, home screen with the three modules, privacy note, footer.
- Tooling: ESLint (flat config), Prettier, TypeScript strict mode, Vitest with
  jsdom and Testing Library, GitHub Actions CI (lint, typecheck, test, build).
- Vite config with COOP/COEP headers on dev and preview servers.
- `npm run dev:phone`: HTTPS dev server reachable from your phone (self-signed
  certificate), because phones only allow WebCodecs, the share sheet and
  SharedArrayBuffer on secure pages.
- Fonts are bundled from npm, so the app makes no external requests.

## Try it

```bash
npm ci
npm run dev
```

## Known limits

- Only the home screen exists; the module cards are not clickable yet.
