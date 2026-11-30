
import { API_BASE_URL } from "../config/env";

export { API_BASE_URL };

function createRequestHeaders(options = {}) {
  const headers = {
    Accept: "application/json",
    ...options.headers,
  };

  if (
    options.body &&
    typeof options.body === "string"
  ) {
    headers["Content-Type"] ??= "application/json";
  }

  const token = sessionStorage.getItem("token");

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return headers;
}

function dispatchUnauthorized(endpoint, status) {
  if (
    status === 401 &&
    !endpoint.startsWith("/api/auth/")
  ) {
    window.dispatchEvent(
      new Event("auth:unauthorized")
    );
  }
}

async function createHttpError(response) {
  const data = await response.json().catch(() => null);

  const error = new Error(
    data?.error?.message ||
      "Something went wrong."
  );

  error.status = response.status;
  error.code = data?.error?.code;

  return error;
}

export async function apiFetch(endpoint, options = {}) {
  const response = await fetch(
    `${API_BASE_URL}${endpoint}`,
    {
      ...options,
      headers: createRequestHeaders(options),
    }
  );

  dispatchUnauthorized(endpoint, response.status);

  if (!response.ok) {
    throw await createHttpError(response);
  }

  return response;
}

export async function apiRequest(endpoint, options = {}) {
  const response = await apiFetch(endpoint, options);

  return response.json().catch(() => null);
}
