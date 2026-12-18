import React, { useEffect, useState } from 'react';
import AppFormFields from './AppFormFields';
import { createAppListing, resolveCategoryValue, updateAppListing } from '../lib/appService';
import { resolveUserDisplayName } from '../lib/avatars';
import { useToast } from '../context/ToastContext';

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

export function UploadAppDialog({ open, user, onClose, onCreated }) {
  const { showToast } = useToast();
  const [values, setValues] = useState(EMPTY_VALUES);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (open) {
      setValues(EMPTY_VALUES);
      setErrorMsg('');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, submitting, onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const created = await createAppListing(user, values);
      showToast('App listed successfully!');
      if (onCreated) onCreated(created);
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'Could not list app.');
    } finally {
      setSubmitting(false);
    }
  };

  const displayName = resolveUserDisplayName(user, null, 'Developer');

  return (
    <div
      className={`modal-overlay${open ? ' active' : ''}`}
      id="uploadAppDialogOverlay"
      aria-hidden={!open}
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      {open && (
        <div
          className="modal app-form-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="uploadDialogTitle"
        >
          <button
            type="button"
            className="modal-close"
            id="closeUploadDialogBtn"
            aria-label="Close upload dialog"
            disabled={submitting}
            onClick={onClose}
          >
            <i className="fas fa-times" />
          </button>

          <div className="modal-content">
            <div className="dialog-header-block">
              <h2 className="modal-name" id="uploadDialogTitle">
                <i className="fas fa-plus-circle" style={{ color: 'var(--accent)' }} /> List New App
              </h2>
              <p className="modal-description" style={{ margin: 0 }}>
                Publish a new Android APK to your MocoStore developer catalog.
              </p>
            </div>

            {errorMsg && (
              <div id="uploadDialogError" className="access-error-alert">
                {errorMsg}
              </div>
            )}

            <form id="uploadDialogForm" className="upload-form" noValidate onSubmit={handleSubmit}>
              <AppFormFields
                idPrefix="dlgUpload"
                values={values}
                onChange={setValues}
                developerPlaceholder={displayName}
              />

              <div className="form-actions">
                <button
                  type="submit"
                  id="uploadDialogSubmitBtn"
                  className="btn btn-primary"
                  disabled={submitting}
                >
                  {submitting ? (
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
                  id="uploadDialogCancelBtn"
                  className="btn btn-secondary"
                  disabled={submitting}
                  onClick={onClose}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function EditAppDialog({ open, app, user, onClose, onUpdated }) {
  const { showToast } = useToast();
  const [values, setValues] = useState(EMPTY_VALUES);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (open && app) {
      setValues({
        name: app.name || '',
        description: app.description || '',
        iconUrl: app.iconUrl || '',
        apkUrl: app.apkUrl || '',
        category: resolveCategoryValue(app.category),
        developer: app.developer || '',
        version: app.version || '',
        size: app.size || '',
      });
      setErrorMsg('');
    }
  }, [open, app]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, submitting, onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!app?.id) return;
    setErrorMsg('');
    setSubmitting(true);
    try {
      const updated = await updateAppListing(user, app.id, values);
      showToast('App details updated successfully!');
      if (onUpdated) onUpdated(updated);
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'Could not update app.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className={`modal-overlay${open ? ' active' : ''}`}
      id="editAppDialogOverlay"
      aria-hidden={!open}
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      {open && app && (
        <div
          className="modal app-form-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="editDialogTitle"
        >
          <button
            type="button"
            className="modal-close"
            id="closeEditDialogBtn"
            aria-label="Close edit dialog"
            disabled={submitting}
            onClick={onClose}
          >
            <i className="fas fa-times" />
          </button>

          <div className="modal-content">
            <div className="dialog-header-block">
              <h2 className="modal-name" id="editDialogTitle">
                <i className="fas fa-edit" style={{ color: 'var(--accent)' }} /> Edit App
              </h2>
            </div>

            <div className="editing-app-banner" style={{ marginBottom: 0 }}>
              <div className="editing-app-identity">
                <img
                  src={values.iconUrl.trim() || FALLBACK_ICON}
                  alt={values.name || 'App Icon'}
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = FALLBACK_ICON;
                  }}
                />
                <div className="editing-app-meta">
                  <strong>{values.name || app.name || 'Untitled App'}</strong>
                  <span>App ID: {app.id}</span>
                </div>
              </div>
            </div>

            {errorMsg && (
              <div id="editDialogError" className="access-error-alert">
                {errorMsg}
              </div>
            )}

            <form id="editDialogForm" className="upload-form" noValidate onSubmit={handleSubmit}>
              <AppFormFields
                idPrefix="dlgEdit"
                values={values}
                onChange={setValues}
                useUrlInputTypes={false}
              />

              <div className="form-actions">
                <button
                  type="submit"
                  id="editDialogSubmitBtn"
                  className="btn btn-primary"
                  disabled={submitting}
                >
                  {submitting ? (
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
                  id="editDialogCancelBtn"
                  className="btn btn-secondary"
                  disabled={submitting}
                  onClick={onClose}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
