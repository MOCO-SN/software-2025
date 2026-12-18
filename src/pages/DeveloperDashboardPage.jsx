import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import { EditAppDialog, UploadAppDialog } from '../components/AppDialogs';
import EditProfileDialog from '../components/EditProfileDialog';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { appChildRef, appsRef, bugReportsRef, get, remove } from '../lib/firebase';
import {
  applyAvatarFallback,
  getAvatarByGender,
  getDeveloperProfileByUid,
  resolveUserAvatar,
  resolveUserDisplayName,
  resolveUserEmail,
} from '../lib/profileService';
import { updatePageSeo } from '../lib/seo';

const FALLBACK_ICON = '/assets/no_icon.gif';
const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'games', label: 'Games' },
  { id: 'social', label: 'Social' },
  { id: 'tools', label: 'Tools' },
  { id: 'entertainment', label: 'Entertainment' },
  { id: 'education', label: 'Education' },
];

function formatDate(ts) {
  if (!ts) return '—';
  try {
    return new Date(Number(ts)).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '—';
  }
}

export default function DeveloperDashboardPage() {
  const { user, userProfile, refreshUserProfile, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [myApps, setMyApps] = useState([]);
  const [relatedBugs, setRelatedBugs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sortBy, setSortBy] = useState('latest');
  const [deletingId, setDeletingId] = useState(null);
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [editingApp, setEditingApp] = useState(null);
  const [profile, setProfile] = useState(null);
  const [editProfileOpen, setEditProfileOpen] = useState(false);

  useEffect(() => {
    updatePageSeo({
      title: 'Developer Dashboard – MocoStore',
      description: 'Monitor downloads, likes, bug reports, and manage your published Android apps on MocoStore.',
      canonicalPath: '/dashboard',
      robots: 'noindex, nofollow',
    });
  }, []);

  const loadDashboardData = useCallback(async () => {
    if (!user?.uid) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const [appsSnap, bugsSnap, loadedProfile] = await Promise.all([
        get(appsRef),
        get(bugReportsRef),
        getDeveloperProfileByUid(user.uid).catch(() => null),
      ]);

      const ownedApps = [];
      appsSnap.forEach((child) => {
        const val = child.val();
        if (val && val.ownerUid === user.uid) {
          ownedApps.push({ id: child.key, ...val });
        }
      });

      const appIdSet = new Set(ownedApps.map((a) => a.id.toLowerCase()));
      const appNames = ownedApps.map((a) => (a.name || '').trim().toLowerCase()).filter(Boolean);

      const matchedBugs = [];
      bugsSnap.forEach((child) => {
        const val = child.val();
        if (!val) return;
        const refText = (val.appRef || '').trim().toLowerCase();
        if (!refText) return;

        const matchesId = Array.from(appIdSet).some((id) => refText.includes(id));
        const matchesName = appNames.some((name) => refText.includes(name));
        if (matchesId || matchesName) {
          matchedBugs.push({ id: child.key, ...val });
        }
      });

      matchedBugs.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
      setMyApps(ownedApps);
      setRelatedBugs(matchedBugs);
      setProfile(loadedProfile);
    } catch (err) {
      setErrorMsg(`Could not load developer dashboard: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, [user?.uid]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const stats = useMemo(() => {
    const totalApps = myApps.length;
    const totalViews = myApps.reduce((acc, app) => acc + Number(app.views || 0), 0);
    const totalLikes = myApps.reduce((acc, app) => acc + Number(app.likes || 0), 0);
    const openBugs = relatedBugs.filter((b) => (b.status || 'open').toLowerCase() !== 'closed').length;
    return { totalApps, totalViews, totalLikes, openBugs };
  }, [myApps, relatedBugs]);

  const filteredApps = useMemo(() => {
    let list = myApps.slice();

    if (categoryFilter !== 'all') {
      list = list.filter((a) => (a.category || '').toLowerCase() === categoryFilter);
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (a) =>
          (a.name || '').toLowerCase().includes(q) ||
          (a.category || '').toLowerCase().includes(q) ||
          (a.version || '').toLowerCase().includes(q) ||
          (a.id || '').toLowerCase().includes(q)
      );
    }

    if (sortBy === 'views') {
      list.sort((a, b) => Number(b.views || 0) - Number(a.views || 0));
    } else if (sortBy === 'likes') {
      list.sort((a, b) => Number(b.likes || 0) - Number(a.likes || 0));
    } else if (sortBy === 'az') {
      list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    } else {
      list.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
    }

    return list;
  }, [myApps, categoryFilter, searchQuery, sortBy]);

  const topPerformingApps = useMemo(() => {
    return myApps
      .slice()
      .sort((a, b) => Number(b.views || 0) - Number(a.views || 0))
      .slice(0, 5);
  }, [myApps]);

  const maxViews = useMemo(() => {
    return Math.max(...topPerformingApps.map((a) => Number(a.views || 0)), 1);
  }, [topPerformingApps]);

  const handleCopyShareLink = (appId) => {
    const shareUrl = `${window.location.origin}/app?id=${encodeURIComponent(appId)}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(shareUrl)
        .then(() => showToast('App link copied to clipboard!'))
        .catch(() => window.prompt('Copy app URL:', shareUrl));
    } else {
      window.prompt('Copy app URL:', shareUrl);
    }
  };

  const handleDeleteApp = async (app) => {
    if (!user?.uid || !app?.id) return;
    const confirmed = window.confirm(
      `Delete "${app.name || app.id}" permanently from MocoStore? This action cannot be undone.`
    );
    if (!confirmed) return;

    setDeletingId(app.id);
    try {
      const targetRef = appChildRef(app.id);
      const snap = await get(targetRef);
      const current = snap.val();
      if (!current || current.ownerUid !== user.uid) {
        throw new Error('You do not have permission to delete this app.');
      }

      await remove(targetRef);
      setMyApps((prev) => prev.filter((item) => item.id !== app.id));
      showToast(`Deleted "${app.name || app.id}".`);
    } catch (err) {
      showToast(`Could not delete app: ${err.message}`);
    } finally {
      setDeletingId(null);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      showToast('Signed out successfully.');
      navigate('/login', { replace: true });
    } catch {
      showToast('Failed to sign out.');
    }
  };

  const handleCopyProfileLink = () => {
    if (!profile?.username) return;
    const profileUrl = `${window.location.origin}/dev/${encodeURIComponent(profile.username)}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(profileUrl)
        .then(() => showToast('Public profile link copied!'))
        .catch(() => window.prompt('Copy public profile URL:', profileUrl));
    } else {
      window.prompt('Copy public profile URL:', profileUrl);
    }
  };

  const activeProfile = profile || userProfile;
  const displayName = resolveUserDisplayName(user, activeProfile, 'Developer');
  const displayEmail = resolveUserEmail(user);
  const avatarSrc = resolveUserAvatar(user, activeProfile);
  const fallbackAvatar = getAvatarByGender(activeProfile?.gender);

  return (
    <Layout searchRedirectPath="/apps">
      <main className="section">
        <div className="container">
          <div className="dev-dashboard">
            {/* Developer Header & Account Card */}
            <section className="dev-profile-banner">
              <div className="dev-profile-identity">
                <img
                  src={avatarSrc}
                  alt={displayName}
                  id="dashProfileAvatarImg"
                  className="dev-profile-photo"
                  referrerPolicy="no-referrer"
                  onError={(e) => applyAvatarFallback(e, fallbackAvatar)}
                />
                <div className="dev-profile-meta">
                  <div className="dev-role-badge">
                    <i className="fas fa-code" /> Developer Dashboard
                  </div>
                  <h1>Welcome back, {displayName}</h1>
                  <p>
                    {displayEmail || 'Authenticated Account'} • UID: <code>{user?.uid}</code>
                  </p>
                  <div className="dev-public-link-row">
                    {profile?.username ? (
                      <>
                        <Link
                          to={`/dev/${encodeURIComponent(profile.username)}`}
                          id="dashPublicProfileLink"
                          className="dev-public-url-chip"
                        >
                          <i className="fas fa-globe" /> /dev/{profile.username}
                        </Link>
                        <button
                          type="button"
                          id="dashCopyProfileBtn"
                          className="btn-pill-sm"
                          onClick={handleCopyProfileLink}
                        >
                          <i className="fas fa-copy" /> Copy Profile Link
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="dev-claim-link-btn"
                        onClick={() => setEditProfileOpen(true)}
                      >
                        <i className="fas fa-link" /> Claim your public /dev/username profile link
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="dev-profile-actions">
                <button
                  type="button"
                  className="btn-pill-sm primary"
                  id="dashNewAppBtn"
                  onClick={() => setUploadDialogOpen(true)}
                >
                  <i className="fas fa-plus" /> List New App
                </button>
                <button
                  type="button"
                  id="dashEditProfileBtn"
                  className="btn-pill-sm"
                  onClick={() => setEditProfileOpen(true)}
                >
                  <i className="fas fa-user-edit" /> Edit Profile
                </button>
                <button type="button" id="dashRefreshBtn" className="btn-pill-sm" onClick={loadDashboardData}>
                  <i className="fas fa-sync-alt" /> Refresh
                </button>
                <button type="button" id="dashLogoutBtn" className="btn-pill-sm danger" onClick={handleLogout}>
                  <i className="fas fa-sign-out-alt" /> Sign Out
                </button>
              </div>
            </section>

            {/* KPI Stats Grid */}
            <section className="bug-stats-grid" aria-label="Developer Summary Stats">
              <div className="bug-stat-card">
                <span className="bug-stat-label">Published Apps</span>
                <strong className="bug-stat-value" id="dashStatApps">
                  {stats.totalApps}
                </strong>
              </div>
              <div className="bug-stat-card open">
                <span className="bug-stat-label">Total Downloads / Views</span>
                <strong className="bug-stat-value" id="dashStatViews">
                  {stats.totalViews.toLocaleString()}
                </strong>
              </div>
              <div className="bug-stat-card closed">
                <span className="bug-stat-label">Total Likes</span>
                <strong className="bug-stat-value" id="dashStatLikes">
                  {stats.totalLikes.toLocaleString()}
                </strong>
              </div>
              <div className="bug-stat-card urgent">
                <span className="bug-stat-label">Open Bug Reports</span>
                <strong className="bug-stat-value" id="dashStatBugs">
                  {stats.openBugs}
                </strong>
              </div>
            </section>

            {errorMsg && (
              <div id="dashErrorBox" className="access-error-alert" style={{ marginBottom: '18px' }}>
                {errorMsg}
              </div>
            )}

            {/* Main Dashboard Content Grid */}
            <div className="dev-dashboard-grid">
              {/* Left Column: My Apps Management */}
              <section className="dev-panel-card">
                <div className="dev-panel-header">
                  <h2>
                    <i className="fas fa-layer-group" /> My Published Apps
                  </h2>
                  <span className="apps-count-pill">
                    {filteredApps.length} {filteredApps.length === 1 ? 'App' : 'Apps'}
                  </span>
                </div>

                {/* Search, Sort & Category Filters */}
                <div className="dev-apps-toolbar">
                  <div className="dev-search-box">
                    <i className="fas fa-search" />
                    <input
                      type="text"
                      id="dashSearchInput"
                      placeholder="Filter your apps by name, category, or ID..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>
                  <div className="sort-control">
                    <label htmlFor="dashSortSelect">
                      <i className="fas fa-sort-amount-down" /> Sort:
                    </label>
                    <select id="dashSortSelect" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                      <option value="latest">Latest First</option>
                      <option value="views">Most Downloads</option>
                      <option value="likes">Most Liked</option>
                      <option value="az">Name (A–Z)</option>
                    </select>
                  </div>
                </div>

                <div className="category-filter" style={{ marginBottom: '18px' }}>
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      className={`cat-btn${categoryFilter === cat.id ? ' active' : ''}`}
                      onClick={() => setCategoryFilter(cat.id)}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                {loading ? (
                  <div className="app-detail-loading" style={{ padding: '40px 20px', margin: 0 }}>
                    <div className="spinner" />
                    <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>
                      Loading your developer catalog...
                    </p>
                  </div>
                ) : filteredApps.length === 0 ? (
                  <div className="bug-empty-state">
                    <i className="fas fa-box-open" />
                    <h3>{myApps.length === 0 ? 'No apps published yet' : 'No matching apps'}</h3>
                    <p style={{ marginBottom: '16px' }}>
                      {myApps.length === 0
                        ? 'Publish your first Android APK to track views, likes, and manage releases.'
                        : 'Try clearing your search or category filter.'}
                    </p>
                    {myApps.length === 0 ? (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => setUploadDialogOpen(true)}
                      >
                        <i className="fas fa-plus-circle" /> List Your First App
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => {
                          setSearchQuery('');
                          setCategoryFilter('all');
                        }}
                      >
                        Clear Filters
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="dev-apps-list" id="dashAppsList">
                    {filteredApps.map((app) => (
                      <article className="dev-app-row" key={app.id} data-app-id={app.id}>
                        <div className="dev-app-main">
                          <img
                            src={app.iconUrl || FALLBACK_ICON}
                            alt={app.name || 'App'}
                            className="dev-app-icon"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = FALLBACK_ICON;
                            }}
                          />
                          <div className="dev-app-info">
                            <div className="dev-app-title-row">
                              <strong>{app.name || 'Untitled App'}</strong>
                              <span className="dev-cat-chip">{app.category || 'General'}</span>
                            </div>
                            <div className="dev-app-submeta">
                              <span>
                                <i className="fas fa-code-branch" /> v{app.version || '1.0.0'}
                              </span>
                              <span>
                                <i className="fas fa-weight-hanging" /> {app.size || 'N/A'}
                              </span>
                              <span>
                                <i className="fas fa-eye" /> {Number(app.views || 0).toLocaleString()}
                              </span>
                              <span>
                                <i className="fas fa-heart" /> {Number(app.likes || 0).toLocaleString()}
                              </span>
                              <span>
                                <i className="far fa-calendar-alt" /> {formatDate(app.updatedAt || app.createdAt)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="dev-app-actions">
                          <Link to={`/app?id=${encodeURIComponent(app.id)}`} className="btn-pill-sm" title="View public page">
                            <i className="fas fa-external-link-alt" /> View
                          </Link>
                          <button
                            type="button"
                            className="btn-pill-sm primary"
                            title="Edit app details"
                            onClick={() => setEditingApp(app)}
                          >
                            <i className="fas fa-edit" /> Edit
                          </button>
                          <button
                            type="button"
                            className="btn-pill-sm"
                            title="Copy share link"
                            onClick={() => handleCopyShareLink(app.id)}
                          >
                            <i className="fas fa-link" /> Share
                          </button>
                          <button
                            type="button"
                            className="btn-pill-sm danger"
                            disabled={deletingId === app.id}
                            onClick={() => handleDeleteApp(app)}
                          >
                            <i className={`fas ${deletingId === app.id ? 'fa-spinner fa-spin' : 'fa-trash-alt'}`} /> Delete
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>

              {/* Right Column: Analytics & App Bug Reports */}
              <aside className="dev-side-column">
                <section className="dev-panel-card">
                  <div className="dev-panel-header">
                    <h2>
                      <i className="fas fa-chart-bar" /> Top Downloads
                    </h2>
                  </div>

                  {topPerformingApps.length === 0 ? (
                    <p className="dev-muted-note">Publish apps to see download performance.</p>
                  ) : (
                    <div className="dev-analytics-bars">
                      {topPerformingApps.map((app) => {
                        const views = Number(app.views || 0);
                        const pct = Math.max(Math.round((views / maxViews) * 100), views > 0 ? 8 : 2);
                        return (
                          <div className="dev-bar-item" key={app.id}>
                            <div className="dev-bar-label">
                              <span>{app.name || 'Untitled'}</span>
                              <strong>{views.toLocaleString()}</strong>
                            </div>
                            <div className="dev-bar-track">
                              <div className="dev-bar-fill" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                <section className="dev-panel-card">
                  <div className="dev-panel-header">
                    <h2>
                      <i className="fas fa-bug" /> App Bug Reports
                    </h2>
                    <Link to="/bugreports" className="btn-pill-sm">
                      View All
                    </Link>
                  </div>

                  {relatedBugs.length === 0 ? (
                    <p className="dev-muted-note">No bug reports referencing your apps.</p>
                  ) : (
                    <div className="dev-bugs-mini-list">
                      {relatedBugs.slice(0, 5).map((bug) => {
                        const isClosed = (bug.status || 'open').toLowerCase() === 'closed';
                        return (
                          <div className="dev-bug-mini-item" key={bug.id}>
                            <div className="dev-bug-mini-top">
                              <span className={`bug-status-badge ${isClosed ? 'closed' : 'open'}`}>
                                {isClosed ? 'Closed' : 'Open'}
                              </span>
                              <span className={`bug-severity-badge ${(bug.severity || 'medium').toLowerCase()}`}>
                                {(bug.severity || 'medium').toUpperCase()}
                              </span>
                            </div>
                            <strong>{bug.title || 'Untitled Issue'}</strong>
                            <small>{bug.appRef}</small>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </aside>
            </div>
          </div>
        </div>
      </main>

      <UploadAppDialog
        open={uploadDialogOpen}
        user={user}
        onClose={() => setUploadDialogOpen(false)}
        onCreated={(created) => setMyApps((prev) => [created, ...prev])}
      />

      <EditAppDialog
        open={Boolean(editingApp)}
        app={editingApp}
        user={user}
        onClose={() => setEditingApp(null)}
        onUpdated={(updated) =>
          setMyApps((prev) => prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)))
        }
      />

      <EditProfileDialog
        open={editProfileOpen}
        user={user}
        profile={profile}
        onClose={() => setEditProfileOpen(false)}
        onSaved={(savedProfile) => {
          setProfile(savedProfile);
          refreshUserProfile(savedProfile);
          setMyApps((prev) =>
            prev.map((item) => ({
              ...item,
              ownerUsername: savedProfile.username,
            }))
          );
        }}
      />
    </Layout>
  );
}
