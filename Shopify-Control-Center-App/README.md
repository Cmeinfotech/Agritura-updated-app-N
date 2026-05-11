# Shopify Control Center App (Agritura)

This is now the single backend + embedded Shopify admin app for Agritura control center data.

## What this app now handles

- Shopify OAuth install/auth (`/auth`, `/auth/callback`)
- Embedded admin UI (`/app`) for banners/offers/widgets
- Control Center management APIs (`/api/control-center/...`)
- Mobile app APIs (`/api/app/...`) including:
  - `GET /api/app/home-content`
  - `GET /api/app/push-campaigns`
  - `GET /api/app/loyalty-program`
  - `POST /api/app/sync/wishlist`
  - `POST /api/app/sync/cart`
  - `POST /api/app/loyalty/checkout`
  - `POST /api/app/loyalty/referral`
  - `GET /api/app/customer/:customerId/loyalty`

Data storage is local JSON in `data/db.json` and install tokens in `data/tokens.json`.

## 1. Create app in Shopify Dev Dashboard

1. Go to [dev.shopify.com/dashboard](https://dev.shopify.com/dashboard).
2. Create app: `Agritura Control Center`.
3. Set app as Embedded.
4. Set URLs:
   - App URL: `https://<your-domain>/app`
   - Allowed redirection URL(s): `https://<your-domain>/auth/callback`
5. Configure scopes (minimum): `read_products`.

## 2. Configure environment

```bash
cp .env.example .env
```

Fill `.env` with your real Shopify API key/secret and app URL.

## 3. Run app

```bash
npm install
npm run dev
```

## 4. Install on your Shopify store

Use install URL format:

```text
https://<your-app-domain>/auth?shop=<your-store>.myshopify.com
```

After OAuth approval, app opens at `/app` and is accessible in Shopify Admin > Apps.

## 5. Point Agritura mobile app to this backend

Set Agritura app control base URL to this app domain.

For local Android emulator:

```ts
baseUrl: 'http://10.0.2.2:3000'
```

For production:

```ts
baseUrl: 'https://<your-app-domain>'
```

## Production notes

- Move JSON storage to a proper database.
- Add App Bridge session-token verification for review-grade embedded security.
- Add GDPR webhooks before public app submission.
