import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Layout from '../components/Layout';
import { appsRef, bugReportsRef, get, limitToLast, push, query, set } from '../lib/firebase';
import { updatePageSeo } from '../lib/seo';

export default function BugReportPage() {
  const [searchParams] = useSearchParams();
  const appParam = searchParams.get('app') || '';

  const [listedApps, setListedApps] = useState([]);
  const [bugTitle, setBugTitle] = useState('');
  const [bugType, setBugType] = useState('');
  const [bugSeverity, setBugSeverity] = useState('medium');
  const [bugAppRef, setBugAppRef] = useState(appParam);
  const [bugEnvironment, setBugEnvironment] = useState('');
  const [bugDescription, setBugDescription] = useState('');
  const [bugReporter, setBugReporter] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastPayloadText, setLastPayloadText] = useState('');
  const [copiedFallback, setCopiedFallback] = useState(false);
  const [submittedInfo, setSubmittedInfo] = useState(null);

  useEffect(() => {
    updatePageSeo({
      title: 'Report a Bug – MocoStore',
      description:
        'Found a broken APK link, listing error, or UI bug on MocoStore? Submit a bug report to help us improve the store.',
      canonicalPath: '/bugreport',
    });
  }, []);

  useEffect(() => {
    if (appParam) setBugAppRef(appParam);
  }, [appParam]);

  useEffect(() => {
    let cancelled = false;
    async function loadAppSuggestions() {
      try {
        const snap = await get(query(appsRef, limitToLast(100)));
        const list = [];
        snap.forEach((child) => {
          const val = child.val();
          if (val && val.name) {
            list.push(`${val.name} (${child.key})`);
          }
        });
        if (!cancelled) setListedApps(list);
      } catch {
        // Ignore suggestion fetch failure
      }
    }
    loadAppSuggestions();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleReset = () => {
    setBugTitle('');
    setBugType('');
    setBugSeverity('medium');
    setBugAppRef('');
    setBugEnvironment('');
    setBugDescription('');
    setBugReporter('');
    setErrorMsg('');
    setLastPayloadText('');
    setCopiedFallback(false);
  };

  const handleCopyFallback = () => {
    if (!lastPayloadText) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(lastPayloadText)
        .then(() => setCopiedFallback(true))
        .catch(() => window.prompt('Copy your bug report details:', lastPayloadText));
    } else {
      window.prompt('Copy your bug report details:', lastPayloadText);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setCopiedFallback(false);

    const title = bugTitle.trim();
    const type = bugType.trim();
    const severity = bugSeverity.trim() || 'medium';
    const appRefVal = bugAppRef.trim();
    const environment = bugEnvironment.trim();
    const description = bugDescription.trim();
    const reporter = bugReporter.trim();

    if (!title || !type || !description) {
      setErrorMsg('Please fill Issue Summary, Issue Type, and Details.');
      return;
    }

    const payload = {
      title,
      type,
      severity,
      appRef: appRefVal,
      environment,
      description,
      reporter,
      pageUrl: window.location.href,
      userAgent: navigator.userAgent || '',
      status: 'open',
      createdAt: Date.now(),
    };

    const fallbackText = [
      `Title: ${payload.title}`,
      `Type: ${payload.type}`,
      `Severity: ${payload.severity}`,
      payload.appRef ? `Related App: ${payload.appRef}` : null,
      payload.environment ? `Device/Browser: ${payload.environment}` : null,
      `Details: ${payload.description}`,
      payload.reporter ? `Reporter: ${payload.reporter}` : null,
    ]
      .filter(Boolean)
      .join('\n');

    setLastPayloadText(fallbackText);
    setSubmitting(true);

    try {
      const reportRef = push(bugReportsRef);
      await set(reportRef, payload);
      handleReset();
      setSubmittedInfo({ id: reportRef.key || '-', title });
    } catch (err) {
      setErrorMsg(`Could not submit bug report (${err.message}). You can copy your report details below.`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Layout searchRedirectPath="/apps">
      <main className="section">
        <div className="container">
          <div className="upload-container">
            <div className="bug-page-header">
              <div>
                <h2>
                  <i className="fas fa-bug" /> Report a Bug
                </h2>
                <p className="upload-subtitle" style={{ marginBottom: 0 }}>
                  Found a broken download link, wrong app details, or a site issue? Let us know below.
                </p>
              </div>
              <Link to="/bugreports" className="btn-pill-sm">
                <i className="fas fa-eye" /> Preview Bug Reports
              </Link>
            </div>

            {!submittedInfo ? (
              <form id="bugReportForm" className="upload-form" onSubmit={handleSubmit}>
                <div className="form-group">
                  <label htmlFor="bugTitle">
                    <i className="fas fa-heading" /> Issue Summary *
                  </label>
                  <input
                    type="text"
                    id="bugTitle"
                    placeholder="Short summary of the bug or issue"
                    maxLength={120}
                    value={bugTitle}
                    onChange={(e) => setBugTitle(e.target.value)}
                    required
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label htmlFor="bugType">
                      <i className="fas fa-tag" /> Issue Type *
                    </label>
                    <select id="bugType" value={bugType} onChange={(e) => setBugType(e.target.value)} required>
                      <option value="">Select issue type</option>
                      <option value="broken-link">Broken Download / APK Link</option>
                      <option value="app-info">Wrong App Info / Listing</option>
                      <option value="ui-bug">UI / Layout Bug</option>
                      <option value="search-filter">Search / Filter Issue</option>
                      <option value="performance">Slow Loading / Performance</option>
                      <option value="security">Security / Unsafe File Concern</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label htmlFor="bugSeverity">
                      <i className="fas fa-exclamation-circle" /> Severity
                    </label>
                    <select id="bugSeverity" value={bugSeverity} onChange={(e) => setBugSeverity(e.target.value)}>
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="critical">Critical</option>
                    </select>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label htmlFor="bugAppRef">
                      <i className="fas fa-mobile-alt" /> Related App (Optional)
                    </label>
                    <input
                      type="text"
                      id="bugAppRef"
                      list="listedAppsDatalist"
                      placeholder="App name or ID (if app-specific)"
                      value={bugAppRef}
                      onChange={(e) => setBugAppRef(e.target.value)}
                    />
                    <datalist id="listedAppsDatalist">
                      {listedApps.map((item) => (
                        <option key={item} value={item} />
                      ))}
                    </datalist>
                  </div>
                  <div className="form-group">
                    <label htmlFor="bugEnvironment">
                      <i className="fas fa-laptop-code" /> Device / Browser (Optional)
                    </label>
                    <input
                      type="text"
                      id="bugEnvironment"
                      placeholder="e.g. Android 14 / Chrome"
                      value={bugEnvironment}
                      onChange={(e) => setBugEnvironment(e.target.value)}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="bugDescription">
                    <i className="fas fa-align-left" /> Details &amp; Steps to Reproduce *
                  </label>
                  <textarea
                    id="bugDescription"
                    rows="4"
                    placeholder="Describe what happened, what you expected, and how to reproduce the issue..."
                    value={bugDescription}
                    onChange={(e) => setBugDescription(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="bugReporter">
                    <i className="fas fa-user" /> Your Name or Email (Optional)
                  </label>
                  <input
                    type="text"
                    id="bugReporter"
                    placeholder="Optional name or email for follow-up"
                    value={bugReporter}
                    onChange={(e) => setBugReporter(e.target.value)}
                  />
                </div>

                {errorMsg && (
                  <div id="bugErrorBox" className="access-error-alert">
                    {errorMsg}
                  </div>
                )}

                {errorMsg && lastPayloadText && (
                  <div id="bugFallbackCopyWrap">
                    <button type="button" id="copyBugReportBtn" className="btn btn-secondary" onClick={handleCopyFallback}>
                      {copiedFallback ? (
                        <>
                          <i className="fas fa-check" /> Copied Report Details
                        </>
                      ) : (
                        <>
                          <i className="fas fa-copy" /> Copy Bug Report Details
                        </>
                      )}
                    </button>
                  </div>
                )}

                <div className="form-actions">
                  <button type="submit" id="bugSubmitBtn" className="btn btn-primary" disabled={submitting}>
                    {submitting ? (
                      <>
                        <i className="fas fa-spinner fa-spin" /> Submitting...
                      </>
                    ) : (
                      <>
                        <i className="fas fa-paper-plane" /> Submit Bug Report
                      </>
                    )}
                  </button>
                  <button type="button" id="bugResetBtn" className="btn btn-secondary" onClick={handleReset}>
                    <i className="fas fa-redo" /> Reset
                  </button>
                </div>
              </form>
            ) : (
              <div id="bugSuccessCard" className="access-success-card">
                <div className="access-success-header">
                  <div className="access-success-badge">
                    <i className="fas fa-check-circle" /> Bug Report Submitted!
                  </div>
                  <h3 id="submittedBugTitle">{submittedInfo.title}</h3>
                  <p className="access-app-id">
                    Reference ID: <code id="bugReportId">{submittedInfo.id}</code>
                  </p>
                </div>
                <p className="field-hint">
                  Your report has been logged for review. You can submit another report or return to the store.
                </p>
                <div className="access-success-actions">
                  <Link to="/" className="btn btn-secondary">
                    <i className="fas fa-home" /> Back to Home
                  </Link>
                  <Link to="/bugreports" className="btn btn-secondary">
                    <i className="fas fa-eye" /> Preview Reports
                  </Link>
                  <button
                    type="button"
                    id="submitAnotherBugBtn"
                    className="btn btn-primary"
                    onClick={() => {
                      setSubmittedInfo(null);
                      handleReset();
                    }}
                  >
                    <i className="fas fa-plus" /> Submit Another Report
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </Layout>
  );
}
