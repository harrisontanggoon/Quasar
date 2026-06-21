# Quasar Backend

Express backend for the Quasar site: real user accounts, cookie/JWT auth,
Stripe checkout, and plan-gated downloads. Uses Node's built-in SQLite
(`node:sqlite`) — no database server to install.

## Run

```bash
cd server
npm install
npm start          # http://localhost:8123  (serves ../Website and the API)
```

The server serves the frontend (`../Website/quasarindex.html`) **and** the API
from the same origin, so no CORS setup is needed.

By default it runs in **mock payment mode**: with no Stripe keys, clicking a
"Buy" button completes the purchase instantly and unlocks downloads, so you can
test the whole signup → purchase → download flow locally.

## API

| Method | Route                          | Purpose                                  |
|--------|--------------------------------|------------------------------------------|
| POST   | `/api/auth/register`           | Create account `{username,email,password}` |
| POST   | `/api/auth/login`              | Log in `{email,password}`                |
| POST   | `/api/auth/logout`             | Clear session                            |
| GET    | `/api/auth/me`                 | Current user (401 if logged out)         |
| POST   | `/api/checkout`                | Start checkout `{plan:"monthly"\|"lifetime"}` |
| POST   | `/api/stripe/webhook`          | Stripe webhook (activates plan, live mode) |
| GET    | `/api/download/:item`          | Plan-gated file (`main`/`injector`/`config`) |

Auth is a signed JWT in an `httpOnly` cookie. Passwords are hashed with bcrypt.

## Going live with Stripe

1. `cp .env.example .env` and set `JWT_SECRET`.
2. In the Stripe dashboard create products/prices for the monthly and lifetime
   plans; put their `price_...` IDs in `STRIPE_PRICE_MONTHLY` / `STRIPE_PRICE_LIFETIME`.
3. Set `STRIPE_SECRET_KEY` (this switches off mock mode).
4. Point a webhook at `POST /api/stripe/webhook` for the
   `checkout.session.completed` event and set `STRIPE_WEBHOOK_SECRET`.
   Locally: `stripe listen --forward-to localhost:8123/api/stripe/webhook`.

## Downloads

Real files are served from `server/downloads/` (placeholders are committed).
Replace them with your actual builds, keeping these names:

- `quasar-client-1.21.11.zip`
- `quasar-injector.zip`
- `config-pack-ghost.zip`

(or edit the `CATALOG` map in `server.js`).
