import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import { bugReportChildRef, bugReportsRef, get, remove, update } from '../lib/firebase';
import { hashAccessCode } from '../lib/hash';
import { updatePageSeo } from '../lib/seo';
import { useToast } from '../context/ToastContext';

const DEVELOPER_KEY_HASH = '48fb0285e98549c3109d5748fb0fa3a9559aee0e9d01e495b6fef2a923f1084f';
const DEV_SESSION_KEY = 'mocostore_bug_dev_unlocked';

const TYPE_LABELS = {
  'broken-link': 'Broken Download / APK Link',
  'app-info': 'Wrong App Info / Listing',
  'ui-bug': 'UI / Layout Bug',
  'search-filter': 'Search / Filter Issue',
  performance: 'Slow Loading / Performance',
  security: 'Security / Unsafe File',
  other: 'Other',
};

function normalizeStatus(status) {
  return (status || 'open').toLowerCase() === 'closed' ? 'closed' : 'open';
}

function formatDate(ts) {
  if (!ts) return 'Unknown';
  try {
    return new Date(Number(ts)).toLocaleString();
  } catch {
    return 'Unknown';
  }
}

export default function BugReportsPage() {
  const { showToast } = useToast();

  const [allReports, setAllReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [currentStatus, setCurrentStatus] = useState('all');
  const [currentSeverity, setCurrentSeverity] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [activeModalReportId, setActiveModalReportId] = useState(null);

  const [isDeveloperUnlocked, setIsDeveloperUnlocked] = useState(
    () => sessionStorage.getItem(DEV_SESSION_KEY) === 'true'
  );
  const [devModalOpen, setDevModalOpen] = useState(false);
  const [devKeyInput, setDevKeyInput] = useState('');
  const [showDevKey, setShowDevKey] = useState(false);
  const [devKeyError, setDevKeyError] = useState('');

  useEffect(() => {
    updatePageSeo({
      title: 'Bug Reports Preview – MocoStore',
      description: 'Preview submitted bug reports, mark fixed bugs as closed, or delete resolved reports on MocoStore.',
      canonicalPath: '/bugreports',
      robots: 'noindex, nofollow',
    });
  }, []);

  const loadBugReports = useCallback(async () => {
    setErrorMsg('');
    setLoading(true);
    try {
      const snapshot = await get(bugReportsRef);
      const list = [];
      let order = 0;
      snapshot.forEach((child) => {
        list.push({ id: child.key, _order: order++, ...child.val() });
      });

      list.sort((a, b) => {
        const sa = normalizeStatus(a.status) === 'open' ? 0 : 1;
        const sb = normalizeStatus(b.status) === 'open' ? 0 : 1;
        if (sa !== sb) return sa - sb;
        const ta = Number(a.createdAt || 0);
        const tb = Number(b.createdAt || 0);
        if (ta !== tb) return tb - ta;
        return b._order - a._order;
      });

      setAllReports(list);
    } catch (err) {
      setErrorMsg(`Could not load bug reports: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBugReports();
  }, [loadBugReports]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (devModalOpen) {
          setDevModalOpen(false);
        } else if (activeModalReportId) {
          setActiveModalReportId(null);
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [devModalOpen, activeModalReportId]);

  const stats = useMemo(() => {
    const total = allReports.length;
    const open = allReports.filter((r) => normalizeStatus(r.status) === 'open').length;
    const closed = total - open;
    const urgent = allReports.filter((r) => {
      const sev = (r.severity || 'medium').toLowerCase();
      return normalizeStatus(r.status) === 'open' && (sev === 'high' || sev === 'critical');
    }).length;
    return { total, open, closed, urgent };
  }, [allReports]);

  const filteredReports = useMemo(() => {
    return allReports.filter((report) => {
      const status = normalizeStatus(report.status);
      const sev = (report.severity || 'medium').toLowerCase();

      if (currentStatus !== 'all' && status !== currentStatus) return false;
      if (currentSeverity !== 'all' && sev !== currentSeverity) return false;

      const q = searchQuery.trim().toLowerCase();
      if (q) {
        const hay = [
          report.id,
          report.title,
          report.description,
          report.appRef,
          report.reporter,
          report.environment,
          TYPE_LABELS[report.type] || report.type,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allReports, currentStatus, currentSeverity, searchQuery]);

  const activeModalReport = useMemo(
    () => allReports.find((r) => r.id === activeModalReportId) || null,
    [allReports, activeModalReportId]
  );

  const toggleBugStatus = async (reportId) => {
    const report = allReports.find((r) => r.id === reportId);
    if (!report) return;
    const current = normalizeStatus(report.status);
    const nextStatus = current === 'closed' ? 'open' : 'closed';
    const updates = nextStatus === 'closed' ? { status: 'closed', closedAt: Date.now() } : { status: 'open', closedAt: null };

    try {
      await update(bugReportChildRef(reportId), updates);
      setAllReports((prev) =>
        prev.map((item) => (item.id === reportId ? { ...item, status: nextStatus, closedAt: updates.closedAt } : item))
      );
      showToast(nextStatus === 'closed' ? 'Bug marked as fixed and closed!' : 'Bug reopened.');
    } catch (err) {
      setErrorMsg(`Could not update bug status: ${err.message}`);
    }
  };

  const openDevModal = () => {
    setDevKeyError('');
    setDevKeyInput('');
    setShowDevKey(false);
    setDevModalOpen(true);
  };

  const deleteBugReport = async (reportId) => {
    if (!isDeveloperUnlocked) {
      openDevModal();
      return;
    }
    const report = allReports.find((r) => r.id === reportId);
    if (!report) return;

    const confirmed = window.confirm(`Delete bug report "${report.title || reportId}" permanently?`);
    if (!confirmed) return;

    try {
      await remove(bugReportChildRef(reportId));
      setAllReports((prev) => prev.filter((r) => r.id !== reportId));
      if (activeModalReportId === reportId) {
        setActiveModalReportId(null);
      }
      showToast('Bug report deleted.');
    } catch (err) {
      setErrorMsg(`Could not delete bug report: ${err.message}`);
    }
  };

  const handleDevAccessClick = () => {
    if (isDeveloperUnlocked) {
      setIsDeveloperUnlocked(false);
      sessionStorage.removeItem(DEV_SESSION_KEY);
      showToast('Developer mode locked.');
    } else {
      openDevModal();
    }
  };

  const handleDevUnlockSubmit = (e) => {
    e.preventDefault();
    const entered = devKeyInput.trim().toLowerCase();
    if (!entered) {
      setDevKeyError('Please enter the developer key.');
      return;
    }
    if (hashAccessCode(entered) !== DEVELOPER_KEY_HASH) {
      setDevKeyError('Invalid developer key.');
      return;
    }
    setIsDeveloperUnlocked(true);
    sessionStorage.setItem(DEV_SESSION_KEY, 'true');
    setDevModalOpen(false);
    showToast('Developer mode unlocked — delete option enabled.');
  };

  return (
    <Layout
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      onSearchSubmit={setSearchQuery}
      searchPlaceholder="Search bug reports..."
    >
      <main className="section">
        <div className="container">
          <div className="bug-dashboard">
            <div className="all-apps-toolbar">
              <div className="all-apps-heading">
                <h1>
                  <i className="fas fa-clipboard-list" /> Bug Reports Preview
                </h1>
                <span className="apps-count-pill" id="reportsCountBadge">
                  {loading
                    ? 'Loading...'
                    : `${filteredReports.length} ${filteredReports.length === 1 ? 'Report' : 'Reports'}`}
                </span>
              </div>
              <div className="all-apps-actions">
                <button
                  type="button"
                  id="devAccessBtn"
                  className={`btn-pill-sm${isDeveloperUnlocked ? ' success' : ''}`}
                  onClick={handleDevAccessClick}
                >
                  {isDeveloperUnlocked ? (
                    <>
                      <i className="fas fa-unlock" /> Developer Active (Lock)
                    </>
                  ) : (
                    <>
                      <i className="fas fa-user-shield" /> Developer Mode
                    </>
                  )}
                </button>
                <button type="button" id="refreshReportsBtn" className="btn-pill-sm" onClick={loadBugReports}>
                  <i className="fas fa-sync-alt" /> Refresh
                </button>
                <Link to="/bugreport" className="btn-pill-sm primary">
                  <i className="fas fa-plus" /> Submit Bug Report
                </Link>
              </div>
            </div>

            <div className="bug-stats-grid">
              <div className="bug-stat-card">
                <span className="bug-stat-label">Total Reports</span>
                <strong className="bug-stat-value" id="statTotal">
                  {stats.total}
                </strong>
              </div>
              <div className="bug-stat-card open">
                <span className="bug-stat-label">Open Bugs</span>
                <strong className="bug-stat-value" id="statOpen">
                  {stats.open}
                </strong>
              </div>
              <div className="bug-stat-card closed">
                <span className="bug-stat-label">Fixed / Closed</span>
                <strong className="bug-stat-value" id="statClosed">
                  {stats.closed}
                </strong>
              </div>
              <div className="bug-stat-card urgent">
                <span className="bug-stat-label">High / Critical (Open)</span>
                <strong className="bug-stat-value" id="statUrgent">
                  {stats.urgent}
                </strong>
              </div>
            </div>

            <div className="bug-controls-bar">
              <div className="category-filter" id="statusFilterGroup">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'open', label: 'Open' },
                  { id: 'closed', label: 'Fixed / Closed' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`cat-btn${currentStatus === item.id ? ' active' : ''}`}
                    data-status={item.id}
                    onClick={() => setCurrentStatus(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="sort-control">
                <label htmlFor="severityFilter">
                  <i className="fas fa-filter" /> Severity:
                </label>
                <select
                  id="severityFilter"
                  value={currentSeverity}
                  onChange={(e) => setCurrentSeverity(e.target.value)}
                >
                  <option value="all">All Severities</option>
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
            </div>

            {errorMsg && (
              <div id="bugReportsError" className="access-error-alert" style={{ marginBottom: '16px' }}>
                {errorMsg}
              </div>
            )}

            <div id="bugReportsList" className="bug-reports-list">
              {loading ? (
                [0, 1, 2].map((idx) => (
                  <div className="skeleton-card" style={{ padding: '20px' }} key={idx}>
                    <div className="skeleton skeleton-text" style={{ width: '45%', height: '16px' }} />
                    <div className="skeleton skeleton-text" style={{ width: '85%' }} />
                    <div className="skeleton skeleton-text short" />
                  </div>
                ))
              ) : filteredReports.length === 0 ? (
                <div className="bug-empty-state">
                  <i className="fas fa-check-double" />
                  <h3>No bug reports found</h3>
                  <p>
                    {allReports.length === 0
                      ? 'No bug reports have been submitted yet.'
                      : 'No reports match the current filters.'}
                  </p>
                </div>
              ) : (
                filteredReports.map((report) => {
                  const status = normalizeStatus(report.status);
                  const isClosed = status === 'closed';
                  const sev = (report.severity || 'medium').toLowerCase();
                  const typeLabel = TYPE_LABELS[report.type] || report.type || 'General';

                  return (
                    <article
                      className={`bug-report-card${isClosed ? ' is-closed' : ''}`}
                      data-id={report.id}
                      key={report.id}
                    >
                      <div className="bug-card-top">
                        <div className="bug-card-badges">
                          <span className={`bug-status-badge ${status}`}>
                            <i className={`fas ${isClosed ? 'fa-check-circle' : 'fa-dot-circle'}`} />{' '}
                            {isClosed ? 'Fixed / Closed' : 'Open'}
                          </span>
                          <span className={`bug-severity-badge ${sev}`}>{sev.toUpperCase()}</span>
                          <span className="bug-type-pill">{typeLabel}</span>
                        </div>
                        <span className="bug-card-date">
                          <i className="far fa-clock" /> {formatDate(report.createdAt)}
                        </span>
                      </div>

                      <h3 className="bug-card-title">{report.title || 'Untitled Bug Report'}</h3>
                      <p className="bug-card-desc">{report.description || 'No description provided.'}</p>

                      <div className="bug-card-meta">
                        {report.appRef && (
                          <span>
                            <i className="fas fa-mobile-alt" /> App: <strong>{report.appRef}</strong>
                          </span>
                        )}
                        {report.environment && (
                          <span>
                            <i className="fas fa-laptop-code" /> {report.environment}
                          </span>
                        )}
                        {report.reporter && (
                          <span>
                            <i className="fas fa-user" /> {report.reporter}
                          </span>
                        )}
                        <span>
                          <i className="fas fa-hashtag" /> <code>{report.id}</code>
                        </span>
                      </div>

                      <div className="bug-card-actions">
                        <button
                          type="button"
                          className="btn-pill-sm preview-bug-btn"
                          onClick={() => setActiveModalReportId(report.id)}
                        >
                          <i className="fas fa-eye" /> Preview
                        </button>
                        <button
                          type="button"
                          className={`btn-pill-sm ${isClosed ? '' : 'success'} toggle-bug-status-btn`}
                          onClick={() => toggleBugStatus(report.id)}
                        >
                          <i className={`fas ${isClosed ? 'fa-redo' : 'fa-check'}`} />{' '}
                          {isClosed ? 'Reopen Bug' : 'Close Bug (Fixed)'}
                        </button>
                        {isDeveloperUnlocked && (
                          <button
                            type="button"
                            className="btn-pill-sm danger delete-bug-btn"
                            onClick={() => deleteBugReport(report.id)}
                          >
                            <i className="fas fa-trash-alt" /> Delete
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Bug Report Preview Modal */}
      <div
        className={`modal-overlay${activeModalReport ? ' active' : ''}`}
        id="bugPreviewModal"
        aria-hidden={!activeModalReport}
        onClick={(e) => {
          if (e.target === e.currentTarget) setActiveModalReportId(null);
        }}
      >
        {activeModalReport && (() => {
          const status = normalizeStatus(activeModalReport.status);
          const isClosed = status === 'closed';
          const sev = (activeModalReport.severity || 'medium').toLowerCase();
          const typeLabel = TYPE_LABELS[activeModalReport.type] || activeModalReport.type || 'General';

          return (
            <div className="modal bug-preview-modal" role="dialog" aria-modal="true" aria-labelledby="modalBugTitle">
              <button
                type="button"
                className="modal-close"
                id="closeBugModalBtn"
                aria-label="Close preview"
                onClick={() => setActiveModalReportId(null)}
              >
                <i className="fas fa-times" />
              </button>
              <div className="modal-content">
                <div className="bug-modal-badges" id="modalBugBadges">
                  <span className={`bug-status-badge ${status}`}>
                    <i className={`fas ${isClosed ? 'fa-check-circle' : 'fa-dot-circle'}`} />{' '}
                    {isClosed ? 'Fixed / Closed' : 'Open'}
                  </span>
                  <span className={`bug-severity-badge ${sev}`}>{sev.toUpperCase()}</span>
                  <span className="bug-type-pill">{typeLabel}</span>
                </div>
                <h2 className="modal-name" id="modalBugTitle">
                  {activeModalReport.title || 'Untitled Bug Report'}
                </h2>
                <p className="bug-modal-id">
                  Report ID: <code id="modalBugId">{activeModalReport.id}</code>
                </p>

                <div className="bug-modal-meta" id="modalBugMeta">
                  <div>
                    <span>Related App</span>
                    <strong>{activeModalReport.appRef || 'Not specified'}</strong>
                  </div>
                  <div>
                    <span>Device / Browser</span>
                    <strong>{activeModalReport.environment || 'Not specified'}</strong>
                  </div>
                  <div>
                    <span>Reporter</span>
                    <strong>{activeModalReport.reporter || 'Anonymous'}</strong>
                  </div>
                  <div>
                    <span>Submitted</span>
                    <strong>{formatDate(activeModalReport.createdAt)}</strong>
                  </div>
                  {isClosed && activeModalReport.closedAt && (
                    <div>
                      <span>Closed / Fixed At</span>
                      <strong>{formatDate(activeModalReport.closedAt)}</strong>
                    </div>
                  )}
                  {activeModalReport.pageUrl && (
                    <div>
                      <span>Submitted From</span>
                      <strong>{activeModalReport.pageUrl}</strong>
                    </div>
                  )}
                </div>

                <div className="bug-modal-desc-box">
                  <h4>
                    <i className="fas fa-align-left" /> Details &amp; Steps to Reproduce
                  </h4>
                  <p id="modalBugDesc">{activeModalReport.description || 'No description provided.'}</p>
                </div>

                <div className="bug-modal-actions">
                  <button
                    type="button"
                    id="modalToggleStatusBtn"
                    className="btn btn-primary"
                    onClick={() => toggleBugStatus(activeModalReport.id)}
                  >
                    {isClosed ? (
                      <>
                        <i className="fas fa-redo" /> Reopen Bug
                      </>
                    ) : (
                      <>
                        <i className="fas fa-check-circle" /> Mark Fixed &amp; Close
                      </>
                    )}
                  </button>
                  {isDeveloperUnlocked && (
                    <button
                      type="button"
                      id="modalDeleteBugBtn"
                      className="btn btn-danger"
                      onClick={() => deleteBugReport(activeModalReport.id)}
                    >
                      <i className="fas fa-trash-alt" /> Delete Bug
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Developer Verification Modal */}
      <div
        className={`modal-overlay${devModalOpen ? ' active' : ''}`}
        id="devUnlockModal"
        aria-hidden={!devModalOpen}
        onClick={(e) => {
          if (e.target === e.currentTarget) setDevModalOpen(false);
        }}
      >
        <div className="modal" style={{ maxWidth: '440px' }} role="dialog" aria-modal="true" aria-labelledby="devUnlockTitle">
          <button
            type="button"
            className="modal-close"
            id="closeDevModalBtn"
            aria-label="Close developer verification"
            onClick={() => setDevModalOpen(false)}
          >
            <i className="fas fa-times" />
          </button>
          <div className="modal-content">
            <h2 className="modal-name" id="devUnlockTitle" style={{ fontSize: '20px' }}>
              <i className="fas fa-user-shield" style={{ color: 'var(--accent)' }} /> Developer Verification
            </h2>
            <p className="modal-description" style={{ margin: 0 }}>
              Enter the developer key to enable deleting bug reports.
            </p>

            <form id="devUnlockForm" className="upload-form" onSubmit={handleDevUnlockSubmit}>
              <div className="form-group">
                <label htmlFor="devKeyInput">
                  <i className="fas fa-key" /> Developer Key *
                </label>
                <div className="input-with-actions">
                  <input
                    type={showDevKey ? 'text' : 'password'}
                    id="devKeyInput"
                    placeholder="Enter developer key"
                    autoComplete="off"
                    value={devKeyInput}
                    onChange={(e) => setDevKeyInput(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    id="toggleDevKeyBtn"
                    className="btn-inline-icon"
                    title="Show/Hide Key"
                    aria-label="Toggle developer key visibility"
                    onClick={() => setShowDevKey((prev) => !prev)}
                  >
                    <i className={`fas ${showDevKey ? 'fa-eye-slash' : 'fa-eye'}`} />
                  </button>
                </div>
              </div>

              {devKeyError && (
                <div id="devKeyError" className="access-error-alert">
                  {devKeyError}
                </div>
              )}

              <div className="form-actions">
                <button type="submit" id="verifyDevKeyBtn" className="btn btn-primary">
                  <i className="fas fa-unlock-alt" /> Unlock Delete Option
                </button>
                <button
                  type="button"
                  id="cancelDevUnlockBtn"
                  className="btn btn-secondary"
                  onClick={() => setDevModalOpen(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </Layout>
  );
}
