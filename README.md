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

`make backend-run` starts the Django development server on `http://127.0.0.1:8000/`. Keep that terminal running while you use the app.

### Backend in Docker

```bash
cp apps/backend/.env.example apps/backend/.env
make backend-docker-build
make backend-docker-run
```

This builds the backend image from `apps/backend/Dockerfile` and starts Django on `http://127.0.0.1:8000/` through `compose.yaml`. The container runs migrations on startup and stores the SQLite database plus uploaded photos in a persistent Docker volume.

If you change Python dependencies, rebuild with:

```bash
make backend-docker-build
```

Stop the container with:

```bash
make backend-docker-down
```

If you need the backend reachable from other devices on your network, use:

```bash
make backend-run-lan
```

The API exposes:

- `GET /api/health/`
- `GET /api/items/`
- `POST /api/items/`
- `POST /api/items/suggest/`
- `DELETE /api/items/<id>/`
- `GET /api/brands/`
- `GET /api/categories/`
- `GET /api/colors/`
- `GET /api/sizes/`
- `GET /api/storage-locations/`

Uploaded item photos are stored under `apps/backend/media/` in development.

Optional AI suggestions are available for brand, color, size, category, and condition when the backend is configured with an OpenAI-compatible vision model via:

- `ITEM_SUGGESTIONS_AI_BASE_URL`
- `ITEM_SUGGESTIONS_AI_MODEL`
- `ITEM_SUGGESTIONS_AI_API_KEY`
- `ITEM_SUGGESTIONS_AI_TIMEOUT_SECONDS`

### Mobile

```bash
npm install
cp apps/mobile/.env.example apps/mobile/.env
npm run mobile:start
```

The Expo app is pinned to **SDK 54** and includes camera/library access for item photos.

By default the mobile app targets `http://127.0.0.1:8000/api`.

When running the Expo app on **iOS Simulator** with the backend hosted locally on the same machine:

1. Start the backend with either `make backend-run` or `make backend-docker-run`.
2. In another terminal, start Expo with `npm run mobile:start`.
3. Press `i` in the Expo terminal, or run `npm run mobile:ios`.
4. Leave `EXPO_PUBLIC_API_URL` in `apps/mobile/.env` set to `http://127.0.0.1:8000/api`.
5. Use the iOS-style bottom tabs to open **Create item**, switch to **Items** to see saved inventory entries, and open **Info** for the app description and configured API.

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

5. Restart the backend and Expo after changing `.env`.
6. Start Expo with `npm run mobile:start`, then open the app on the device.
7. Use the iOS-style bottom tabs to open **Create item**, optionally tap **Suggest details (AI)** after selecting a photo, save the item, review or delete it in **Items**, and check **Info** for the current configured API.

Use a hostname you can keep stable if possible. If the tunnel URL changes, update both `.env` files again before testing.

If you also expose a browser-based client from a non-local origin, add that client origin to `DJANGO_CORS_ALLOWED_ORIGINS` and `DJANGO_CSRF_TRUSTED_ORIGINS` too.

If you do not want to use a tunnel and your phone is on the same Wi-Fi network, use the **LAN fallback** instead:

1. If you run the backend directly, start it with `make backend-run-lan`.
2. If you run the backend in Docker, keep `make backend-docker-run` running and use the host machine's LAN IP.
3. Set `EXPO_PUBLIC_API_URL` in `apps/mobile/.env` to `http://<your-lan-ip>:8000/api`.
4. Restart Expo after changing `.env`.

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
npm run mobile:start
npm run mobile:android
npm run mobile:ios
npm run mobile:web
npm run typecheck:mobile
```
