import { NativeModules, Platform } from 'react-native';

const configuredApiUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
const configuredApiToken = process.env.EXPO_PUBLIC_API_TOKEN?.trim();
const API_REQUEST_TIMEOUT_MS = 10_000;

function isLoopbackHost(host: string) {
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

function isPrivateIpv4Host(host: string) {
  return (
    /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host) ||
    /^192\.168\.\d{1,3}\.\d{1,3}$/.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(host)
  );
}

function normalizeDevelopmentHost(host: string) {
  if (Platform.OS === 'android' && isLoopbackHost(host)) {
    return '10.0.2.2';
  }

  if (Platform.OS !== 'android' && isLoopbackHost(host)) {
    return '127.0.0.1';
  }

  return host;
}

function getDevelopmentApiUrl() {
  const sourceCode = NativeModules.SourceCode as { scriptURL?: string } | undefined;
  const scriptUrl = sourceCode?.scriptURL?.trim();

  if (scriptUrl) {
    try {
      const host = new URL(scriptUrl).hostname;

      if (host && (isLoopbackHost(host) || isPrivateIpv4Host(host))) {
        return `http://${normalizeDevelopmentHost(host)}:8000/api`;
      }
    } catch {
      // Fall back to platform defaults when Metro's script URL is unavailable.
    }
  }

  // No local/LAN Metro host detected (e.g. running through a tunnel) - fall
  // back to the deployed backend instead of an unreachable loopback address.
  return 'https://sell-me.codeschlacht.de/api';
}

const defaultApiUrl = __DEV__ ? getDevelopmentApiUrl() : 'https://sell-me.codeschlacht.de/api';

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
