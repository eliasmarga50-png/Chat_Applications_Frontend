
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { MemoryRouter } from "react-router-dom";

import DeveloperUploads from "../pages/DeveloperUploads";

import { useAuth } from "../context/useAuth";

import {
  uploadFile,
  validateUploadFile,
  listUploads,
  downloadUpload,
  deleteUpload,
} from "../services/developerService";

vi.mock("../context/useAuth", () => ({
  useAuth: vi.fn(),
}));

vi.mock("../services/developerService", () => ({
  ACCEPTED_FILE_EXTENSIONS: [
    ".txt",
    ".js",
    ".json",
    ".py",
  ],

  MAX_UPLOAD_BYTES: 100 * 1024 * 1024,

  uploadFile: vi.fn(),
  validateUploadFile: vi.fn(),
  listUploads: vi.fn(),
  downloadUpload: vi.fn(),
  deleteUpload: vi.fn(),
}));

vi.mock("../components/layout/Navbar", () => ({
  default: () => <nav>Navigation</nav>,
}));

vi.mock("../components/layout/Sidebar", () => ({
  default: () => <aside>Sidebar</aside>,
}));

vi.mock("../hooks/useEscapeKey", () => ({
  default: vi.fn(),
}));

const savedUpload = {
  id: "upload-123",
  originalName: "example.js",
  mimeType: "text/javascript",
  size: 1024,
  sha256: "abc123hash",
  createdAt: "2026-11-28T10:00:00.000Z",
};

const initialUploads = {
  uploads: [savedUpload],
  pagination: {
    page: 1,
    limit: 10,
    total: 1,
    totalPages: 1,
  },
};

const emptyUploads = {
  uploads: [],
  pagination: {
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  },
};

function renderDeveloperUploads() {
  return render(
    <MemoryRouter>
      <DeveloperUploads />
    </MemoryRouter>
  );
}

function createFile(
  name = "example.js",
  content = "console.log('Hello');",
  type = "text/javascript"
) {
  return new File([content], name, { type });
}

function chooseFile(file) {
  fireEvent.change(
    screen.getByLabelText("Choose a file to upload"),
    {
      target: {
        files: [file],
      },
    }
  );
}

function createDeferredPromise() {
  let resolve;
  let reject;

  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

describe("DeveloperUploads page", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    useAuth.mockReturnValue({
      user: {
        id: "user-123",
        username: "ada",
      },
      logout: vi.fn(),
    });

    validateUploadFile.mockReturnValue("");

    listUploads.mockResolvedValue(initialUploads);

    uploadFile.mockResolvedValue({
      upload: savedUpload,
    });

    downloadUpload.mockResolvedValue(undefined);

    deleteUpload.mockResolvedValue({
      success: true,
    });

    vi.spyOn(window, "confirm").mockReturnValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders the file management page", async () => {
    renderDeveloperUploads();

    expect(
      screen.getByRole("heading", {
        name: "File Management",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", {
        name: "Upload a new file",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Choose file",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Upload file",
      })
    ).toBeDisabled();

    expect(
      await screen.findByText("example.js")
    ).toBeInTheDocument();
  });

  it("loads the user's upload history on mount", async () => {
    renderDeveloperUploads();

    expect(
      await screen.findByText("example.js")
    ).toBeInTheDocument();

    expect(listUploads).toHaveBeenCalledWith(
      expect.objectContaining({
        page: 1,
        limit: 10,
        signal: expect.any(AbortSignal),
      })
    );
  });

  it("selects a valid file", async () => {
    renderDeveloperUploads();

    await screen.findByText("example.js");

    const file = createFile("script.js");

    chooseFile(file);

    expect(validateUploadFile).toHaveBeenCalledWith(file);

    expect(
      screen.getByText("script.js")
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Upload file",
      })
    ).toBeEnabled();
  });

  it("displays a validation error for an unsupported file", async () => {
    validateUploadFile.mockReturnValue(
      "Unsupported file type."
    );

    renderDeveloperUploads();

    await screen.findByText("example.js");

    chooseFile(
      createFile(
        "malware.exe",
        "invalid",
        "application/octet-stream"
      )
    );

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("Unsupported file type.");

    expect(
      screen.queryByText("malware.exe")
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Upload file",
      })
    ).toBeDisabled();

    expect(uploadFile).not.toHaveBeenCalled();
  });

  it("removes a selected file", async () => {
    renderDeveloperUploads();

    await screen.findByText("example.js");

    chooseFile(createFile("temporary.js"));

    expect(
      screen.getByText("temporary.js")
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Remove selected file",
      })
    );

    expect(
      screen.queryByText("temporary.js")
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Upload file",
      })
    ).toBeDisabled();
  });

  it("reports upload progress", async () => {
    const deferred = createDeferredPromise();

    uploadFile.mockImplementation(
      (_file, { onProgress }) => {
        onProgress({
          percentage: 45,
          loaded: 450,
          total: 1000,
        });

        return deferred.promise;
      }
    );

    renderDeveloperUploads();

    await screen.findByText("example.js");

    chooseFile(
      createFile("progress.js", "x".repeat(1000))
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Upload file",
      })
    );

    expect(
      await screen.findByRole("progressbar", {
        name: "File upload progress",
      })
    ).toHaveAttribute("aria-valuenow", "45");

    expect(
      screen.getByText("45%")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Uploading progress.js")
    ).toBeInTheDocument();

    await act(async () => {
      deferred.resolve({
        upload: {
          ...savedUpload,
          originalName: "progress.js",
        },
      });
    });
  });

  it("cancels an active upload", async () => {
    uploadFile.mockImplementation(
      (_file, { signal }) =>
        new Promise((resolve, reject) => {
          signal.addEventListener(
            "abort",
            () => {
              reject(
                new DOMException(
                  "Upload cancelled.",
                  "AbortError"
                )
              );
            },
            { once: true }
          );
        })
    );

    renderDeveloperUploads();

    await screen.findByText("example.js");

    chooseFile(createFile("cancel.js"));

    fireEvent.click(
      screen.getByRole("button", {
        name: "Upload file",
      })
    );

    expect(
      await screen.findByRole("button", {
        name: "Cancel upload",
      })
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Cancel upload",
      })
    );

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("Upload cancelled.");

    expect(
      screen.getByRole("button", {
        name: "Upload file",
      })
    ).toBeEnabled();
  });

  it("uploads a selected file and displays the success result", async () => {
    const uploaded = {
      ...savedUpload,
      originalName: "new-file.js",
      id: "new-upload-456",
    };

    uploadFile.mockResolvedValue({
      upload: uploaded,
    });

    listUploads
      .mockResolvedValueOnce(initialUploads)
      .mockResolvedValueOnce({
        uploads: [uploaded],
        pagination: {
          page: 1,
          limit: 10,
          total: 2,
          totalPages: 1,
        },
      });

    renderDeveloperUploads();

    await screen.findByText("example.js");

    chooseFile(createFile("new-file.js"));

    fireEvent.click(
      screen.getByRole("button", {
        name: "Upload file",
      })
    );

    expect(uploadFile).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "new-file.js",
      }),
      expect.objectContaining({
        signal: expect.any(AbortSignal),
        onProgress: expect.any(Function),
      })
    );

    expect(
      await screen.findByRole("heading", {
        name: "Upload completed",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByText("new-upload-456")
    ).toBeInTheDocument();

    expect(
  screen.getByText("text/javascript", {
    selector: "dd",
  })
).toBeInTheDocument();

    await waitFor(() => {
      expect(listUploads).toHaveBeenCalledTimes(2);
    });
  });

  it("displays an upload error returned by the service", async () => {
    uploadFile.mockRejectedValue(
      new Error("Upload server unavailable.")
    );

    renderDeveloperUploads();

    await screen.findByText("example.js");

    chooseFile(createFile("failed.js"));

    fireEvent.click(
      screen.getByRole("button", {
        name: "Upload file",
      })
    );

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("Upload server unavailable.");
  });

  it("downloads an uploaded file", async () => {
    renderDeveloperUploads();

    const fileName = await screen.findByText("example.js");

    const fileRow = fileName.closest("tr");

    expect(fileRow).not.toBeNull();

    fireEvent.click(
      within(fileRow).getByRole("button", {
        name: "Download",
      })
    );

    await waitFor(() => {
      expect(downloadUpload).toHaveBeenCalledWith(
        savedUpload
      );
    });
  });

  it("displays a download error", async () => {
    downloadUpload.mockRejectedValue(
      new Error("Download failed.")
    );

    renderDeveloperUploads();

    const fileName = await screen.findByText("example.js");

    const fileRow = fileName.closest("tr");

    fireEvent.click(
      within(fileRow).getByRole("button", {
        name: "Download",
      })
    );

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("Download failed.");
  });

  it("deletes an uploaded file after confirmation", async () => {
    listUploads
      .mockResolvedValueOnce(initialUploads)
      .mockResolvedValueOnce(emptyUploads);

    renderDeveloperUploads();

    const fileName = await screen.findByText("example.js");

    const fileRow = fileName.closest("tr");

    fireEvent.click(
      within(fileRow).getByRole("button", {
        name: "Delete",
      })
    );

    expect(window.confirm).toHaveBeenCalledWith(
      expect.stringContaining("example.js")
    );

    await waitFor(() => {
      expect(deleteUpload).toHaveBeenCalledWith(
        "upload-123"
      );
    });

    await waitFor(() => {
      expect(
        screen.getByText("No uploaded files yet")
      ).toBeInTheDocument();
    });
  });

  it("does not delete a file when confirmation is declined", async () => {
    window.confirm.mockReturnValue(false);

    renderDeveloperUploads();

    const fileName = await screen.findByText("example.js");

    const fileRow = fileName.closest("tr");

    fireEvent.click(
      within(fileRow).getByRole("button", {
        name: "Delete",
      })
    );

    expect(window.confirm).toHaveBeenCalledOnce();

    expect(deleteUpload).not.toHaveBeenCalled();

    expect(
      screen.getByText("example.js")
    ).toBeInTheDocument();
  });

  it("displays a deletion error", async () => {
    deleteUpload.mockRejectedValue(
      new Error("Could not delete this file.")
    );

    renderDeveloperUploads();

    const fileName = await screen.findByText("example.js");

    const fileRow = fileName.closest("tr");

    fireEvent.click(
      within(fileRow).getByRole("button", {
        name: "Delete",
      })
    );

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("Could not delete this file.");
  });
});
