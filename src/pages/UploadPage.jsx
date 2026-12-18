import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Layout from '../components/Layout';
import AppFormFields from '../components/AppFormFields';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { createAppListing, resolveCategoryValue, updateAppListing } from '../lib/appService';
import { applyAvatarFallback, getAvatarByGender, resolveUserDisplayName } from '../lib/avatars';
import { appsRef, get } from '../lib/firebase';
import { updatePageSeo } from '../lib/seo';

const FALLBACK_ICON = '/assets/no_icon.gif';
const EMPTY_VALUES = {
  name: '',
  description: '',
  iconUrl: '',
  apkUrl: '',
  category: '',
  developer: '',
  version: '',
  size: '',
};

export default function UploadPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, userProfile, userAvatar, userEmail, userGender, logout } = useAuth();
  const { showToast } = useToast();

  const editParam = searchParams.get('edit') || searchParams.get('id') || '';
  const modeParam = searchParams.get('mode') || '';
  const initialMode = modeParam === 'edit' || editParam ? 'edit' : 'upload';

  const [mode, setMode] = useState(initialMode);

  // Upload state
  const [uploadValues, setUploadValues] = useState(EMPTY_VALUES);
  const [uploading, setUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState(null);

  // Owned apps & editor state
  const [myApps, setMyApps] = useState([]);
  const [loadingMyApps, setLoadingMyApps] = useState(false);
  const [loadAppsError, setLoadAppsError] = useState('');
  const [panelStep, setPanelStep] = useState('list');
  const [selectedListAppId, setSelectedListAppId] = useState('');
  const [editingAppId, setEditingAppId] = useState(null);
  const [editValues, setEditValues] = useState(EMPTY_VALUES);
  const [editError, setEditError] = useState('');
  const [editSuccess, setEditSuccess] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    updatePageSeo({
      title: 'List & Manage Your Apps – MocoStore Developer Hub',
      description: 'Publish and edit your Android APK apps with your MocoStore developer account.',
      canonicalPath: '/upload',
    });
  }, []);

  useEffect(() => {
    const nextEdit = searchParams.get('edit') || searchParams.get('id') || '';
    const nextMode = searchParams.get('mode') || '';
    if (nextMode === 'edit' || nextEdit) {
      setMode('edit');
    } else if (nextMode === 'upload') {
      setMode('upload');
    }
  }, [searchParams]);

  const openAppEditor = useCallback((app) => {
    if (!app) return;
    setEditingAppId(app.id);
    setSelectedListAppId(app.id);
    setEditError('');
    setEditSuccess(false);
    setEditValues({
      name: app.name || '',
      description: app.description || '',
      iconUrl: app.iconUrl || '',
      apkUrl: app.apkUrl || '',
      category: resolveCategoryValue(app.category),
      developer: app.developer || '',
      version: app.version || '',
      size: app.size || '',
    });
    setPanelStep('edit');
  }, []);

  const loadOwnedApps = useCallback(
    async (preferredAppId = '') => {
      if (!user?.uid) return;
      setLoadingMyApps(true);
      setLoadAppsError('');
      try {
        const snapshot = await get(appsRef);
        const owned = [];
        snapshot.forEach((child) => {
          const val = child.val();
          if (val && val.ownerUid === user.uid) {
            owned.push({ id: child.key, ...val });
          }
        });

        owned.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
        setMyApps(owned);

        const targetId = preferredAppId || editParam;
        if (targetId) {
          const matched = owned.find((a) => a.id === targetId);
          if (matched) {
            openAppEditor(matched);
            return;
          }
          setLoadAppsError('No app with that ID was found under your account.');
        }

        if (owned.length > 0) {
          setSelectedListAppId((prev) => (owned.some((a) => a.id === prev) ? prev : owned[0].id));
        } else {
          setSelectedListAppId('');
        }
        setPanelStep('list');
      } catch (err) {
        setLoadAppsError(`Could not load your apps: ${err.message}`);
      } finally {
        setLoadingMyApps(false);
      }
    },
    [user?.uid, editParam, openAppEditor]
  );

  useEffect(() => {
    if (mode === 'edit' && user?.uid) {
      loadOwnedApps(editParam);
    }
  }, [mode, user?.uid, editParam, loadOwnedApps]);

  const handleLogout = async () => {
    try {
      await logout();
      showToast('Signed out successfully.');
      navigate('/login', { replace: true });
    } catch {
      showToast('Failed to sign out.');
    }
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!user?.uid) {
      navigate('/login', { replace: true });
      return;
    }

    setUploading(true);
    try {
      const created = await createAppListing(user, uploadValues);
      setUploadValues(EMPTY_VALUES);
      showToast('App listed successfully!');
      setUploadSuccess({ id: created.id, name: created.name });
    } catch (error) {
      showToast(error.message);
    } finally {
      setUploading(false);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setEditError('');
    setEditSuccess(false);

    if (!user?.uid || !editingAppId) {
      setPanelStep('list');
      return;
    }

    setSavingEdit(true);
    try {
      const updated = await updateAppListing(user, editingAppId, editValues);
      setMyApps((prev) => prev.map((item) => (item.id === editingAppId ? { ...item, ...updated } : item)));
      setEditSuccess(true);
      showToast('App details updated successfully!');
    } catch (err) {
      const msg = `Error updating app: ${err.message}`;
      setEditError(msg);
      showToast(msg);
    } finally {
      setSavingEdit(false);
    }
  };

  const currentEditingApp = myApps.find((item) => item.id === editingAppId);
  const displayName = resolveUserDisplayName(user, userProfile, 'Developer');
  const fallbackAvatar = getAvatarByGender(userGender);

  return (
    <Layout searchRedirectPath="/">
      <section className="section">
        <div className="container">
          <div className="upload-container">
            <div className="account-status-bar">
              <div className="account-status-user">
                <img
                  src={userAvatar}
                  alt={displayName}
                  id="uploadAccountAvatarImg"
                  className="account-status-avatar-img"
                  referrerPolicy="no-referrer"
                  onError={(e) => applyAvatarFallback(e, fallbackAvatar)}
                />
                <div className="account-status-meta">
                  <strong>{displayName}</strong>
                  <span>{userEmail || 'Signed-in Developer'}</span>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <Link to="/dashboard" id="backToDashboardBtn" className="btn-pill-sm">
                  <i className="fas fa-tachometer-alt" /> Dashboard
                </Link>
                <button type="button" id="developerSignOutBtn" className="btn-pill-sm danger" onClick={handleLogout}>
                  <i className="fas fa-sign-out-alt" /> Sign Out
                </button>
              </div>
            </div>

            <div className="upload-tabs" role="tablist" aria-label="App Management Mode">
              <button
                type="button"
                className={`upload-tab-btn${mode === 'upload' ? ' active' : ''}`}
                id="tabUploadBtn"
                role="tab"
                aria-selected={mode === 'upload'}
                onClick={() => setMode('upload')}
              >
                <i className="fas fa-plus-circle" /> List Your App
              </button>
              <button
                type="button"
                className={`upload-tab-btn${mode === 'edit' ? ' active' : ''}`}
                id="tabEditBtn"
                role="tab"
                aria-selected={mode === 'edit'}
                onClick={() => setMode('edit')}
              >
                <i className="fas fa-edit" /> Edit App
              </button>
            </div>

            {mode === 'upload' && (
              <div id="uploadPanel">
                <h2>
                  <i className="fas fa-plus-circle" /> List Your App
                </h2>
                <p className="upload-subtitle">
                  Publish your Android APK to MocoStore — your listing is linked to your account so you can edit it anytime
                </p>

                {!uploadSuccess ? (
                  <form id="uploadForm" className="upload-form" onSubmit={handleUploadSubmit}>
                    <AppFormFields
                      idPrefix="upload"
                      values={uploadValues}
                      onChange={setUploadValues}
                      developerPlaceholder={displayName}
                    />

                    <div className="form-actions">
                      <button type="submit" id="uploadSubmitBtn" className="btn btn-primary" disabled={uploading}>
                        {uploading ? (
                          <>
                            <i className="fas fa-spinner fa-spin" /> Listing App...
                          </>
                        ) : (
                          <>
                            <i className="fas fa-check-circle" /> List Your App
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        id="uploadResetBtn"
                        className="btn btn-secondary"
                        onClick={() => setUploadValues(EMPTY_VALUES)}
                      >
                        <i className="fas fa-redo" /> Reset
                      </button>
                    </div>
                  </form>
                ) : (
                  <div id="uploadSuccessCard" className="access-success-card">
                    <div className="access-success-header">
                      <div className="access-success-badge">
                        <i className="fas fa-check-circle" /> App Listed Successfully!
                      </div>
                      <h3 id="uploadedAppName">{uploadSuccess.name || 'Your App'}</h3>
                      <p className="access-app-id">
                        App ID: <code id="uploadedAppId">{uploadSuccess.id || '-'}</code>
                      </p>
                      <p className="field-hint">
                        Linked to account: <strong>{user?.email || displayName}</strong>
                      </p>
                    </div>
                    <div className="access-success-actions">
                      <Link
                        id="viewUploadedAppLink"
                        to={`/app?id=${encodeURIComponent(uploadSuccess.id)}`}
                        className="btn btn-secondary"
                      >
                        <i className="fas fa-external-link-alt" /> View App Page
                      </Link>
                      <button
                        type="button"
                        id="openEditFromSuccessBtn"
                        className="btn btn-primary"
                        onClick={() => {
                          const createdId = uploadSuccess?.id || '';
                          setMode('edit');
                          if (createdId) loadOwnedApps(createdId);
                        }}
                      >
                        <i className="fas fa-edit" /> Edit This App
                      </button>
                      <button
                        type="button"
                        id="uploadAnotherBtn"
                        className="btn btn-secondary"
                        onClick={() => {
                          setUploadSuccess(null);
                          setUploadValues(EMPTY_VALUES);
                        }}
                      >
                        <i className="fas fa-plus" /> List Another App
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {mode === 'edit' && (
              <div id="editPanel">
                <h2>
                  <i className="fas fa-layer-group" /> My Apps — Edit App
                </h2>
                <p className="upload-subtitle">
                  Manage and update the Android apps uploaded from your account
                </p>

                {loadAppsError && (
                  <div id="accessErrorBox" className="access-error-alert" style={{ marginBottom: '16px' }}>
                    {loadAppsError}
                  </div>
                )}

                {loadingMyApps ? (
                  <div className="app-detail-loading" style={{ margin: '10px 0', padding: '40px 20px' }}>
                    <div className="spinner" />
                    <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Loading your uploaded apps...</p>
                  </div>
                ) : panelStep === 'list' ? (
                  <div id="matchedAppsSection">
                    <div className="matched-apps-header">
                      <div>
                        <h3>
                          <i className="fas fa-layer-group" /> Your Uploaded Apps
                        </h3>
                        <p id="matchedAppsSummary" className="upload-subtitle" style={{ marginBottom: 0 }}>
                          {myApps.length} app{myApps.length === 1 ? '' : 's'} linked to {user?.email || displayName}
                        </p>
                      </div>
                      <button
                        type="button"
                        id="refreshMyAppsBtn"
                        className="btn-pill-sm"
                        onClick={() => loadOwnedApps()}
                      >
                        <i className="fas fa-sync-alt" /> Refresh
                      </button>
                    </div>

                    {myApps.length === 0 ? (
                      <div className="bug-empty-state">
                        <i className="fas fa-box-open" />
                        <h3>No apps uploaded yet</h3>
                        <p style={{ marginBottom: '16px' }}>
                          Apps you publish while signed in with this account will appear here for editing.
                        </p>
                        <button type="button" className="btn btn-primary" onClick={() => setMode('upload')}>
                          <i className="fas fa-plus-circle" /> List Your First App
                        </button>
                      </div>
                    ) : (
                      <>
                        {myApps.length > 1 && (
                          <div className="matched-app-selector-bar">
                            <label htmlFor="matchedAppSelect">
                              <i className="fas fa-list-ul" /> Select App to Edit
                            </label>
                            <div className="matched-app-selector-controls">
                              <select
                                id="matchedAppSelect"
                                aria-label="Select an app to edit"
                                value={selectedListAppId}
                                onChange={(e) => setSelectedListAppId(e.target.value)}
                              >
                                {myApps.map((app) => {
                                  const ver = app.version ? `v${app.version}` : 'v1.0.0';
                                  const cat = app.category ? ` • ${app.category}` : '';
                                  return (
                                    <option key={app.id} value={app.id}>
                                      {`${app.name || 'Untitled App'} (${ver}${cat})`}
                                    </option>
                                  );
                                })}
                              </select>
                              <button
                                type="button"
                                id="editSelectedAppBtn"
                                className="btn-pill-sm primary"
                                onClick={() => {
                                  const found = myApps.find((a) => a.id === selectedListAppId);
                                  if (found) openAppEditor(found);
                                }}
                              >
                                <i className="fas fa-edit" /> Edit Selected
                              </button>
                            </div>
                          </div>
                        )}

                        <div id="matchedAppsList" className="matched-apps-list">
                          {myApps.map((app) => (
                            <div className="matched-app-item" key={app.id}>
                              <div className="matched-app-left">
                                <img
                                  src={app.iconUrl || FALLBACK_ICON}
                                  alt={app.name || 'App'}
                                  onError={(e) => {
                                    e.currentTarget.onerror = null;
                                    e.currentTarget.src = FALLBACK_ICON;
                                  }}
                                />
                                <div className="matched-app-info">
                                  <strong>{app.name || 'Untitled App'}</strong>
                                  <span>
                                    {app.category || 'General'} • v{app.version || '1.0.0'} • ID: <code>{app.id}</code>
                                  </span>
                                </div>
                              </div>
                              <div className="matched-app-actions">
                                <Link to={`/app?id=${encodeURIComponent(app.id)}`} className="btn-pill-sm">
                                  <i className="fas fa-external-link-alt" /> View
                                </Link>
                                <button
                                  type="button"
                                  className="btn-pill-sm primary select-edit-app-btn"
                                  onClick={() => openAppEditor(app)}
                                >
                                  <i className="fas fa-edit" /> Edit Info
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  currentEditingApp && (
                    <div id="editAppSection">
                      <div className="editing-app-banner" id="editingAppBanner">
                        <div className="editing-app-identity">
                          <img
                            id="editBannerIcon"
                            src={editValues.iconUrl.trim() || FALLBACK_ICON}
                            alt="App Icon"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = FALLBACK_ICON;
                            }}
                          />
                          <div className="editing-app-meta">
                            <strong id="editBannerName">{editValues.name || currentEditingApp.name || 'App Name'}</strong>
                            <span id="editBannerId">App ID: {currentEditingApp.id}</span>
                          </div>
                        </div>
                        <div className="editing-app-controls">
                          {myApps.length > 1 && (
                            <select
                              id="editAppSwitcher"
                              className="edit-app-switcher"
                              aria-label="Switch app"
                              value={editingAppId || ''}
                              onChange={(e) => {
                                const found = myApps.find((a) => a.id === e.target.value);
                                if (found) openAppEditor(found);
                              }}
                            >
                              {myApps.map((app) => {
                                const ver = app.version ? `v${app.version}` : 'v1.0.0';
                                const cat = app.category ? ` • ${app.category}` : '';
                                return (
                                  <option key={app.id} value={app.id}>
                                    {`${app.name || 'Untitled App'} (${ver}${cat})`}
                                  </option>
                                );
                              })}
                            </select>
                          )}
                          <Link
                            id="editViewLiveLink"
                            to={`/app?id=${encodeURIComponent(currentEditingApp.id)}`}
                            className="btn-pill-sm"
                          >
                            <i className="fas fa-external-link-alt" /> View
                          </Link>
                          <button
                            type="button"
                            id="switchMatchedAppBtn"
                            className="btn-pill-sm"
                            onClick={() => setPanelStep('list')}
                          >
                            <i className="fas fa-th-list" /> My Apps
                          </button>
                        </div>
                      </div>

                      {editSuccess && (
                        <div id="editSuccessBanner" className="edit-success-alert">
                          <span>
                            <i className="fas fa-check-circle" /> App details updated successfully!
                          </span>
                          <Link id="editUpdatedLiveLink" to={`/app?id=${encodeURIComponent(currentEditingApp.id)}`}>
                            View updated listing <i className="fas fa-arrow-right" />
                          </Link>
                        </div>
                      )}

                      {editError && (
                        <div id="editErrorBanner" className="access-error-alert" style={{ marginBottom: '16px' }}>
                          {editError}
                        </div>
                      )}

                      <form id="editAppForm" className="upload-form" noValidate onSubmit={handleSaveEdit}>
                        <AppFormFields
                          idPrefix="edit"
                          values={editValues}
                          onChange={setEditValues}
                          useUrlInputTypes={false}
                        />

                        <div className="form-actions">
                          <button type="submit" id="saveEditBtn" className="btn btn-primary" disabled={savingEdit}>
                            {savingEdit ? (
                              <>
                                <i className="fas fa-spinner fa-spin" /> Saving...
                              </>
                            ) : (
                              <>
                                <i className="fas fa-save" /> Save Changes
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            id="cancelEditBtn"
                            className="btn btn-secondary"
                            onClick={() => setPanelStep('list')}
                          >
                            <i className="fas fa-arrow-left" /> Back to My Apps
                          </button>
                        </div>
                      </form>
                    </div>
                  )
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    </Layout>
  );
}
