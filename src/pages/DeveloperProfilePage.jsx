import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Layout from '../components/Layout';
import AppCard from '../components/AppCard';
import SkeletonGrid from '../components/SkeletonGrid';
import { isSafeHttpUrl, useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  applyAvatarFallback,
  fetchDeveloperShowcaseData,
  getAvatarByGender,
  normalizeUsername,
  resolveUserAvatar,
  resolveUserDisplayName,
} from '../lib/profileService';
import { updatePageSeo } from '../lib/seo';

export default function DeveloperProfilePage() {
  const { username: rawUsername } = useParams();
  const normalizedUsername = normalizeUsername(rawUsername);
  const { user } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(null);
  const [devApps, setDevApps] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadDeveloper() {
      if (!normalizedUsername) {
        setErrorMsg('Developer username not specified.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setErrorMsg('');
      try {
        const { profile: foundProfile, apps: list } = await fetchDeveloperShowcaseData(
          normalizedUsername
        );
        if (!foundProfile) {
          if (!cancelled) {
            setProfile(null);
            setDevApps([]);
            setErrorMsg(`No developer profile found for "@${normalizedUsername}".`);
            setLoading(false);
          }
          return;
        }

        if (!cancelled) {
          setProfile(foundProfile);
          setDevApps(list);
          setLoading(false);

          const display = foundProfile.displayName || `@${foundProfile.username}`;
          updatePageSeo({
            title: `${display} (@${foundProfile.username}) – Developer on MocoStore`,
            description:
              foundProfile.bio ||
              `Explore Android APK apps and games published by ${display} on MocoStore.`,
            canonicalPath: `/dev/${encodeURIComponent(foundProfile.username)}`,
          });
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(`Could not load developer profile: ${err.message}`);
          setLoading(false);
        }
      }
    }

    loadDeveloper();
    return () => {
      cancelled = true;
    };
  }, [normalizedUsername]);

  const stats = useMemo(() => {
    const totalApps = devApps.length;
    const totalViews = devApps.reduce((acc, a) => acc + Number(a.views || 0), 0);
    const totalLikes = devApps.reduce((acc, a) => acc + Number(a.likes || 0), 0);
    return { totalApps, totalViews, totalLikes };
  }, [devApps]);

  const handleShareProfile = () => {
    const url = window.location.href;
    if (navigator.share && profile) {
      navigator
        .share({
          title: `${profile.displayName || profile.username} on MocoStore`,
          url,
        })
        .catch(() => {});
    } else if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(url)
        .then(() => showToast('Profile link copied!'))
        .catch(() => window.prompt('Copy developer profile URL:', url));
    } else {
      window.prompt('Copy developer profile URL:', url);
    }
  };

  const isOwner = Boolean(user?.uid && profile?.uid && user.uid === profile.uid);
  const ownerUser = isOwner ? user : null;
  const displayName = resolveUserDisplayName(
    ownerUser,
    profile,
    profile?.username || 'Developer'
  );
  const fallbackAvatar = getAvatarByGender(profile?.gender);
  const avatarSrc = resolveUserAvatar(ownerUser, profile);
  const safeWebsite = isSafeHttpUrl(profile?.website) ? profile.website.trim() : '';
  const safeGithub = isSafeHttpUrl(profile?.github) ? profile.github.trim() : '';

  return (
    <Layout hideHeader searchRedirectPath="/apps">
      <main className="section">
        <div className="container dev-showcase-container">
          {loading ? (
            <div
              className="dev-showcase-layout"
              id="devProfileLoading"
              role="status"
              aria-busy="true"
              aria-label="Loading developer profile..."
            >
              <aside className="dev-showcase-aside" aria-hidden="true">
                <div className="dev-showcase-card dev-showcase-skeleton">
                  <div className="dev-showcase-content">
                    <div className="skeleton dev-skeleton-title" />
                    <div className="skeleton dev-skeleton-handle" />
                    <div className="skeleton dev-skeleton-bio" />
                    <div className="skeleton dev-skeleton-bio short" />
                    <div className="dev-showcase-stats">
                      <div className="dev-showcase-stat">
                        <div className="skeleton dev-skeleton-stat" />
                      </div>
                      <div className="dev-showcase-divider" />
                      <div className="dev-showcase-stat">
                        <div className="skeleton dev-skeleton-stat" />
                      </div>
                      <div className="dev-showcase-divider" />
                      <div className="dev-showcase-stat">
                        <div className="skeleton dev-skeleton-stat" />
                      </div>
                    </div>
                    <div className="dev-showcase-actions">
                      <div className="skeleton dev-skeleton-pill" />
                      <div className="skeleton dev-skeleton-circle" />
                    </div>
                  </div>
                </div>
              </aside>

              <section className="dev-panel-card dev-showcase-apps" aria-hidden="true">
                <div className="dev-panel-header">
                  <div className="skeleton dev-skeleton-heading" />
                  <div className="skeleton dev-skeleton-badge" />
                </div>
                <div className="app-grid">
                  <SkeletonGrid count={4} />
                </div>
              </section>
            </div>
          ) : errorMsg || !profile ? (
            <div className="app-detail-error" id="devProfileNotFound">
              <i className="fas fa-user-slash" style={{ fontSize: '48px', color: '#ff4757', marginBottom: '16px' }} />
              <h2 style={{ marginBottom: '8px', color: 'var(--text-primary)' }}>Developer Not Found</h2>
              <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
                {errorMsg || 'The requested developer profile does not exist.'}
              </p>
              <Link to="/apps" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <i className="fas fa-th-large" /> Browse All Apps
              </Link>
            </div>
          ) : (
            <div className="dev-showcase-layout" id="publicDevProfile">
              <aside className="dev-showcase-aside" aria-label="Developer Profile Card">
                <article className="dev-showcase-card">
                    <img
                      src={avatarSrc}
                      alt={displayName}
                      id="publicDevAvatarImg"
                      className="dev-showcase-bg"
                      referrerPolicy="no-referrer"
                      onError={(e) => applyAvatarFallback(e, fallbackAvatar)}
                    />
                    <div className="dev-showcase-scrim" aria-hidden="true" />

                    <div className="dev-showcase-content">
                      <div className="dev-showcase-title-row">
                        <h1 id="publicDevName">{displayName}</h1>
                        <span
                          className="dev-verified-check"
                          title="Verified Developer"
                          aria-label="Verified Developer"
                        >
                          <i className="fas fa-check" />
                        </span>
                      </div>
                      <p className="dev-showcase-handle">@{profile.username}</p>

                      <p className="dev-showcase-bio">
                        {profile.bio || 'Building quality Android apps and tools on MocoStore.'}
                      </p>

                      <div className="dev-showcase-stats" aria-label="Developer Stats">
                        <div className="dev-showcase-stat">
                          <strong>{stats.totalApps}</strong>
                          <span>{stats.totalApps === 1 ? 'App' : 'Apps'}</span>
                        </div>
                        <div className="dev-showcase-divider" aria-hidden="true" />
                        <div className="dev-showcase-stat">
                          <strong>{stats.totalViews.toLocaleString()}</strong>
                          <span>Downloads</span>
                        </div>
                        <div className="dev-showcase-divider" aria-hidden="true" />
                        <div className="dev-showcase-stat">
                          <strong>
                            {stats.totalLikes.toLocaleString()}{' '}
                            <i className="fas fa-star dev-showcase-star" aria-hidden="true" />
                          </strong>
                          <span>Likes</span>
                        </div>
                      </div>

                      <div className="dev-showcase-actions">
                        {safeWebsite ? (
                          <a
                            href={safeWebsite}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="dev-showcase-cta-pill"
                          >
                            <i className="fas fa-globe" /> Get In Touch
                          </a>
                        ) : safeGithub ? (
                          <a
                            href={safeGithub}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="dev-showcase-cta-pill"
                          >
                            <i className="fab fa-github" /> GitHub
                          </a>
                        ) : (
                          <button
                            type="button"
                            className="dev-showcase-cta-pill"
                            onClick={handleShareProfile}
                          >
                           <i class="fa-solid fa-share"/> Share Profile
                          </button>
                        )}

                        {safeWebsite && safeGithub && (
                          <a
                            href={safeGithub}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="dev-showcase-circle-btn"
                            aria-label="GitHub profile"
                            title="GitHub"
                          >
                            <i className="fab fa-github" />
                          </a>
                        )}

                        {(safeWebsite || safeGithub) && (
                          <button
                            type="button"
                            className="dev-showcase-circle-btn"
                            onClick={handleShareProfile}
                            aria-label="Share Profile"
                            title="Share Profile"
                          >
                            <i className="fas fa-share" />
                          </button>
                        )}

                        {isOwner && (
                          <Link
                            to="/dashboard"
                            className="dev-showcase-circle-btn"
                            aria-label="Manage in Dashboard"
                            title="Manage in Dashboard"
                          >
                            <i className="fas fa-sliders-h" />
                          </Link>
                        )}
                      </div>
                    </div>
                  </article>
              </aside>

              <section className="dev-panel-card dev-showcase-apps">
                <div className="dev-panel-header">
                  <h2>
                    <i className="fas fa-mobile-alt" /> Apps by {displayName}
                  </h2>
                  <span className="apps-count-pill">
                    {devApps.length} {devApps.length === 1 ? 'App' : 'Apps'}
                  </span>
                </div>

                {devApps.length === 0 ? (
                  <div className="bug-empty-state">
                    <i className="fas fa-box-open" />
                    <h3>No apps published yet</h3>
                    <p>This developer hasn&apos;t listed any Android apps yet.</p>
                  </div>
                ) : (
                  <div className="app-grid">
                    {devApps.map((app) => (
                      <AppCard key={app.id} app={app} />
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </main>
    </Layout>
  );
}
