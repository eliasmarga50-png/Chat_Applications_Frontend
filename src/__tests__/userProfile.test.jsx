import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import Profile from "../pages/Profile";
import ProfileSettings from "../pages/ProfileSettings";
import { useAuth } from "../context/useAuth";
import * as userService from "../services/userService";

vi.mock("../context/useAuth", () => ({
  useAuth: vi.fn(),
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

describe("userService helpers", () => {
  it("validates avatar file types and size", () => {
    const validFile = new File(["png"], "avatar.png", {
      type: "image/png",
    });
    expect(userService.validateAvatarFile(validFile)).toBe("");

    const badType = new File(["txt"], "notes.txt", {
      type: "text/plain",
    });
    expect(userService.validateAvatarFile(badType)).toContain(
      "Unsupported image format"
    );

    const emptyFile = new File([], "empty.png", {
      type: "image/png",
    });
    expect(userService.validateAvatarFile(emptyFile)).toContain(
      "Empty files"
    );
  });

  it("resolves relative avatar URLs against API_BASE_URL", () => {
    expect(userService.resolveAvatarUrl("")).toBe("");
    expect(
      userService.resolveAvatarUrl("https://cdn.example.com/a.png")
    ).toBe("https://cdn.example.com/a.png");
    expect(
      userService.resolveAvatarUrl("/api/users/ada/avatar")
    ).toMatch(/\/api\/users\/ada\/avatar$/);
  });
});

describe("Public Profile page", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("renders a developer's public profile for unauthenticated visitors", async () => {
    useAuth.mockReturnValue({
      isAuthenticated: false,
      user: null,
    });

    vi.spyOn(userService, "getPublicProfile").mockResolvedValue({
      profile: {
        username: "ada",
        displayName: "Ada Lovelace",
        bio: "Analytical Engine architect.",
        skills: ["Mathematics", "Algorithms"],
        githubUrl: "https://github.com/ada",
        portfolioUrl: "https://ada.dev",
        role: "member",
        createdAt: "2026-01-15T00:00:00.000Z",
      },
    });

    render(
      <MemoryRouter initialEntries={["/u/ada"]}>
        <Routes>
          <Route path="/u/:username" element={<Profile />} />
        </Routes>
      </MemoryRouter>
    );

    expect(
      await screen.findByRole("heading", { name: "Ada Lovelace" })
    ).toBeInTheDocument();
    expect(screen.getByText("@ada")).toBeInTheDocument();
    expect(
      screen.getByText("Analytical Engine architect.")
    ).toBeInTheDocument();
    expect(screen.getByText("Mathematics")).toBeInTheDocument();
    expect(screen.getByText("Algorithms")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /GitHub/i })
    ).toHaveAttribute("href", "https://github.com/ada");
    expect(
      screen.getByRole("link", { name: /Portfolio/i })
    ).toHaveAttribute("href", "https://ada.dev");
    expect(
      screen.queryByRole("link", { name: /Edit profile/i })
    ).not.toBeInTheDocument();
  });

  it("shows Edit profile button when viewing own profile", async () => {
    useAuth.mockReturnValue({
      isAuthenticated: true,
      user: { username: "ada" },
    });

    vi.spyOn(userService, "getPublicProfile").mockResolvedValue({
      profile: {
        username: "ada",
        displayName: "Ada Lovelace",
        bio: "",
        skills: [],
      },
    });

    render(
      <MemoryRouter initialEntries={["/u/ada"]}>
        <Routes>
          <Route path="/u/:username" element={<Profile />} />
        </Routes>
      </MemoryRouter>
    );

    const editLink = await screen.findByRole("link", {
      name: /Edit profile/i,
    });
    expect(editLink).toHaveAttribute("href", "/settings/profile");
  });

  it("shows not found message when user does not exist", async () => {
    useAuth.mockReturnValue({
      isAuthenticated: false,
      user: null,
    });

    const err = new Error("User not found");
    err.status = 404;
    vi.spyOn(userService, "getPublicProfile").mockRejectedValue(err);

    render(
      <MemoryRouter initialEntries={["/u/missing"]}>
        <Routes>
          <Route path="/u/:username" element={<Profile />} />
        </Routes>
      </MemoryRouter>
    );

    expect(
      await screen.findByRole("heading", {
        name: "Developer not found",
      })
    ).toBeInTheDocument();
  });
});

describe("ProfileSettings page", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("loads profile, edits skills and bio, and saves changes", async () => {
    const updateUser = vi.fn();
    useAuth.mockReturnValue({
      isAuthenticated: true,
      user: { username: "ada", displayName: "Ada" },
      updateUser,
    });

    vi.spyOn(userService, "getMyProfile").mockResolvedValue({
      user: {
        username: "ada",
        displayName: "Ada",
        bio: "Initial bio",
        skills: ["JavaScript"],
        githubUrl: "",
        portfolioUrl: "",
        avatarUrl: "",
      },
    });

    const updateSpy = vi
      .spyOn(userService, "updateMyProfile")
      .mockResolvedValue({
        user: {
          username: "ada",
          displayName: "Ada Lovelace",
          bio: "Updated bio",
          skills: ["JavaScript", "React"],
          githubUrl: "https://github.com/ada",
          portfolioUrl: "https://ada.dev",
          avatarUrl: "",
        },
      });

    render(
      <MemoryRouter initialEntries={["/settings/profile"]}>
        <ProfileSettings />
      </MemoryRouter>
    );

    const displayNameInput = await screen.findByLabelText(
      "Display Name"
    );
    fireEvent.change(displayNameInput, {
      target: { value: "Ada Lovelace" },
    });

    fireEvent.change(screen.getByLabelText("Bio"), {
      target: { value: "Updated bio" },
    });

    const skillInput = screen.getByLabelText(/Skills/i);
    fireEvent.change(skillInput, { target: { value: "React" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));

    fireEvent.change(screen.getByLabelText("GitHub URL"), {
      target: { value: "https://github.com/ada" },
    });
    fireEvent.change(screen.getByLabelText("Portfolio URL"), {
      target: { value: "https://ada.dev" },
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Save changes" })
    );

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith({
        displayName: "Ada Lovelace",
        bio: "Updated bio",
        skills: ["JavaScript", "React"],
        githubUrl: "https://github.com/ada",
        portfolioUrl: "https://ada.dev",
      });
    });

    expect(await screen.findByText("Profile saved.")).toBeInTheDocument();
    expect(updateUser).toHaveBeenCalled();
  });
});
