# VeriTrace Driver Mobile PWA

The phone application for drivers and dock staff: taking goods over, recording checkpoints, watching the cargo
temperature on the way, and receiving goods at the dock.

Documentation of the whole platform lives in [veritrace](https://github.com/veritrace-platform/veritrace); the screens
of this application are specified in
[driver-mobile-pwa.md](https://github.com/veritrace-platform/veritrace/blob/main/docs/frontend/driver-mobile-pwa.md).

## What it does

| Route under `/[locale]` | Content |
| --- | --- |
| `/` | The driver's shipments, with open early warnings |
| `/shipments/[id]` | Goods, facilities, live temperature with the forecast line, warnings and breaches |
| `/shipments/[id]/pickup` | Pickup: SSCC scan, one-time code from the warehouse, GPS position |
| `/shipments/[id]/checkpoint` | Checkpoint: SSCC scan, GLN scan, GPS position |
| `/receive` | Dock receiving: SSCC scan, breaches and estimated shelf life of the goods, confirmation |
| `/alerts` | Early warnings, breaches, and recalls |
| `/settings` | Account, language, camera and GPS permissions, sign-out |

- An early warning, a breach, or a recall raises a banner on every screen, with sound and vibration.
- Without a connection the last data stays readable, and commands are disabled until the phone is online again.
- The interface is complete in Vietnamese (default) and English.

## Tech stack

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 with Radix primitives, TanStack Query,
`openapi-typescript` and `openapi-fetch`, Zod, next-intl, iron-session, Serwist, Biome, Vitest, and Playwright.

## Getting started

Requirements: Node.js 24 (`.nvmrc`), pnpm through Corepack, and a running backend. In
[platform-infrastructure](https://github.com/veritrace-platform/platform-infrastructure), `make up-apps` starts the
backend and `make seed` creates demonstration data.

```bash
pnpm install
cp .env.example .env.local   # set SESSION_SECRET: openssl rand -base64 32
pnpm dev                     # port 3002
```

Open <http://localhost:8002>. That is the gateway, which puts the application, the API, and the notification socket on
one origin.

Phones allow the camera and GPS only over HTTPS. `make tunnel TUNNEL_TARGET=http://gateway:8002` in
platform-infrastructure gives a temporary HTTPS address for a real phone.

| Variable | Purpose |
| --- | --- |
| `API_BASE_URL` | Gateway address for calls made by the Next.js server |
| `SESSION_SECRET` | Encrypts the session cookie; at least 32 random bytes |
| `NEXT_PUBLIC_WS_URL` | Optional; the notification socket when it is not on the same origin |
| `NEXT_PUBLIC_DASHBOARD_URL` | Optional; where roles without a mobile workflow are sent |

## Scripts

| Command | Purpose |
| --- | --- |
| `pnpm dev`, `pnpm build`, `pnpm start` | Development server, production build, and serving that build |
| `pnpm lint`, `pnpm typecheck` | Biome and the TypeScript compiler |
| `pnpm test` | Unit tests |
| `pnpm test:e2e` | Browser tests on the production build; run `pnpm build` first |

## Structure

```text
src/
  app/[locale]/   Routes
  app/bff/        Session endpoints: they keep the refresh token in an encrypted, HttpOnly cookie
  app/sw.ts       Service worker
  components/     App shell, banners, scanner, GPS step, shared UI
  features/       Cold chain: chart, forecasts, shelf life
  lib/            API client, session, camera and GPS, GS1 checks, offline cache, notification socket
  messages/       Translations: vi.json, en.json
tests/            Unit tests
e2e/              Browser tests with a stand-in gateway and a fake API; they need no backend
```

## Conventions

- Types come from the OpenAPI documents. Do not write API types by hand.
- Every text goes into both catalogs; `tests/messages.test.ts` fails when they differ.
- Ask for the camera and GPS only when a step needs them, and always offer manual entry.
- CI runs lint, types, unit tests, the production build, and the browser tests on every pull request.

## Related application

Everyone else works in the [enterprise-dashboard](https://github.com/veritrace-platform/enterprise-dashboard).
