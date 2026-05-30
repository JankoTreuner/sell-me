const configuredApiUrl = process.env.EXPO_PUBLIC_API_URL?.trim();

export const API_BASE_URL = (configuredApiUrl || 'http://127.0.0.1:8000/api').replace(
  /\/$/,
  '',
);

export const HEALTHCHECK_URL = `${API_BASE_URL}/health/`;
export const ITEMS_URL = `${API_BASE_URL}/items/`;
export const CATEGORIES_URL = `${API_BASE_URL}/categories/`;
export const STORAGE_LOCATIONS_URL = `${API_BASE_URL}/storage-locations/`;
