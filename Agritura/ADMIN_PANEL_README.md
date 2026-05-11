# Agritura App Admin Panel + App Integration

This project now includes a local admin backend + web dashboard to manage app-only features that Shopify does not cover directly.

## What You Can Manage

- Home dynamic content
  - Multiple banners
  - Multiple offers
  - Different widget shapes (`wide`, `square`, `pill`)
- Customer snapshots from app
  - Wishlist items
  - Cart lines + subtotal
- Push campaigns
  - Offers
  - Discounts
  - Events
  - Wishlist item offers
- Loyalty and referral program
  - Points earned on checkout
  - Referral bonus points
  - Redeem thresholds/rates

## Folder Structure

- `admin-server/` → Express API + JSON datastore
- `admin/` → Web dashboard UI (served by backend)
- App integration client: `src/api/appControlClient.ts`

## Run Locally

1. Start admin backend:

```bash
npm run admin:server
```

2. Open dashboard in browser:

- `http://localhost:4000/admin`

3. Run app:

```bash
npx react-native run-android
```

## Mobile App Integration

- Home screen pulls dynamic banners/offers/widgets from:
  - `GET /api/app/home-content`
- Wishlist/cart snapshots sync automatically:
  - `POST /api/app/sync/wishlist`
  - `POST /api/app/sync/cart`
- Loyalty points awarded after successful checkout completion:
  - `POST /api/app/loyalty/checkout`

## Shopify App (Embedded Admin) Integration

Use these endpoints from the Shopify app you already created so banner/offer/widget management is directly available inside Shopify Admin.

Authentication:

- Set `SHOPIFY_APP_CONTROL_CENTER_TOKEN` in `admin-server/.env`
- Send either:
  - `Authorization: Bearer <SHOPIFY_APP_CONTROL_CENTER_TOKEN>`
  - or `x-agritura-control-center-token: <SHOPIFY_APP_CONTROL_CENTER_TOKEN>`

Endpoints:

- `GET /api/shopify-app/control-center`
  - Returns full `homeContent` (`banners`, `offers`, `widgets`)
- `PUT /api/shopify-app/control-center`
  - Replace one or more sections in one request
  - Body can include: `banners`, `offers`, `widgets`
- `POST /api/shopify-app/control-center/:section`
  - Add one item in `banners`, `offers`, or `widgets`
- `PUT /api/shopify-app/control-center/:section/:id`
  - Update one item by id
- `DELETE /api/shopify-app/control-center/:section/:id`
  - Delete one item by id

Example section values:

- `banners`
- `offers`
- `widgets`

## Deploy Later on Cloud

Yes. You can host later.

Minimum requirements:

- Host `admin-server` on cloud VM/container/PaaS
- Put data store on managed DB (Postgres/Mongo recommended for production)
- Set app base URL in `src/config/appControlConfig.ts`
- Add auth + role protection to `/admin`
- Add notification provider integration (FCM/APNs) in backend for real push delivery

## Important Note

Current storage is JSON file (`admin-server/data/db.json`) for fast local setup.
For production, move to proper DB + secure admin auth + audit logging.
