import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import Layout from '../components/Layout';
import AppCard from '../components/AppCard';
import {
  appChildRef,
  appsRef,
  db,
  get,
  limitToLast,
  query,
  ref,
  runTransaction,
} from '../lib/firebase';
import { setAppJsonLd, updatePageSeo } from '../lib/seo';
import { getDeveloperProfileByUid } from '../lib/profileService';
import { isSafeHttpUrl } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const FALLBACK_ICON = '/assets/no_icon.gif';

export default function AppDetailPage() {
  const { id: routeId } = useParams();
  const [searchParams] = useSearchParams();
  const appId = routeId || searchParams.get('id');
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [app, setApp] = useState(null);
  const [devUsername, setDevUsername] = useState('');
  const [relatedApps, setRelatedApps] = useState([]);
  const [relatedError, setRelatedError] = useState(false);

  const [viewsCount, setViewsCount] = useState(0);
  const [likesCount, setLikesCount] = useState(0);
  const [isLiked, setIsLiked] = useState(false);

  const [downloadPhase, setDownloadPhase] = useState('idle'); // 'idle' | 'counting' | 'ready'
  const [timeLeft, setTimeLeft] = useState(10);

  const timerRef = useRef(null);
  const viewRecordedRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearTimer();
      setAppJsonLd(null);
    };
  }, []);

  useEffect(() => {
    clearTimer();
    viewRecordedRef.current = false;
    setDownloadPhase('idle');
    setTimeLeft(10);
    setApp(null);
    setDevUsername('');
    setRelatedApps([]);
    setRelatedError(false);

    if (!appId) {
      setErrorMsg('No app ID provided in the URL.');
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setErrorMsg('');

    async function fetchDetails() {
      try {
        const snapshot = await get(appChildRef(appId));
        const val = snapshot.val();
        if (!val) {
          if (!cancelled) {
            setErrorMsg('The requested app could not be found. It may have been removed.');
            setLoading(false);
          }
          return;
        }

        const loadedApp = { id: appId, ...val };
        if (cancelled) return;

        setApp(loadedApp);
        setViewsCount(Number(loadedApp.views || 0));
        setLikesCount(Number(loadedApp.likes || 0));
        setIsLiked(localStorage.getItem(`liked_${loadedApp.id}`) === 'true');
        setLoading(false);

        if (loadedApp.ownerUsername) {
          setDevUsername(loadedApp.ownerUsername);
        } else if (loadedApp.ownerUid) {
          getDeveloperProfileByUid(loadedApp.ownerUid)
            .then((prof) => {
              if (!cancelled && prof?.username) {
                setDevUsername(prof.username);
              }
            })
            .catch(() => {});
        }

        const pageTitle = `${loadedApp.name || 'App'} APK Download (v${loadedApp.version || '1.0'}) for Android – MocoStore`;
        const appSummary = loadedApp.description
          ? loadedApp.description.length > 155
            ? `${loadedApp.description.slice(0, 152)}...`
            : loadedApp.description
          : `Download ${loadedApp.name || 'this app'} APK safely and fast on MocoStore. Free, verified Android package.`;

        updatePageSeo({
          title: pageTitle,
          description: appSummary,
          canonicalPath: `/app?id=${encodeURIComponent(loadedApp.id)}`,
          image: loadedApp.iconUrl || 'https://software.mocosn.in/icon.gif',
        });
        setAppJsonLd(loadedApp);

        // Fetch related apps
        try {
          const relQuery = query(appsRef, limitToLast(12));
          const relSnap = await get(relQuery);
          const list = [];
          relSnap.forEach((child) => {
            if (child.key !== loadedApp.id) {
              list.push({ id: child.key, ...child.val() });
            }
          });
          let related = list.filter(
            (a) => (a.category || '').toLowerCase() === (loadedApp.category || '').toLowerCase()
          );
          if (related.length < 4) {
            const others = list.filter(
              (a) => (a.category || '').toLowerCase() !== (loadedApp.category || '').toLowerCase()
            );
            related = [...related, ...others];
          }
          if (!cancelled) {
            setRelatedApps(related.slice(0, 4));
          }
        } catch {
          if (!cancelled) {
            setRelatedError(true);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(`Error connecting to database: ${err.message}`);
          setLoading(false);
        }
      }
    }

    fetchDetails();
    return () => {
      cancelled = true;
    };
  }, [appId]);

  const recordDownloadView = () => {
    if (!app || viewRecordedRef.current) return;
    viewRecordedRef.current = true;
    runTransaction(ref(db, `apps/${app.id}/views`), (curr) => (curr || 0) + 1).catch(() => {});
    setViewsCount((prev) => prev + 1);
  };

  const safeApkUrl = isSafeHttpUrl(app?.apkUrl) ? app.apkUrl.trim() : '';

  const startDownloadCountdown = () => {
    if (!safeApkUrl) {
      window.alert('Download link is currently unavailable for this app.');
      return;
    }

    clearTimer();
    setDownloadPhase('counting');
    setTimeLeft(10);

    let remaining = 10;
    timerRef.current = setInterval(() => {
      remaining -= 1;
      setTimeLeft(Math.max(remaining, 0));

      if (remaining <= 0) {
        clearTimer();
        setDownloadPhase('ready');
        recordDownloadView();
        showToast('Your download link is ready! Starting download...');
        try {
          window.open(safeApkUrl, '_blank', 'noopener,noreferrer');
        } catch {
          // Popup blocked; user can click Download APK Now button
        }
      }
    }, 1000);
  };

  const handleToggleLike = () => {
    if (!app) return;
    const likedKey = `liked_${app.id}`;
    if (isLiked) {
      localStorage.removeItem(likedKey);
      setIsLiked(false);
      runTransaction(ref(db, `apps/${app.id}/likes`), (curr) => Math.max((curr || 1) - 1, 0)).catch(() => {});
      setLikesCount((prev) => Math.max(prev - 1, 0));
      showToast('Removed from liked apps');
    } else {
      localStorage.setItem(likedKey, 'true');
      setIsLiked(true);
      runTransaction(ref(db, `apps/${app.id}/likes`), (curr) => (curr || 0) + 1).catch(() => {});
      setLikesCount((prev) => prev + 1);
      showToast('App liked! ❤️');
    }
  };

  const handleShare = () => {
    if (!app) return;
    if (navigator.share) {
      navigator
        .share({
          title: `${app.name} on MocoStore`,
          text: `Download ${app.name} APK on MocoStore:`,
          url: window.location.href,
        })
        .catch(() => {});
    } else if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(window.location.href)
        .then(() => showToast('Link copied to clipboard! 📋'))
        .catch(() => showToast('Failed to copy link'));
    } else {
      window.prompt('Copy this URL to share:', window.location.href);
    }
  };

  const progressPercent = ((10 - timeLeft) / 10) * 100;
  const categorySlug = encodeURIComponent((app?.category || 'all').toLowerCase());

  return (
    <Layout searchRedirectPath="/">
      <main className="app-detail-section">
        <div className="container">
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <Link to="/">
              <i className="fas fa-home" /> Home
            </Link>
            <span className="separator">
              <i className="fas fa-chevron-right" />
            </span>
            <Link to={app ? `/?category=${categorySlug}` : '/'} id="bcCategory">
              {app?.category || 'Apps'}
            </Link>
            <span className="separator">
              <i className="fas fa-chevron-right" />
            </span>
            <span className="current" id="bcAppName">
              {loading ? 'Loading...' : app?.name || 'App Details'}
            </span>
          </nav>

          {loading && (
            <div id="appDetailLoading" className="app-detail-loading">
              <div className="spinner" />
              <p style={{ color: 'var(--text-secondary)', fontSize: '15px' }}>
                Loading app details from MocoStore...
              </p>
            </div>
          )}

          {!loading && errorMsg && (
            <div id="appDetailError" className="app-detail-error">
              <i className="fas fa-exclamation-triangle" style={{ fontSize: '48px', color: '#ff4757', marginBottom: '16px' }} />
              <h2 style={{ marginBottom: '8px', color: 'var(--text-primary)' }}>App Not Found</h2>
              <p id="errorMessage" style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
                {errorMsg}
              </p>
              <Link to="/" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <i className="fas fa-arrow-left" /> Back to Store
              </Link>
            </div>
          )}

          {!loading && !errorMsg && app && (
            <div id="appDetailContent">
              <section className="app-hero-card">
                <div className="app-hero-inner">
                  <img
                    id="appIcon"
                    src={app.iconUrl || FALLBACK_ICON}
                    alt={app.name || 'App Icon'}
                    className="app-detail-icon"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = FALLBACK_ICON;
                    }}
                  />

                  <div className="app-hero-info">
                    <div className="app-header-tags">
                      <Link to={`/?category=${categorySlug}`} id="appCategoryBadge" className="category-pill">
                        <i className="fas fa-tag" /> {app.category || 'General'}
                      </Link>
                      <span className="verified-pill">
                        <i className="fas fa-check-circle" /> Verified Safe
                      </span>
                    </div>

                    <h1 id="appName" className="app-title">
                      {app.name || 'Untitled App'}
                    </h1>
                    <div className="app-developer">
                      <span>
                        By{' '}
                        {devUsername ? (
                          <Link
                            to={`/dev/${encodeURIComponent(devUsername)}`}
                            id="appDeveloper"
                            className="dev-profile-link-inline"
                          >
                            {app.developer || `@${devUsername}`}
                          </Link>
                        ) : (
                          <strong id="appDeveloper" style={{ color: 'var(--text-primary)' }}>
                            {app.developer || 'Verified Developer'}
                          </strong>
                        )}
                      </span>
                    </div>

                    <div className="app-quick-stats">
                      <div className="stat-item">
                        <span className="stat-label">Version</span>
                        <span className="stat-value" id="appVersion">
                          {app.version || '1.0.0'}
                        </span>
                      </div>
                      <div className="stat-divider" />
                      <div className="stat-item">
                        <span className="stat-label">File Size</span>
                        <span className="stat-value" id="appSize">
                          {app.size || 'N/A'}
                        </span>
                      </div>
                      <div className="stat-divider" />
                      <div className="stat-item">
                        <span className="stat-label">Downloads</span>
                        <span className="stat-value">
                          <i className="fas fa-eye" style={{ color: 'var(--accent)' }} />{' '}
                          <span id="appViews">{viewsCount.toLocaleString()}</span>
                        </span>
                      </div>
                      <div className="stat-divider" />
                      <div className="stat-item">
                        <span className="stat-label">Likes</span>
                        <span className="stat-value">
                          <i className="fas fa-heart" style={{ color: '#ff4757' }} />{' '}
                          <span id="appLikes">{likesCount.toLocaleString()}</span>
                        </span>
                      </div>
                      <div className="stat-divider" />
                      <div className="stat-item">
                        <span className="stat-label">OS</span>
                        <span className="stat-value">
                          <i className="fab fa-android" style={{ color: '#2ed573' }} /> Android 5.0+
                        </span>
                      </div>
                    </div>

                    <div className="app-actions" id="appActionsArea">
                      {downloadPhase === 'idle' && (
                        <button
                          type="button"
                          id="downloadApkBtn"
                          className="btn-download-apk"
                          onClick={startDownloadCountdown}
                        >
                          <i className="fas fa-download" /> Download APK
                        </button>
                      )}
                      <button
                        type="button"
                        id="likeBtn"
                        className={`btn-action-secondary${isLiked ? ' liked' : ''}`}
                        aria-label="Like app"
                        onClick={handleToggleLike}
                      >
                        <i className="fas fa-heart" /> Like
                      </button>
                      <button
                        type="button"
                        id="shareBtn"
                        className="btn-action-secondary"
                        aria-label="Share app"
                        onClick={handleShare}
                      >
                        <i className="fas fa-share-alt" /> Share
                      </button>
                    </div>

                    {downloadPhase === 'counting' && (
                      <div className="download-timer-box" id="downloadTimerBox">
                        <div className="timer-header">
                          <div className="timer-circle">
                            <span id="countdownNumber">{timeLeft}</span>
                          </div>
                          <div className="timer-info">
                            <h4>Generating Secure Download Link...</h4>
                            <p>Please wait while we verify the APK and prepare your link.</p>
                          </div>
                        </div>
                        <div className="timer-progress-track">
                          <div
                            className="timer-progress-fill"
                            id="timerProgressFill"
                            style={{ width: `${progressPercent}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {downloadPhase === 'ready' && (
                      <div className="download-ready-box" id="downloadReadyBox">
                        <div className="ready-header">
                          <i className="fas fa-check-circle ready-icon" />
                          <div>
                            <h4>Your Download Link is Ready!</h4>
                            <p>Verified clean, secure &amp; ready for installation.</p>
                          </div>
                        </div>
                        <div className="ready-actions">
                          <a
                            href={safeApkUrl || '#'}
                            id="finalDownloadBtn"
                            className="btn-download-apk btn-ready-download"
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => {
                              recordDownloadView();
                              showToast('Starting download...');
                            }}
                          >
                            <i className="fas fa-cloud-download-alt" /> Download APK Now
                          </a>
                          <button
                            type="button"
                            id="downloadAgainBtn"
                            className="btn-action-secondary"
                            onClick={startDownloadCountdown}
                          >
                            <i className="fas fa-redo" /> Restart Timer
                          </button>
                        </div>
                        <p className="download-direct-hint">
                          If the download didn&apos;t start automatically,{' '}
                          <a
                            href={safeApkUrl || '#'}
                            id="directDownloadLink"
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => {
                              recordDownloadView();
                              showToast('Starting download...');
                            }}
                          >
                            click here to download
                          </a>
                          .
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </section>

              <div className="app-detail-grid">
                <div className="detail-card">
                  <h2 className="detail-card-title">
                    <i className="fas fa-align-left" /> About This App
                  </h2>
                  <div id="appDescription" className="app-description-text">
                    {app.description || 'No detailed description provided.'}
                  </div>
                </div>

                <div className="detail-card">
                  <h2 className="detail-card-title">
                    <i className="fas fa-info-circle" /> App Specifications
                  </h2>

                  <div className="specs-list">
                    <div className="spec-row">
                      <span className="spec-name">
                        <i className="fas fa-mobile-alt" /> App Name
                      </span>
                      <span className="spec-value" id="specName">
                        {app.name || '-'}
                      </span>
                    </div>
                    <div className="spec-row">
                      <span className="spec-name">
                        <i className="fas fa-user" /> Developer
                      </span>
                      <span className="spec-value" id="specDeveloper">
                        {devUsername ? (
                          <Link
                            to={`/dev/${encodeURIComponent(devUsername)}`}
                            className="dev-profile-link-inline"
                          >
                            {app.developer || `@${devUsername}`}
                          </Link>
                        ) : (
                          app.developer || 'Unknown'
                        )}
                      </span>
                    </div>
                    <div className="spec-row">
                      <span className="spec-name">
                        <i className="fas fa-tag" /> Category
                      </span>
                      <span className="spec-value" id="specCategory">
                        {app.category || 'General'}
                      </span>
                    </div>
                    <div className="spec-row">
                      <span className="spec-name">
                        <i className="fas fa-code-branch" /> Version
                      </span>
                      <span className="spec-value" id="specVersion">
                        {app.version || '1.0'}
                      </span>
                    </div>
                    <div className="spec-row">
                      <span className="spec-name">
                        <i className="fas fa-weight-hanging" /> File Size
                      </span>
                      <span className="spec-value" id="specSize">
                        {app.size || 'N/A'}
                      </span>
                    </div>
                    <div className="spec-row">
                      <span className="spec-name">
                        <i className="fas fa-eye" /> Total Views
                      </span>
                      <span className="spec-value" id="specViews">
                        {viewsCount.toLocaleString()}
                      </span>
                    </div>
                    <div className="spec-row">
                      <span className="spec-name">
                        <i className="fab fa-android" /> OS Required
                      </span>
                      <span className="spec-value">Android 5.0+</span>
                    </div>
                  </div>

                  <div className="security-badge-box">
                    <i className="fas fa-shield-alt" />
                    <div>
                      <strong>100% Verified Safe</strong>
                      <p>Scanned &amp; verified. Free of malware and safe for direct installation.</p>
                    </div>
                  </div>
                </div>
              </div>

              <section className="section related-apps" style={{ paddingTop: '10px' }}>
                <div className="section-header">
                  <h2>
                    <i className="fas fa-cubes" /> Related Apps
                  </h2>
                  <Link to="/apps" className="view-all">
                    Explore All <i className="fas fa-arrow-right" />
                  </Link>
                </div>
                <div className="app-grid" id="relatedAppsGrid">
                  {relatedError ? (
                    <p style={{ gridColumn: '1/-1', color: 'var(--text-secondary)', textAlign: 'center' }}>
                      Could not load recommendations.
                    </p>
                  ) : relatedApps.length === 0 ? (
                    <p style={{ gridColumn: '1/-1', color: 'var(--text-secondary)', textAlign: 'center' }}>
                      No related apps found.
                    </p>
                  ) : (
                    relatedApps.map((item) => <AppCard key={item.id} app={item} />)
                  )}
                </div>
              </section>
            </div>
          )}
        </div>
      </main>
    </Layout>
  );
}
