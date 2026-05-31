# sell-me

Monorepo for a Django backend and an Expo-managed React Native frontend for building a simple home inventory.

## Repository layout

- `apps/backend` - Django API, local SQLite database, inventory item API, media uploads
- `apps/mobile` - Expo React Native app for creating and listing inventorised items

## Current product scope

The first version covers two mobile use cases:

1. Inventarise an item by taking or choosing one photo, entering its properties, and saving it.
2. List inventorised items with their `#` identifier, image, brand, color, size, category, condition, and storage information, and delete them when needed.

## Quick start

### Backend

```bash
make backend-install
cp apps/backend/.env.example apps/backend/.env
make backend-migrate
make backend-run
```

Set a shared API token in `apps/backend/.env` so every API endpoint except `/api/health/` requires authentication:

```env
DJANGO_API_TOKEN=<generate-a-long-random-token>
```

`make backend-run` starts the Django development server on `http://127.0.0.1:8000/`. Keep that terminal running while you use the app.

### Backend in Docker

```bash
cp apps/backend/.env.example apps/backend/.env
make backend-docker-build
make backend-docker-run
```

This builds the backend image from `apps/backend/Dockerfile` and starts Django on `http://127.0.0.1:8000/` through `compose.yaml`. The container runs migrations on startup and stores the SQLite database plus uploaded photos in a persistent Docker volume.

Before starting the container, set `DJANGO_API_TOKEN` in `apps/backend/.env`. The mobile app must send the same token as `EXPO_PUBLIC_API_TOKEN`.

If you change Python dependencies, rebuild with:

```bash
make backend-docker-build
```

Stop the container with:

```bash
make backend-docker-down
```

### Backup and restore

Create a backup archive of the SQLite database and uploaded media:

```bash
make backend-backup
```

This writes a timestamped archive to `backups/`. The scripts auto-detect whether they should back up the Docker volume (`sell-me_backend_data`) or the local backend files (`apps/backend/db.sqlite3` and `apps/backend/media/`).

To force one mode explicitly:

```bash
./scripts/backup-backend-data.sh --docker
./scripts/backup-backend-data.sh --local
```

Restore from an archive:

```bash
make backend-restore BACKUP=backups/sell-me-backup-YYYYmmdd-HHMMSS.tar.gz
```

You can also force the restore mode explicitly:

```bash
./scripts/restore-backend-data.sh --docker backups/sell-me-backup-YYYYmmdd-HHMMSS.tar.gz
./scripts/restore-backend-data.sh --local backups/sell-me-backup-YYYYmmdd-HHMMSS.tar.gz
```

The restore script refuses to overwrite the Docker volume while the `backend` container is still running. For local restores, it creates `.pre-restore-...` copies of the current database and media directory before replacing them.

If you need the backend reachable from other devices on your network, use:

```bash
make backend-run-lan
```

The API exposes:

- `GET /api/health/` (public)
- `GET /api/items/` (`Authorization: Bearer <DJANGO_API_TOKEN>` required)
- `POST /api/items/` (`Authorization: Bearer <DJANGO_API_TOKEN>` required)
- `POST /api/items/estimate-price/` (`Authorization: Bearer <DJANGO_API_TOKEN>` required)
- `POST /api/items/suggest/` (`Authorization: Bearer <DJANGO_API_TOKEN>` required)
- `DELETE /api/items/<id>/` (`Authorization: Bearer <DJANGO_API_TOKEN>` required)
- `GET /api/brands/` (`Authorization: Bearer <DJANGO_API_TOKEN>` required)
- `GET /api/categories/` (`Authorization: Bearer <DJANGO_API_TOKEN>` required)
- `GET /api/colors/` (`Authorization: Bearer <DJANGO_API_TOKEN>` required)
- `GET /api/sizes/` (`Authorization: Bearer <DJANGO_API_TOKEN>` required)
- `GET /api/storage-locations/` (`Authorization: Bearer <DJANGO_API_TOKEN>` required)

Uploaded item photos are stored under `apps/backend/media/` in development.

Optional AI suggestions are available for brand, color, size, category, and condition when the backend is configured with an OpenAI-compatible vision model via:

- `ITEM_SUGGESTIONS_AI_BASE_URL`
- `ITEM_SUGGESTIONS_AI_MODEL`
- `ITEM_SUGGESTIONS_AI_API_KEY`
- `ITEM_SUGGESTIONS_AI_TIMEOUT_SECONDS`

Optional eBay price estimation is available when the backend is configured with:

- `EBAY_PRICE_ESTIMATION_CLIENT_ID`
- `EBAY_PRICE_ESTIMATION_CLIENT_SECRET`
- `EBAY_PRICE_ESTIMATION_SOURCE` (`active_listings` by default, or `sold_items` if your eBay app has Marketplace Insights access)
- `EBAY_PRICE_ESTIMATION_SCOPE`
- `EBAY_PRICE_ESTIMATION_MARKETPLACE`
- `EBAY_PRICE_ESTIMATION_TIMEOUT_SECONDS`
- `EBAY_PRICE_ESTIMATION_SAMPLE_SIZE`

The mobile create-item screen can request an estimated price range from eBay using the current brand, category, size, color, and condition. By default the estimate is based on current eBay asking prices, so treat it as a guide rather than a sold-price valuation.

### Mobile

```bash
npm install
cp apps/mobile/.env.example apps/mobile/.env
npm run mobile:start
```

The Expo app is pinned to **SDK 54** and includes camera/library access for item photos.

In development, the mobile app defaults to the same machine that serves the Expo bundle on port `8000`, which lets it reach a local backend running in Docker on your development machine without hardcoding `127.0.0.1`. On Android emulators, loopback addresses are mapped to `10.0.2.2` automatically.

Set the same token in `apps/mobile/.env`:

```env
EXPO_PUBLIC_API_TOKEN=<the-same-token-as-django_api_token>
```

When running the Expo app on **iOS Simulator** with the backend hosted locally on the same machine:

1. Start the backend with either `make backend-run` or `make backend-docker-run`.
2. In another terminal, start Expo with `npm run mobile:start`.
3. Press `i` in the Expo terminal, or run `npm run mobile:ios`.
4. You can leave `EXPO_PUBLIC_API_URL` unset, or keep it set to `http://127.0.0.1:8000/api`.
5. Set `EXPO_PUBLIC_API_TOKEN` in `apps/mobile/.env` to the same value as `DJANGO_API_TOKEN` in `apps/backend/.env`.
6. Use the iOS-style bottom tabs to open **Create item**, switch to **Items** to see saved inventory entries, and open **Info** for the app description, configured API, and whether a token is configured in the app.

When running the Expo app on a **physical iOS device**, use a **stable HTTPS tunnel** as the default pattern:

1. Start the backend with `make backend-run` or `make backend-docker-run`.
2. Start a tunnel to the local backend, for example with ngrok:

   ```bash
   ngrok http 8000
   ```

3. Copy the HTTPS hostname from ngrok, for example `https://api-your-name.ngrok-free.app`.
4. Update `apps/mobile/.env`:

   ```env
   EXPO_PUBLIC_API_URL=https://api-your-name.ngrok-free.app/api
   ```

5. Set `EXPO_PUBLIC_API_TOKEN` in `apps/mobile/.env` to the same value as `DJANGO_API_TOKEN` in `apps/backend/.env`.
6. Restart the backend and Expo after changing `.env`.
7. Start Expo with `npm run mobile:start`, then open the app on the device.
8. Use the iOS-style bottom tabs to open **Create item**, optionally tap **Suggest details (AI)** after selecting a photo, optionally request an eBay price estimate, save the item, review or delete it in **Items**, and check **Info** for the current configured API.

Use a hostname you can keep stable if possible. If the tunnel URL changes, update both `.env` files again before testing.

If you also expose a browser-based client from a non-local origin, add that client origin to `DJANGO_CORS_ALLOWED_ORIGINS` and `DJANGO_CSRF_TRUSTED_ORIGINS` too.

If you do not want to use a tunnel and your phone is on the same Wi-Fi network, use the **LAN fallback** instead:

1. If you run the backend directly, start it with `make backend-run-lan`.
2. If you run the backend in Docker, keep `make backend-docker-run` running and use the host machine's LAN IP.
3. Either leave `EXPO_PUBLIC_API_URL` unset so the app uses the Expo host machine automatically, or set it explicitly to `http://<your-lan-ip>:8000/api`. If Expo is running through a tunnel or on a different network path, set `EXPO_PUBLIC_API_URL` explicitly.
4. Keep `EXPO_PUBLIC_API_TOKEN` in `apps/mobile/.env` matched to `DJANGO_API_TOKEN` in `apps/backend/.env`.
5. Restart Expo after changing `.env`.

## Inventory item fields

Each item currently stores:

- a visible identifier shown as `#<user_item_id>`
- one photo
- optional brand, chosen like a tag from existing values or added via `+`
- optional color, chosen like a tag from existing values or added via `+`
- optional size, chosen like a tag from existing values or added via `+`
- optional category, chosen like a tag from existing values or added via `+`
- optional condition (`new`, `good`, `fair`, `poor`)
- optional notes
- optional storage information, chosen from existing values or added via `+`

Only the photo is required when creating an item.

After selecting a photo, the app can optionally ask the backend for AI suggestions for brand, color, size, category, and condition. Suggested values are never auto-saved: you can review and change everything before saving the item.

The create-item screen can also request an eBay-backed price estimate after you add at least a brand or category. Estimates are shown as a range and become stale when you change brand, category, size, color, or condition afterward.

Categories behave like tags in the mobile app: you can tap an existing category chip or add a new one via `+`.

Brand, color, and size use the same picker pattern as categories.

Storage information uses the same picker pattern: tap an existing location chip or add a new one via `+`.

## Useful commands

```bash
make backend-install
make backend-migrate
make backend-run
make backend-run-lan
make backend-docker-build
make backend-docker-run
make backend-docker-down
make backend-backup
make backend-restore BACKUP=backups/...
npm run mobile:start
npm run mobile:android
npm run mobile:ios
npm run mobile:web
npm run typecheck:mobile
```
