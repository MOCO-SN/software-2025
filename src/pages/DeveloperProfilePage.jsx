import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Layout from '../components/Layout';
import AppCard from '../components/AppCard';
import { isSafeHttpUrl, useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { appsRef, get } from '../lib/firebase';
import { getDeveloperProfileByUsername, normalizeUsername } from '../lib/profileService';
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
        const foundProfile = await getDeveloperProfileByUsername(normalizedUsername);
        if (!foundProfile) {
          if (!cancelled) {
            setProfile(null);
            setDevApps([]);
            setErrorMsg(`No developer profile found for "@${normalizedUsername}".`);
            setLoading(false);
          }
          return;
        }

        const appsSnap = await get(appsRef);
        const list = [];
        appsSnap.forEach((child) => {
          const val = child.val();
          if (!val) return;
          if (val.ownerUid === foundProfile.uid || normalizeUsername(val.ownerUsername) === normalizedUsername) {
            list.push({ id: child.key, ...val });
          }
        });

        list.sort((a, b) => Number(b.views || 0) - Number(a.views || 0));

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

  const displayName = profile?.displayName || profile?.username || 'Developer';
  const avatarInitial = displayName.charAt(0).toUpperCase();
  const safePhoto = isSafeHttpUrl(profile?.photoUrl) ? profile.photoUrl.trim() : '';
  const safeWebsite = isSafeHttpUrl(profile?.website) ? profile.website.trim() : '';
  const safeGithub = isSafeHttpUrl(profile?.github) ? profile.github.trim() : '';
  const isOwner = Boolean(user?.uid && profile?.uid && user.uid === profile.uid);

  return (
    <Layout hideHeader searchRedirectPath="/apps">
      <main className="section">
        <div className="container">
          {loading ? (
            <div className="app-detail-loading">
              <div className="spinner" />
              <p style={{ color: 'var(--text-secondary)', fontSize: '15px' }}>
                Loading developer profile...
              </p>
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
            <div className="dev-dashboard" id="publicDevProfile">
              <section className="dev-profile-banner">
                <div className="dev-profile-identity">
                  {safePhoto ? (
                    <img src={safePhoto} alt={displayName} className="dev-profile-photo" />
                  ) : (
                    <div className="dev-profile-avatar" aria-hidden="true">
                      {avatarInitial}
                    </div>
                  )}

                  <div className="dev-profile-meta">
                    <div className="dev-role-badge">
                      <i className="fas fa-check-circle" /> Verified Developer
                    </div>
                    <h1 id="publicDevName">{displayName}</h1>
                    <p className="dev-public-handle">@{profile.username}</p>
                    {profile.bio && <p className="dev-public-bio">{profile.bio}</p>}

                    {(safeWebsite || safeGithub) && (
                      <div className="dev-public-socials">
                        {safeWebsite && (
                          <a href={safeWebsite} target="_blank" rel="noopener noreferrer" className="btn-pill-sm">
                            <i className="fas fa-globe" /> Website
                          </a>
                        )}
                        {safeGithub && (
                          <a href={safeGithub} target="_blank" rel="noopener noreferrer" className="btn-pill-sm">
                            <i className="fab fa-github" /> GitHub
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="dev-profile-actions">
                  <button type="button" className="btn-pill-sm" onClick={handleShareProfile}>
                    <i className="fas fa-share-alt" /> Share Profile
                  </button>
                  {isOwner && (
                    <Link to="/dashboard" className="btn-pill-sm primary">
                      <i className="fas fa-tachometer-alt" /> Manage in Dashboard
                    </Link>
                  )}
                </div>
              </section>

              <section className="bug-stats-grid" aria-label="Developer Stats">
                <div className="bug-stat-card">
                  <span className="bug-stat-label">Published Apps</span>
                  <strong className="bug-stat-value">{stats.totalApps}</strong>
                </div>
                <div className="bug-stat-card open">
                  <span className="bug-stat-label">Total Downloads / Views</span>
                  <strong className="bug-stat-value">{stats.totalViews.toLocaleString()}</strong>
                </div>
                <div className="bug-stat-card closed">
                  <span className="bug-stat-label">Total Likes</span>
                  <strong className="bug-stat-value">{stats.totalLikes.toLocaleString()}</strong>
                </div>
              </section>

              <section className="dev-panel-card">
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
