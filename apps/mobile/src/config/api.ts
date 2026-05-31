const configuredApiUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
const configuredApiToken = process.env.EXPO_PUBLIC_API_TOKEN?.trim();
const defaultApiUrl = __DEV__ ? 'http://127.0.0.1:8000/api' : 'https://sell-me.codeschlacht.de/api';
const API_REQUEST_TIMEOUT_MS = 10_000;

export const API_BASE_URL = (configuredApiUrl || defaultApiUrl).replace(
  /\/$/,
  '',
);
export const API_AUTH_TOKEN = configuredApiToken || '';

export const HEALTHCHECK_URL = `${API_BASE_URL}/health/`;
export const ITEMS_URL = `${API_BASE_URL}/items/`;
export const ITEM_PRICE_ESTIMATION_URL = `${ITEMS_URL}estimate-price/`;
export const ITEM_SUGGESTIONS_URL = `${ITEMS_URL}suggest/`;
export const BRANDS_URL = `${API_BASE_URL}/brands/`;
export const CATEGORIES_URL = `${API_BASE_URL}/categories/`;
export const COLORS_URL = `${API_BASE_URL}/colors/`;
export const SIZES_URL = `${API_BASE_URL}/sizes/`;
export const STORAGE_LOCATIONS_URL = `${API_BASE_URL}/storage-locations/`;

export function getApiRequestInit(init: RequestInit = {}): RequestInit {
  const headers = new Headers(init.headers);

  if (API_AUTH_TOKEN) {
    headers.set('Authorization', `Bearer ${API_AUTH_TOKEN}`);
  }

  return {
    ...init,
    headers,
  };
}

export async function fetchApi(input: string, init: RequestInit = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort();
  }, API_REQUEST_TIMEOUT_MS);

  try {
    return await fetch(input, {
      ...getApiRequestInit(init),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}
