const configuredApiUrl = process.env.EXPO_PUBLIC_API_URL?.trim();

export const API_BASE_URL = (configuredApiUrl || 'http://127.0.0.1:8000/api').replace(
  /\/$/,
  '',
);

export const HEALTHCHECK_URL = `${API_BASE_URL}/health/`;
export const ITEMS_URL = `${API_BASE_URL}/items/`;
export const ITEM_SUGGESTIONS_URL = `${ITEMS_URL}suggest/`;
export const BRANDS_URL = `${API_BASE_URL}/brands/`;
export const CATEGORIES_URL = `${API_BASE_URL}/categories/`;
export const COLORS_URL = `${API_BASE_URL}/colors/`;
export const SIZES_URL = `${API_BASE_URL}/sizes/`;
export const STORAGE_LOCATIONS_URL = `${API_BASE_URL}/storage-locations/`;
