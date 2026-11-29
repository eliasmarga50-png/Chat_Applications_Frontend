
import {
  act,
  fireEvent,
  render,
  screen,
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

import Developer from "../pages/Developer";
import { useAuth } from "../context/useAuth";
import { executeCode } from "../services/developerService";

vi.mock("../context/useAuth", () => ({
  useAuth: vi.fn(),
}));

vi.mock("../services/developerService", () => ({
  executeCode: vi.fn(),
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

function renderDeveloper() {
  return render(
    <MemoryRouter>
      <Developer />
    </MemoryRouter>
  );
}

function enterCode(code = 'console.log("Hello");') {
  fireEvent.change(
    screen.getByRole("textbox", {
      name: "JavaScript code editor",
    }),
    {
      target: { value: code },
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

describe("Developer page", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    useAuth.mockReturnValue({
      user: {
        id: "user-123",
        username: "ada",
      },
      logout: vi.fn(),
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders the JavaScript playground", () => {
    renderDeveloper();

    expect(
      screen.getByRole("heading", {
        name: "JavaScript Playground",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("textbox", {
        name: "JavaScript code editor",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Run Code",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", {
        name: "Execution Console",
      })
    ).toBeInTheDocument();
  });

  it("executes JavaScript and displays successful output", async () => {
    executeCode.mockResolvedValue({
      status: "ok",
      stdout: "Hello from JavaScript!",
      stderr: "",
      error: null,
      durationMs: 15,
    });

    renderDeveloper();

    enterCode('console.log("Hello from JavaScript!");');

    fireEvent.click(
      screen.getByRole("button", {
        name: "Run Code",
      })
    );

    expect(executeCode).toHaveBeenCalledWith(
      'console.log("Hello from JavaScript!");',
      {
        signal: expect.any(AbortSignal),
      }
    );

    expect(
      await screen.findByText("Execution completed successfully")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Hello from JavaScript!")
    ).toBeInTheDocument();

    expect(
      screen.getByText(/Duration:\s*15 ms/)
    ).toBeInTheDocument();
  });

  it("displays JavaScript runtime errors returned by the server", async () => {
    const runtimeError =
      "ReferenceError: unknownVariable is not defined";

    executeCode.mockResolvedValue({
      status: "error",
      stdout: "",
      stderr: runtimeError,
      error: runtimeError,
      durationMs: 8,
    });

    renderDeveloper();

    enterCode("console.log(unknownVariable);");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Run Code",
      })
    );

    expect(
      await screen.findByText("Execution failed")
    ).toBeInTheDocument();

    expect(
      screen.getByText(runtimeError, {
        selector: ".console-stderr",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByText(runtimeError, {
        selector: ".console-error pre",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByText("Failed")
    ).toBeInTheDocument();
  });

  it("displays an execution timeout returned by the server", async () => {
    const timeoutError =
      "Execution exceeded the time limit.";

    executeCode.mockResolvedValue({
      status: "timeout",
      stdout: "",
      stderr: "",
      error: timeoutError,
      durationMs: 5000,
    });

    renderDeveloper();

    enterCode("while (true) {}");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Run Code",
      })
    );

    expect(
      await screen.findByText("Execution timed out")
    ).toBeInTheDocument();

    expect(
      screen.getByText(timeoutError, {
        selector: ".execution-result-banner span",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByText(timeoutError, {
        selector: ".console-error pre",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByText("Timed out")
    ).toBeInTheDocument();
  });

  it("displays an API request error", async () => {
    executeCode.mockRejectedValue(
      new Error("Execution service unavailable.")
    );

    renderDeveloper();

    enterCode('console.log("test");');

    fireEvent.click(
      screen.getByRole("button", {
        name: "Run Code",
      })
    );

    expect(
      await screen.findByText("Request Error")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Execution service unavailable.")
    ).toBeInTheDocument();
  });

  it("displays a session expiration error", async () => {
    const error = new Error("Unauthorized");
    error.status = 401;

    executeCode.mockRejectedValue(error);

    renderDeveloper();

    enterCode('console.log("test");');

    fireEvent.click(
      screen.getByRole("button", {
        name: "Run Code",
      })
    );

    expect(
      await screen.findByText(
        "Your session has expired. Please log in again."
      )
    ).toBeInTheDocument();
  });

  it("displays a rate limit error", async () => {
    const error = new Error(
      "Too many execution requests."
    );

    error.status = 429;

    executeCode.mockRejectedValue(error);

    renderDeveloper();

    enterCode('console.log("test");');

    fireEvent.click(
      screen.getByRole("button", {
        name: "Run Code",
      })
    );

    expect(
      await screen.findByText(
        "Too many execution requests."
      )
    ).toBeInTheDocument();
  });

  it("disables the run button while execution is in progress", async () => {
    const deferred = createDeferredPromise();

    executeCode.mockReturnValue(deferred.promise);

    renderDeveloper();

    enterCode('console.log("running");');

    fireEvent.click(
      screen.getByRole("button", {
        name: "Run Code",
      })
    );

    expect(
      screen.getByRole("button", {
        name: "Running...",
      })
    ).toBeDisabled();

    expect(
      screen.getByText("Executing JavaScript...")
    ).toBeInTheDocument();

    await act(async () => {
      deferred.resolve({
        status: "ok",
        stdout: "Finished",
        stderr: "",
        durationMs: 10,
      });
    });

    expect(
      await screen.findByText("Finished")
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Run Code",
      })
    ).toBeEnabled();
  });

  it("prevents duplicate execution requests", async () => {
    const deferred = createDeferredPromise();

    executeCode.mockReturnValue(deferred.promise);

    renderDeveloper();

    enterCode('console.log("once");');

    const runButton = screen.getByRole("button", {
      name: "Run Code",
    });

    fireEvent.click(runButton);
    fireEvent.click(runButton);

    expect(executeCode).toHaveBeenCalledTimes(1);

    await act(async () => {
      deferred.resolve({
        status: "ok",
        stdout: "Executed once",
        stderr: "",
        durationMs: 5,
      });
    });

    expect(
      await screen.findByText("Executed once")
    ).toBeInTheDocument();
  });

  it("displays a request timeout when the server does not respond", async () => {
    vi.useFakeTimers();

    executeCode.mockImplementation(
      (_code, { signal }) =>
        new Promise((resolve, reject) => {
          signal.addEventListener(
            "abort",
            () => {
              reject(
                new DOMException(
                  "Request aborted",
                  "AbortError"
                )
              );
            },
            { once: true }
          );
        })
    );

    renderDeveloper();

    enterCode('console.log("timeout test");');

    fireEvent.click(
      screen.getByRole("button", {
        name: "Run Code",
      })
    );

    expect(
      screen.getByRole("button", {
        name: "Running...",
      })
    ).toBeDisabled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15000);
    });

    expect(
      screen.getByText(
        "The server did not respond in time. Please try again."
      )
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Run Code",
      })
    ).toBeEnabled();
  });

  it("does not send an empty code submission", () => {
    renderDeveloper();

    enterCode("   ");

    const runButton = screen.getByRole("button", {
      name: "Run Code",
    });

    expect(runButton).toBeDisabled();

    expect(executeCode).not.toHaveBeenCalled();
  });

  it("clears execution results when Clear console is clicked", async () => {
    executeCode.mockResolvedValue({
      status: "ok",
      stdout: "Previous output",
      stderr: "",
      durationMs: 10,
    });

    renderDeveloper();

    enterCode('console.log("Previous output");');

    fireEvent.click(
      screen.getByRole("button", {
        name: "Run Code",
      })
    );

    expect(
      await screen.findByText("Previous output")
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Clear console",
      })
    );

    expect(
      screen.queryByText("Previous output")
    ).not.toBeInTheDocument();

    expect(
      screen.getByText(
        "Your execution results will appear here."
      )
    ).toBeInTheDocument();
  });
});
