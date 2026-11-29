
const configuredApiUrl =
  import.meta.env.VITE_API_URL?.trim();

const configuredSocketUrl =
  import.meta.env.VITE_SOCKET_URL?.trim();

if (!configuredApiUrl) {
  throw new Error(
    "VITE_API_URL is missing. Configure your frontend environment variables."
  );
}

function normalizeBaseUrl(url) {
  return url.replace(/\/+$/, "");
}

export const API_BASE_URL =
  normalizeBaseUrl(configuredApiUrl);

export const SOCKET_URL = normalizeBaseUrl(
  configuredSocketUrl || configuredApiUrl
);
