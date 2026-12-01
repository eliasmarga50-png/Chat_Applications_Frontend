import { apiRequest, API_BASE_URL } from "./api";

export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

export const ACCEPTED_AVATAR_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
];

export const ACCEPTED_AVATAR_EXTENSIONS = ".jpg,.jpeg,.png,.webp,.gif";

const EXTENSION_MIME_MAP = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

export function getAvatarMimeType(file) {
  if (!(file instanceof File)) {
    return null;
  }

  if (ACCEPTED_AVATAR_TYPES.includes(file.type)) {
    return file.type;
  }

  const ext = file.name.split(".").pop()?.toLowerCase();
  return EXTENSION_MIME_MAP[ext] ?? null;
}

export function validateAvatarFile(file) {
  if (!(file instanceof File)) {
    return "Please select a valid image file.";
  }

  if (file.size === 0) {
    return "Empty files cannot be uploaded.";
  }

  if (file.size > MAX_AVATAR_BYTES) {
    return "Avatar image must be 5 MB or smaller.";
  }

  if (!getAvatarMimeType(file)) {
    return "Unsupported image format. Use JPEG, PNG, WebP, or GIF.";
  }

  return "";
}

export function resolveAvatarUrl(avatarUrl) {
  if (!avatarUrl || typeof avatarUrl !== "string") {
    return "";
  }

  if (
    avatarUrl.startsWith("http://") ||
    avatarUrl.startsWith("https://") ||
    avatarUrl.startsWith("data:") ||
    avatarUrl.startsWith("blob:")
  ) {
    return avatarUrl;
  }

  const normalizedPath = avatarUrl.startsWith("/")
    ? avatarUrl
    : `/${avatarUrl}`;

  return `${API_BASE_URL}${normalizedPath}`;
}

export function getMyProfile({ signal } = {}) {
  return apiRequest("/api/users/me", { signal });
}

export function updateMyProfile(profileData) {
  return apiRequest("/api/users/me", {
    method: "PATCH",
    body: JSON.stringify(profileData),
  });
}

export function deleteAvatar() {
  return apiRequest("/api/users/me/avatar", {
    method: "DELETE",
  });
}

export function getPublicProfile(username, { signal } = {}) {
  return apiRequest(
    `/api/users/${encodeURIComponent(username)}`,
    { signal }
  );
}

export function uploadAvatar(
  file,
  { signal, onProgress } = {}
) {
  const validationError = validateAvatarFile(file);
  if (validationError) {
    return Promise.reject(new Error(validationError));
  }

  if (signal?.aborted) {
    return Promise.reject(
      new DOMException("Upload cancelled.", "AbortError")
    );
  }

  const mimeType = getAvatarMimeType(file);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;

    function cleanup() {
      signal?.removeEventListener("abort", handleAbort);
    }

    function fail(error) {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    }

    function handleAbort() {
      xhr.abort();
    }

    xhr.open("POST", `${API_BASE_URL}/api/users/me/avatar`);
    xhr.setRequestHeader("Accept", "application/json");
    xhr.setRequestHeader("Content-Type", mimeType);

    const token = sessionStorage.getItem("token");
    if (token) {
      xhr.setRequestHeader(
        "Authorization",
        `Bearer ${token}`
      );
    }

    xhr.upload.addEventListener("progress", (event) => {
      if (!event.lengthComputable) return;
      onProgress?.({
        percentage: Math.round(
          (event.loaded / event.total) * 100
        ),
        loaded: event.loaded,
        total: event.total,
      });
    });

    xhr.addEventListener("load", () => {
      if (settled) return;

      let data;
      try {
        data = JSON.parse(xhr.responseText || "null");
      } catch {
        data = null;
      }

      if (xhr.status === 401) {
        window.dispatchEvent(new Event("auth:unauthorized"));
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        settled = true;
        cleanup();
        resolve(data);
        return;
      }

      const error = new Error(
        data?.error?.message || "Avatar upload failed."
      );
      error.status = xhr.status;
      error.code = data?.error?.code;
      fail(error);
    });

    xhr.addEventListener("error", () => {
      fail(new Error("Network error while uploading avatar."));
    });

    xhr.addEventListener("abort", () => {
      fail(
        new DOMException("Upload cancelled.", "AbortError")
      );
    });

    signal?.addEventListener("abort", handleAbort, {
      once: true,
    });

    xhr.send(file);
  });
}
