import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import Navbar from "../components/layout/Navbar";
import Sidebar from "../components/layout/Sidebar";
import { useAuth } from "../context/useAuth";
import useEscapeKey from "../hooks/useEscapeKey";
import {
  ACCEPTED_AVATAR_EXTENSIONS,
  deleteAvatar,
  getMyProfile,
  resolveAvatarUrl,
  updateMyProfile,
  uploadAvatar,
  validateAvatarFile,
} from "../services/userService";

import "./ProfileSettings.css";

const MAX_BIO_LENGTH = 500;
const MAX_SKILLS = 20;

function getInitials(name) {
  return (name || "D")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function ProfileSettings() {
  const { user, updateUser } = useAuth();

  const fileInputRef = useRef(null);
  const uploadAbortRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [displayName, setDisplayName] = useState(
    user?.displayName || ""
  );
  const [bio, setBio] = useState(user?.bio || "");
  const [skills, setSkills] = useState(user?.skills || []);
  const [skillInput, setSkillInput] = useState("");
  const [githubUrl, setGithubUrl] = useState(user?.githubUrl || "");
  const [portfolioUrl, setPortfolioUrl] = useState(
    user?.portfolioUrl || ""
  );
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || "");

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState("");

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarProgress, setAvatarProgress] = useState(0);
  const [avatarError, setAvatarError] = useState("");
  const [avatarSuccess, setAvatarSuccess] = useState("");

  const [mobilePanel, setMobilePanel] = useState(false);

  useEscapeKey(mobilePanel, () => setMobilePanel(false));

  useEffect(() => {
    const controller = new AbortController();

    async function loadProfile() {
      setLoading(true);
      setLoadError("");

      try {
        const data = await getMyProfile({
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;

        const profile = data?.user;
        if (profile) {
          setDisplayName(profile.displayName || "");
          setBio(profile.bio || "");
          setSkills(
            Array.isArray(profile.skills) ? profile.skills : []
          );
          setGithubUrl(profile.githubUrl || "");
          setPortfolioUrl(profile.portfolioUrl || "");
          setAvatarUrl(profile.avatarUrl || "");
          updateUser(profile);
        }
      } catch (err) {
        if (!controller.signal.aborted && err.name !== "AbortError") {
          setLoadError(
            err.message || "Failed to load your profile."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadProfile();

    return () => {
      controller.abort();
      uploadAbortRef.current?.abort();
    };
  }, [updateUser]);

  function handleAddSkill() {
    const trimmed = skillInput.trim();
    if (!trimmed) return;

    if (skills.length >= MAX_SKILLS) {
      setSaveError(`You can add at most ${MAX_SKILLS} skills.`);
      return;
    }

    const exists = skills.some(
      (s) => s.toLowerCase() === trimmed.toLowerCase()
    );
    if (exists) {
      setSkillInput("");
      return;
    }

    setSkills((prev) => [...prev, trimmed]);
    setSkillInput("");
    setSaveError("");
  }

  function handleSkillKeyDown(event) {
    if (event.key === "Enter") {
      event.preventDefault();
      handleAddSkill();
    }
  }

  function handleRemoveSkill(skillToRemove) {
    setSkills((prev) =>
      prev.filter((skill) => skill !== skillToRemove)
    );
  }

  async function handleAvatarChange(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setAvatarError("");
    setAvatarSuccess("");

    const validationError = validateAvatarFile(file);
    if (validationError) {
      setAvatarError(validationError);
      return;
    }

    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setUploadingAvatar(true);
    setAvatarProgress(0);

    try {
      const data = await uploadAvatar(file, {
        signal: controller.signal,
        onProgress: ({ percentage }) => {
          setAvatarProgress(percentage);
        },
      });

      const nextAvatarUrl =
        data?.avatarUrl ?? data?.user?.avatarUrl ?? "";
      setAvatarUrl(nextAvatarUrl);
      if (data?.user) {
        updateUser(data.user);
      } else {
        updateUser({ avatarUrl: nextAvatarUrl });
      }
      setAvatarSuccess("Avatar updated.");
    } catch (err) {
      if (err.name !== "AbortError") {
        setAvatarError(err.message || "Failed to upload avatar.");
      }
    } finally {
      setUploadingAvatar(false);
      uploadAbortRef.current = null;
    }
  }

  async function handleRemoveAvatar() {
    setAvatarError("");
    setAvatarSuccess("");
    setUploadingAvatar(true);

    try {
      const data = await deleteAvatar();
      setAvatarUrl("");
      if (data?.user) {
        updateUser(data.user);
      } else {
        updateUser({ avatarUrl: "" });
      }
      setAvatarSuccess("Avatar removed.");
    } catch (err) {
      setAvatarError(err.message || "Failed to remove avatar.");
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setSaveError("");
    setSaveSuccess("");

    try {
      const data = await updateMyProfile({
        displayName,
        bio,
        skills,
        githubUrl,
        portfolioUrl,
      });

      if (data?.user) {
        updateUser(data.user);
        setDisplayName(data.user.displayName || "");
        setBio(data.user.bio || "");
        setSkills(
          Array.isArray(data.user.skills) ? data.user.skills : []
        );
        setGithubUrl(data.user.githubUrl || "");
        setPortfolioUrl(data.user.portfolioUrl || "");
      }

      setSaveSuccess("Profile saved.");
    } catch (err) {
      setSaveError(err.message || "Failed to save profile.");
    } finally {
      setSaving(false);
    }
  }

  const resolvedAvatar = resolveAvatarUrl(avatarUrl);
  const currentName = displayName || user?.username || "Developer";

  return (
    <div className="chat-layout">
      <Navbar
        onOpenSidebar={() => setMobilePanel(true)}
        onOpenRooms={() => setMobilePanel(true)}
      />

      {mobilePanel && (
        <div
          className="mobile-drawer-backdrop"
          onClick={() => setMobilePanel(false)}
          aria-hidden="true"
        />
      )}

      <div className="chat-body developer-tools-body">
        <Sidebar
          isMobileOpen={mobilePanel}
          onNavigate={() => setMobilePanel(false)}
          onClose={() => setMobilePanel(false)}
        />

        <main
          id="main-content"
          className="profile-settings-page"
          tabIndex={-1}
        >
          <div className="profile-settings-container">
            <header className="profile-settings-header">
              <div>
                <p className="profile-settings-eyebrow">
                  YOUR ACCOUNT
                </p>
                <h1>Profile Settings</h1>
                <p>
                  Customize your public developer profile, bio, skills,
                  and links.
                </p>
              </div>

              {user?.username && (
                <Link
                  to={`/u/${user.username}`}
                  className="profile-secondary-btn"
                >
                  View public profile
                </Link>
              )}
            </header>

            {loading ? (
              <div className="profile-settings-card" role="status">
                <p>Loading your profile...</p>
              </div>
            ) : loadError ? (
              <div className="profile-settings-card" role="alert">
                <p className="profile-form-error">{loadError}</p>
              </div>
            ) : (
              <>
                <section className="profile-settings-card">
                  <h2>Avatar</h2>
                  <div className="avatar-settings-row">
                    <div className="avatar-preview-wrap">
                      {resolvedAvatar ? (
                        <img
                          src={resolvedAvatar}
                          alt={`${currentName}'s avatar`}
                          className="avatar-preview-img"
                        />
                      ) : (
                        <div
                          className="avatar-preview-fallback"
                          aria-hidden="true"
                        >
                          {getInitials(currentName)}
                        </div>
                      )}
                    </div>

                    <div className="avatar-controls">
                      <div className="avatar-buttons">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept={ACCEPTED_AVATAR_EXTENSIONS}
                          onChange={handleAvatarChange}
                          className="visually-hidden"
                          aria-label="Upload avatar image"
                        />
                        <button
                          type="button"
                          className="profile-primary-btn"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={uploadingAvatar}
                        >
                          {uploadingAvatar
                            ? `Uploading (${avatarProgress}%)...`
                            : "Upload avatar"}
                        </button>

                        {resolvedAvatar && (
                          <button
                            type="button"
                            className="profile-danger-btn"
                            onClick={handleRemoveAvatar}
                            disabled={uploadingAvatar}
                          >
                            Remove
                          </button>
                        )}
                      </div>

                      <p className="avatar-hint">
                        JPEG, PNG, WebP, or GIF. Max 5 MB.
                      </p>

                      {avatarError && (
                        <p className="profile-form-error" role="alert">
                          {avatarError}
                        </p>
                      )}
                      {avatarSuccess && (
                        <p className="profile-form-success" role="status">
                          {avatarSuccess}
                        </p>
                      )}
                    </div>
                  </div>
                </section>

                <form
                  className="profile-settings-card profile-form"
                  onSubmit={handleSubmit}
                  noValidate
                >
                  <h2>Profile Details</h2>

                  <div className="profile-field">
                    <label htmlFor="profile-display-name">
                      Display Name
                    </label>
                    <input
                      id="profile-display-name"
                      type="text"
                      maxLength={64}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="How your name appears to others"
                    />
                  </div>

                  <div className="profile-field">
                    <div className="profile-field-label-row">
                      <label htmlFor="profile-bio">Bio</label>
                      <span className="profile-char-count">
                        {bio.length}/{MAX_BIO_LENGTH}
                      </span>
                    </div>
                    <textarea
                      id="profile-bio"
                      rows={4}
                      maxLength={MAX_BIO_LENGTH}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Tell other developers what you build..."
                    />
                  </div>

                  <div className="profile-field">
                    <label htmlFor="profile-skill-input">
                      Skills ({skills.length}/{MAX_SKILLS})
                    </label>
                    <div className="skill-input-row">
                      <input
                        id="profile-skill-input"
                        type="text"
                        maxLength={40}
                        value={skillInput}
                        onChange={(e) => setSkillInput(e.target.value)}
                        onKeyDown={handleSkillKeyDown}
                        placeholder="Add a skill (e.g. TypeScript, Node.js)"
                      />
                      <button
                        type="button"
                        className="profile-secondary-btn"
                        onClick={handleAddSkill}
                        disabled={!skillInput.trim()}
                      >
                        Add
                      </button>
                    </div>

                    {skills.length > 0 && (
                      <ul className="profile-skills-editor-list">
                        {skills.map((skill) => (
                          <li key={skill} className="profile-skill-chip">
                            <span>{skill}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveSkill(skill)}
                              aria-label={`Remove ${skill}`}
                              className="skill-chip-remove"
                            >
                              ×
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="profile-links-grid">
                    <div className="profile-field">
                      <label htmlFor="profile-github-url">
                        GitHub URL
                      </label>
                      <input
                        id="profile-github-url"
                        type="url"
                        value={githubUrl}
                        onChange={(e) => setGithubUrl(e.target.value)}
                        placeholder="https://github.com/username"
                      />
                    </div>

                    <div className="profile-field">
                      <label htmlFor="profile-portfolio-url">
                        Portfolio URL
                      </label>
                      <input
                        id="profile-portfolio-url"
                        type="url"
                        value={portfolioUrl}
                        onChange={(e) =>
                          setPortfolioUrl(e.target.value)
                        }
                        placeholder="https://your-portfolio.dev"
                      />
                    </div>
                  </div>

                  {saveError && (
                    <p className="profile-form-error" role="alert">
                      {saveError}
                    </p>
                  )}

                  {saveSuccess && (
                    <p className="profile-form-success" role="status">
                      {saveSuccess}
                    </p>
                  )}

                  <div className="profile-form-actions">
                    <button
                      type="submit"
                      className="profile-primary-btn"
                      disabled={saving}
                    >
                      {saving ? "Saving..." : "Save changes"}
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

export default ProfileSettings;
