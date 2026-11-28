
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

vi.mock("../services/api", () => ({
  apiRequest: vi.fn(),
  API_BASE_URL: "http://localhost:4000",
}));

import { apiRequest } from "../services/api";

import {
  ACCEPTED_FILE_EXTENSIONS,
  MAX_UPLOAD_BYTES,
  getUploadMimeType,
  validateUploadFile,
  uploadFile,
  listUploads,
  downloadUpload,
  deleteUpload,
  executeCode,
} from "../services/developerService";

function createMockXHR() {
  const listeners = new Map();
  const progressListeners = new Map();

  const xhr = {
    status: 0,
    responseText: "",
    headers: {},
    method: null,
    url: null,
    body: null,
    aborted: false,

    upload: {
      addEventListener: vi.fn((event, callback) => {
        progressListeners.set(event, callback);
      }),

      trigger(event, properties = {}) {
        progressListeners.get(event)?.({
          lengthComputable: true,
          loaded: 0,
          total: 0,
          ...properties,
        });
      },
    },

    open: vi.fn((method, url) => {
      xhr.method = method;
      xhr.url = url;
    }),

    setRequestHeader: vi.fn((name, value) => {
      xhr.headers[name] = value;
    }),

    addEventListener: vi.fn((event, callback) => {
      listeners.set(event, callback);
    }),

    send: vi.fn((body) => {
      xhr.body = body;
    }),

    abort: vi.fn(() => {
      xhr.aborted = true;
      xhr.trigger("abort");
    }),

    trigger(event) {
      listeners.get(event)?.();
    },

    listeners,
  };

  return xhr;
}

function createFile(
  name = "example.js",
  content = "console.log('Hello');",
  type = "text/javascript"
) {
  return new File([content], name, { type });
}

describe("Developer service", () => {
  let xhr;

  
beforeEach(() => {
  vi.clearAllMocks();

  sessionStorage.clear();

  xhr = createMockXHR();

  vi.stubGlobal(
    "XMLHttpRequest",
    vi.fn(function MockXMLHttpRequest() {
      return xhr;
    })
  );
});


  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe("File validation", () => {
    it("returns the correct MIME type for JavaScript files", () => {
      expect(getUploadMimeType(createFile("app.js"))).toBe(
        "text/javascript"
      );
    });

    it("supports the configured file extensions", () => {
      expect(ACCEPTED_FILE_EXTENSIONS).toContain(".js");
      expect(ACCEPTED_FILE_EXTENSIONS).toContain(".py");
      expect(ACCEPTED_FILE_EXTENSIONS).toContain(".java");
      expect(ACCEPTED_FILE_EXTENSIONS).toContain(".json");
      expect(ACCEPTED_FILE_EXTENSIONS).toContain(".txt");
    });

    it("rejects unsupported file extensions", () => {
      expect(
        validateUploadFile(createFile("image.png"))
      ).toContain("Unsupported file type");
    });

    it("rejects empty files", () => {
      expect(
        validateUploadFile(createFile("empty.js", ""))
      ).toBe("Empty files cannot be uploaded.");
    });

    it("rejects files larger than 100 MB", () => {
      const largeFile = {
        name: "large.js",
        size: MAX_UPLOAD_BYTES + 1,
      };

      expect(validateUploadFile(largeFile)).toBe(
        "Please select a valid file."
      );
    });

    it("rejects files that exceed the maximum size", () => {
      const largeFile = new File(
        [new Uint8Array(MAX_UPLOAD_BYTES + 1)],
        "large.js",
        { type: "text/javascript" }
      );

      expect(validateUploadFile(largeFile)).toBe(
        "The maximum file size is 100 MB."
      );
    });

    it("accepts a valid JavaScript file", () => {
      expect(validateUploadFile(createFile())).toBe("");
    });
  });

  describe("File upload", () => {
    it("uploads the original file bytes with the correct headers", async () => {
      sessionStorage.setItem("token", "valid-jwt");

      const file = createFile();

      const promise = uploadFile(file);

      expect(xhr.open).toHaveBeenCalledWith(
        "POST",
        "http://localhost:4000/api/uploads"
      );

      expect(xhr.headers).toMatchObject({
        Accept: "application/json",
        "Content-Type": "text/javascript",
        "X-File-Name": "example.js",
        Authorization: "Bearer valid-jwt",
      });

      expect(xhr.body).toBe(file);

      xhr.status = 201;
      xhr.responseText = JSON.stringify({
        message: "Upload completed",
        upload: {
          id: "upload-123",
          originalName: "example.js",
        },
      });

      xhr.trigger("load");

      await expect(promise).resolves.toMatchObject({
        upload: {
          id: "upload-123",
          originalName: "example.js",
        },
      });
    });

    it("does not upload an unsupported file", async () => {
      const promise = uploadFile(createFile("image.png"));

      await expect(promise).rejects.toThrow(
        "Unsupported file type"
      );

      expect(xhr.send).not.toHaveBeenCalled();
    });

    it("does not upload when the abort signal is already aborted", async () => {
      const controller = new AbortController();
      controller.abort();

      const promise = uploadFile(createFile(), {
        signal: controller.signal,
      });

      await expect(promise).rejects.toHaveProperty(
        "name",
        "AbortError"
      );

      expect(xhr.send).not.toHaveBeenCalled();
    });

    it("reports upload progress", async () => {
      const onProgress = vi.fn();

      const promise = uploadFile(createFile(), {
        onProgress,
      });

      xhr.upload.trigger("progress", {
        loaded: 50,
        total: 100,
      });

      expect(onProgress).toHaveBeenCalledWith({
        percentage: 50,
        loaded: 50,
        total: 100,
      });

      xhr.status = 201;
      xhr.responseText = JSON.stringify({
        upload: { id: "upload-123" },
      });

      xhr.trigger("load");

      await promise;
    });

    it("rejects when the server returns an upload error", async () => {
      const promise = uploadFile(createFile());

      xhr.status = 413;
      xhr.responseText = JSON.stringify({
        error: {
          message: "Upload exceeds the 100 MB limit",
          code: "UPLOAD_TOO_LARGE",
        },
      });

      xhr.trigger("load");

      await expect(promise).rejects.toMatchObject({
        status: 413,
        code: "UPLOAD_TOO_LARGE",
        message: "Upload exceeds the 100 MB limit",
      });
    });

    it("dispatches auth:unauthorized when upload authentication expires", async () => {
      const dispatchSpy = vi.spyOn(
        window,
        "dispatchEvent"
      );

      const promise = uploadFile(createFile());

      xhr.status = 401;
      xhr.responseText = JSON.stringify({
        error: {
          message: "Unauthorized",
        },
      });

      xhr.trigger("load");

      await expect(promise).rejects.toMatchObject({
        status: 401,
      });

      expect(dispatchSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "auth:unauthorized",
        })
      );
    });

    it("handles network errors during upload", async () => {
      const promise = uploadFile(createFile());

      xhr.trigger("error");

      await expect(promise).rejects.toThrow(
        "Network error. Check your connection and try again."
      );
    });

    it("handles upload cancellation", async () => {
      const controller = new AbortController();

      const promise = uploadFile(createFile(), {
        signal: controller.signal,
      });

      controller.abort();

      await expect(promise).rejects.toHaveProperty(
        "name",
        "AbortError"
      );

      expect(xhr.abort).toHaveBeenCalledOnce();
    });

    it("handles upload timeouts", async () => {
      const promise = uploadFile(createFile());

      xhr.trigger("timeout");

      await expect(promise).rejects.toThrow(
        "The upload timed out. Please try again."
      );
    });
  });

  describe("Upload history", () => {
    it("loads uploads with pagination parameters", async () => {
      apiRequest.mockResolvedValue({
        uploads: [],
        pagination: {
          page: 2,
          limit: 5,
          total: 10,
          totalPages: 2,
        },
      });

      const controller = new AbortController();

      await listUploads({
        page: 2,
        limit: 5,
        signal: controller.signal,
      });

      expect(apiRequest).toHaveBeenCalledWith(
        "/api/uploads?page=2&limit=5",
        {
          method: "GET",
          signal: controller.signal,
        }
      );
    });

    it("uses default pagination values", async () => {
      apiRequest.mockResolvedValue({
        uploads: [],
        pagination: {},
      });

      await listUploads();

      expect(apiRequest).toHaveBeenCalledWith(
        "/api/uploads?page=1&limit=10",
        {
          method: "GET",
          signal: undefined,
        }
      );
    });
  });

  describe("File downloads", () => {
    it("downloads a file and triggers a browser download", async () => {
      const blob = new Blob(["console.log('test');"]);

      const createObjectURL = vi.fn(() => "blob:test-file");
      const revokeObjectURL = vi.fn();

      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: {
          get: vi.fn(() =>
            'attachment; filename="example.js"'
          ),
        },
        blob: vi.fn().mockResolvedValue(blob),
      }));

      vi.stubGlobal("URL", {
        ...URL,
        createObjectURL,
        revokeObjectURL,
      });

      sessionStorage.setItem("token", "valid-jwt");

      const clickSpy = vi.spyOn(
        HTMLAnchorElement.prototype,
        "click"
      ).mockImplementation(() => {});

      await downloadUpload({
        id: "upload-123",
        originalName: "example.js",
      });

      expect(fetch).toHaveBeenCalledWith(
        "http://localhost:4000/api/uploads/upload-123/content",
        expect.objectContaining({
          method: "GET",
          headers: {
            Accept: "*/*",
            Authorization: "Bearer valid-jwt",
          },
        })
      );

      expect(createObjectURL).toHaveBeenCalledWith(blob);
      expect(clickSpy).toHaveBeenCalledOnce();
    });

    it("uses the original filename when the response has no filename header", async () => {
      const blob = new Blob(["file content"]);

      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: {
          get: vi.fn(() => null),
        },
        blob: vi.fn().mockResolvedValue(blob),
      }));

      const createObjectURL = vi.fn(() => "blob:test-file");

      vi.stubGlobal("URL", {
        ...URL,
        createObjectURL,
        revokeObjectURL: vi.fn(),
      });

      const clickSpy = vi.spyOn(
        HTMLAnchorElement.prototype,
        "click"
      ).mockImplementation(() => {});

      await downloadUpload({
        id: "upload-123",
        originalName: "fallback.js",
      });

      expect(clickSpy).toHaveBeenCalledOnce();
    });

    it("reports download errors", async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        json: vi.fn().mockResolvedValue({
          error: {
            message: "Upload not found",
            code: "UPLOAD_NOT_FOUND",
          },
        }),
      }));

      await expect(
        downloadUpload({
          id: "missing-upload",
          originalName: "missing.js",
        })
      ).rejects.toMatchObject({
        status: 404,
        code: "UPLOAD_NOT_FOUND",
        message: "Upload not found",
      });
    });

    it("dispatches auth:unauthorized when download authentication expires", async () => {
      const dispatchSpy = vi.spyOn(
        window,
        "dispatchEvent"
      );

      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: vi.fn().mockResolvedValue({
          error: {
            message: "Unauthorized",
          },
        }),
      }));

      await expect(
        downloadUpload({
          id: "upload-123",
          originalName: "example.js",
        })
      ).rejects.toMatchObject({
        status: 401,
      });

      expect(dispatchSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "auth:unauthorized",
        })
      );
    });
  });

  describe("File deletion", () => {
    it("deletes an upload by ID", async () => {
      apiRequest.mockResolvedValue({
        message: "Upload deleted successfully",
      });

      await deleteUpload("upload-123");

      expect(apiRequest).toHaveBeenCalledWith(
        "/api/uploads/upload-123",
        {
          method: "DELETE",
        }
      );
    });

    it("encodes upload IDs before deletion", async () => {
      apiRequest.mockResolvedValue({});

      await deleteUpload("upload/id");

      expect(apiRequest).toHaveBeenCalledWith(
        "/api/uploads/upload%2Fid",
        {
          method: "DELETE",
        }
      );
    });
  });

  describe("JavaScript execution", () => {
    it("sends JavaScript code to the execution endpoint", async () => {
      apiRequest.mockResolvedValue({
        status: "ok",
        stdout: "Hello, developer!",
        stderr: "",
        error: null,
        truncated: false,
        durationMs: 25,
      });

      const code = 'console.log("Hello, developer!");';

      const result = await executeCode(code);

      expect(apiRequest).toHaveBeenCalledWith(
        "/api/execute",
        {
          method: "POST",
          body: JSON.stringify({
            code,
            language: "javascript",
          }),
          signal: undefined,
        }
      );

      expect(result.status).toBe("ok");
      expect(result.stdout).toBe("Hello, developer!");
    });

    it("passes an abort signal to the execution request", async () => {
      apiRequest.mockResolvedValue({
        status: "ok",
        stdout: "",
      });

      const controller = new AbortController();

      await executeCode("console.log(1)", {
        signal: controller.signal,
      });

      expect(apiRequest).toHaveBeenCalledWith(
        "/api/execute",
        expect.objectContaining({
          signal: controller.signal,
        })
      );
    });

    it("propagates execution errors from the API", async () => {
      apiRequest.mockRejectedValue(
        Object.assign(new Error("Execution service unavailable"), {
          status: 503,
          code: "EXECUTOR_UNAVAILABLE",
        })
      );

      await expect(
        executeCode("console.log(1)")
      ).rejects.toMatchObject({
        status: 503,
        code: "EXECUTOR_UNAVAILABLE",
      });
    });
  });
});
