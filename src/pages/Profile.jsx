import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import Navbar from "../components/layout/Navbar";
import Sidebar from "../components/layout/Sidebar";
import { useAuth } from "../context/useAuth";
import useEscapeKey from "../hooks/useEscapeKey";
import {
  getPublicProfile,
  resolveAvatarUrl,
} from "../services/userService";

import "./Profile.css";

function getInitials(name) {
  return (name || "D")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function formatJoinDate(date) {
  if (!date) return "";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
  });
}

function ProfileContent({
  profile,
  loading,
  error,
  notFound,
  isOwnProfile,
}) {
  if (loading) {
    return (
      <div className="profile-status-card" role="status">
        <span className="loading-spinner" aria-hidden="true" />
        <p>Loading profile...</p>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="profile-status-card">
        <h1>Developer not found</h1>
        <p>
          We couldn&apos;t find a public profile for that username.
        </p>
        <Link to="/chat" className="profile-action-btn">
          Back to DevConnect
        </Link>
      </div>
    );
  }

  if (error) {
    return (
      <div className="profile-status-card" role="alert">
        <h1>Unable to load profile</h1>
        <p>{error}</p>
      </div>
    );
  }

  if (!profile) {
    return null;
  }

  const displayName = profile.displayName || profile.username;
  const avatarSrc = resolveAvatarUrl(profile.avatarUrl);
  const joinDate = formatJoinDate(profile.createdAt);

  return (
    <div className="public-profile-container">
      <section className="public-profile-hero">
        <div className="public-profile-avatar-wrap">
          {avatarSrc ? (
            <img
              src={avatarSrc}
              alt={`${displayName}'s avatar`}
              className="public-profile-avatar-img"
            />
          ) : (
            <div
              className="public-profile-avatar-fallback"
              aria-hidden="true"
            >
              {getInitials(displayName)}
            </div>
          )}
        </div>

        <div className="public-profile-identity">
          <div className="public-profile-title-row">
            <div>
              <h1 className="public-profile-name">{displayName}</h1>
              <p className="public-profile-handle">
                @{profile.username}
              </p>
            </div>

            {isOwnProfile && (
              <Link
                to="/settings/profile"
                className="profile-action-btn"
              >
                Edit profile
              </Link>
            )}
          </div>

          <div className="public-profile-meta">
            <span className="profile-role-badge">
              {profile.role || "member"}
            </span>
            {joinDate && (
              <span className="profile-joined-date">
                Joined {joinDate}
              </span>
            )}
          </div>
        </div>
      </section>

      <section className="public-profile-section">
        <h2>About</h2>
        {profile.bio ? (
          <p className="public-profile-bio">{profile.bio}</p>
        ) : (
          <p className="public-profile-empty">
            No bio added yet.
          </p>
        )}
      </section>

      <section className="public-profile-section">
        <h2>Skills</h2>
        {profile.skills?.length > 0 ? (
          <ul className="public-profile-skills">
            {profile.skills.map((skill) => (
              <li key={skill} className="profile-skill-tag">
                {skill}
              </li>
            ))}
          </ul>
        ) : (
          <p className="public-profile-empty">
            No skills listed yet.
          </p>
        )}
      </section>

      <section className="public-profile-section">
        <h2>Links</h2>
        {profile.githubUrl || profile.portfolioUrl ? (
          <div className="public-profile-links">
            {profile.githubUrl && (
              <a
                href={profile.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="public-profile-link-card"
              >
                <span className="link-card-label">GitHub</span>
                <span className="link-card-url">
                  {profile.githubUrl}
                </span>
              </a>
            )}
            {profile.portfolioUrl && (
              <a
                href={profile.portfolioUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="public-profile-link-card"
              >
                <span className="link-card-label">Portfolio</span>
                <span className="link-card-url">
                  {profile.portfolioUrl}
                </span>
              </a>
            )}
          </div>
        ) : (
          <p className="public-profile-empty">
            No external links added yet.
          </p>
        )}
      </section>
    </div>
  );
}

function Profile() {
  const { username } = useParams();
  const { isAuthenticated, user } = useAuth();

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notFound, setNotFound] = useState(false);
  const [mobilePanel, setMobilePanel] = useState(false);

  useEscapeKey(mobilePanel, () => setMobilePanel(false));

  useEffect(() => {
    const controller = new AbortController();

    async function fetchProfile() {
      setLoading(true);
      setError("");
      setNotFound(false);

      try {
        const data = await getPublicProfile(username, {
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setProfile(data?.profile ?? null);
        }
      } catch (err) {
        if (controller.signal.aborted || err.name === "AbortError") {
          return;
        }
        if (err.status === 404) {
          setNotFound(true);
        } else {
          setError(err.message || "Failed to load profile.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    if (username) {
      fetchProfile();
    }

    return () => controller.abort();
  }, [username]);

  const isOwnProfile = Boolean(
    isAuthenticated &&
      user?.username &&
      profile?.username &&
      user.username.toLowerCase() === profile.username.toLowerCase()
  );

  if (!isAuthenticated) {
    return (
      <div className="public-profile-guest-shell">
        <header className="public-guest-header">
          <Link to="/" className="public-guest-brand">
            <span className="brand-icon">D</span>
            <span className="brand-name">DevConnect</span>
          </Link>
          <div className="public-guest-actions">
            <Link to="/login" className="guest-nav-link">
              Log in
            </Link>
            <Link to="/register" className="profile-action-btn">
              Create account
            </Link>
          </div>
        </header>

        <main
          id="main-content"
          className="public-profile-main"
          tabIndex={-1}
        >
          <ProfileContent
            profile={profile}
            loading={loading}
            error={error}
            notFound={notFound}
            isOwnProfile={false}
          />
        </main>
      </div>
    );
  }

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
          className="public-profile-main"
          tabIndex={-1}
        >
          <ProfileContent
            profile={profile}
            loading={loading}
            error={error}
            notFound={notFound}
            isOwnProfile={isOwnProfile}
          />
        </main>
      </div>
    </div>
  );
}

export default Profile;
