
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

describe("Frontend environment configuration", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("loads and normalizes the API and Socket.IO URLs", async () => {
    vi.stubEnv(
      "VITE_API_URL",
      "https://api.devconnect.example/"
    );

    vi.stubEnv(
      "VITE_SOCKET_URL",
      "https://socket.devconnect.example/"
    );

    const {
      API_BASE_URL,
      SOCKET_URL,
    } = await import("../config/env");

    expect(API_BASE_URL).toBe(
      "https://api.devconnect.example"
    );

    expect(SOCKET_URL).toBe(
      "https://socket.devconnect.example"
    );
  });

  it("uses the API URL when the Socket.IO URL is not configured", async () => {
    vi.stubEnv(
      "VITE_API_URL",
      "http://localhost:4000/"
    );

    vi.stubEnv("VITE_SOCKET_URL", "");

    const {
      API_BASE_URL,
      SOCKET_URL,
    } = await import("../config/env");

    expect(API_BASE_URL).toBe(
      "http://localhost:4000"
    );

    expect(SOCKET_URL).toBe(
      "http://localhost:4000"
    );
  });

  it("throws an error when the API URL is missing", async () => {
    vi.stubEnv("VITE_API_URL", "");

    vi.stubEnv("VITE_SOCKET_URL", "");

    await expect(
      import("../config/env")
    ).rejects.toThrow(
      "VITE_API_URL is missing. Configure your frontend environment variables."
    );
  });

  it("removes multiple trailing slashes", async () => {
    vi.stubEnv(
      "VITE_API_URL",
      "https://api.devconnect.example///"
    );

    vi.stubEnv(
      "VITE_SOCKET_URL",
      "https://socket.devconnect.example///"
    );

    const {
      API_BASE_URL,
      SOCKET_URL,
    } = await import("../config/env");

    expect(API_BASE_URL).toBe(
      "https://api.devconnect.example"
    );

    expect(SOCKET_URL).toBe(
      "https://socket.devconnect.example"
    );
  });
});
