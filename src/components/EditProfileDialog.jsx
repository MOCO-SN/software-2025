import React, { useEffect, useState } from 'react';
import { useToast } from '../context/ToastContext';
import {
  applyAvatarFallback,
  GENDER_AVATARS,
  checkUsernameAvailability,
  getAvatarByGender,
  getGoogleProviderProfile,
  isSafeHttpUrl,
  normalizeGender,
  normalizeUsername,
  resolveUserDisplayName,
  saveDeveloperProfile,
  validateUsername,
} from '../lib/profileService';

export default function EditProfileDialog({ open, user, profile, onClose, onSaved }) {
  const { showToast } = useToast();
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [gender, setGender] = useState('boy');
  const [avatarMode, setAvatarMode] = useState('gender');
  const [website, setWebsite] = useState('');
  const [github, setGithub] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [usernameStatus, setUsernameStatus] = useState({ status: 'idle', message: '' });

  const googleProfile = getGoogleProviderProfile(user);
  const googlePhotoUrl = googleProfile.photoUrl;

  useEffect(() => {
    if (open) {
      setDisplayName(resolveUserDisplayName(user, profile, ''));
      setUsername(profile?.username || '');
      setBio(profile?.bio || '');
      setGender(normalizeGender(profile?.gender));
      const useGoogleAvatar =
        isSafeHttpUrl(profile?.photoUrl) ||
        Boolean(googlePhotoUrl && profile?.avatarType !== 'gender');
      setAvatarMode(useGoogleAvatar ? 'google' : 'gender');
      setWebsite(profile?.website || '');
      setGithub(profile?.github || '');
      setErrorMsg('');
      setUsernameStatus({ status: 'idle', message: '' });
    }
  }, [open, profile, user, googlePhotoUrl]);

  useEffect(() => {
    if (!open) return undefined;

    const slug = normalizeUsername(username);
    if (!slug) {
      setUsernameStatus({ status: 'idle', message: '' });
      return undefined;
    }

    const formatCheck = validateUsername(slug);
    if (!formatCheck.valid) {
      setUsernameStatus({ status: 'invalid', message: formatCheck.error });
      return undefined;
    }

    let cancelled = false;
    setUsernameStatus({ status: 'checking', message: 'Checking username availability...' });

    const timer = setTimeout(async () => {
      try {
        const res = await checkUsernameAvailability(formatCheck.username, user?.uid || '');
        if (!cancelled) {
          setUsernameStatus({
            status: res.status,
            message: res.message,
          });
        }
      } catch {
        if (!cancelled) {
          setUsernameStatus({ status: 'idle', message: '' });
        }
      }
    }, 120);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, username, user?.uid]);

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
      const savedPhotoUrl =
        avatarMode === 'google'
          ? (isSafeHttpUrl(profile?.photoUrl) ? profile.photoUrl.trim() : googlePhotoUrl)
          : '';
      const saved = await saveDeveloperProfile(user, {
        displayName,
        username,
        bio,
        gender,
        website,
        github,
        photoUrl: savedPhotoUrl,
        ...(googlePhotoUrl && avatarMode === 'gender' ? { avatarType: 'gender' } : {}),
      });
      showToast('Developer profile updated!');
      if (onSaved) onSaved(saved);
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'Could not save profile.');
    } finally {
      setSubmitting(false);
    }
  };

  const previewSlug = normalizeUsername(username) || 'username';
  const savedProfilePhoto = isSafeHttpUrl(profile?.photoUrl) ? profile.photoUrl.trim() : '';
  const activeGooglePhoto = savedProfilePhoto || googlePhotoUrl;
  const fallbackGenderAvatar = getAvatarByGender(gender);
  const previewAvatar =
    avatarMode === 'google' && activeGooglePhoto ? activeGooglePhoto : fallbackGenderAvatar;

  return (
    <div
      className={`modal-overlay${open ? ' active' : ''}`}
      id="editProfileDialogOverlay"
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
          aria-labelledby="editProfileDialogTitle"
        >
          <button
            type="button"
            className="modal-close"
            id="closeEditProfileDialogBtn"
            aria-label="Close edit profile dialog"
            disabled={submitting}
            onClick={onClose}
          >
            <i className="fas fa-times" />
          </button>

          <div className="modal-content">
            <div className="dialog-header-block">
              <h2 className="modal-name" id="editProfileDialogTitle">
                <i className="fas fa-user-edit" style={{ color: 'var(--accent)' }} /> Edit Developer Profile
              </h2>
              <p className="modal-description" style={{ margin: 0 }}>
                Customize your public developer page and shareable profile URL.
              </p>
            </div>

            <div className="editing-app-banner" style={{ marginBottom: 0 }}>
              <div className="editing-app-identity">
                <img
                  src={previewAvatar}
                  alt={displayName || 'Developer avatar'}
                  id="editProfileAvatarPreview"
                  referrerPolicy="no-referrer"
                  onError={(e) => applyAvatarFallback(e, fallbackGenderAvatar)}
                />
                <div className="editing-app-meta">
                  <strong>{displayName.trim() || 'Developer Name'}</strong>
                  <span>
                    Public URL: <code>/dev/{previewSlug}</code>
                  </span>
                </div>
              </div>
            </div>

            {errorMsg && (
              <div id="editProfileDialogError" className="access-error-alert">
                {errorMsg}
              </div>
            )}

            <form id="editProfileDialogForm" className="upload-form" noValidate onSubmit={handleSubmit}>
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="editProfileDisplayName">
                    <i className="fas fa-id-card" /> Display Name *
                  </label>
                  <input
                    type="text"
                    id="editProfileDisplayName"
                    placeholder="e.g. Sachin Patel"
                    maxLength={60}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="editProfileUsername">
                    <i className="fas fa-at" /> Public Username *
                  </label>
                  <div className="prefixed-input">
                    <span className="key-prefix" aria-hidden="true">
                      /dev/
                    </span>
                      <input
                        type="text"
                        id="editProfileUsername"
                        placeholder="username"
                        minLength={3}
                        maxLength={30}
                        pattern="^[a-z0-9][a-z0-9_-]{2,29}$"
                        autoComplete="off"
                        value={username}
                        onChange={(e) => {
                          setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''));
                          if (errorMsg) setErrorMsg('');
                        }}
                        aria-invalid={usernameStatus.status === 'invalid' || usernameStatus.status === 'taken'}
                        required
                      />
                    </div>
                  {usernameStatus.message && (
                    <p
                      id="usernameAvailabilityMsg"
                      role={usernameStatus.status === 'invalid' || usernameStatus.status === 'taken' ? 'alert' : 'status'}
                      className={`username-availability-msg is-${usernameStatus.status}`}
                    >
                      {usernameStatus.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="editProfileBio">
                  <i className="fas fa-align-left" /> Bio
                </label>
                <textarea
                  id="editProfileBio"
                  rows="3"
                  maxLength={280}
                  placeholder="Tell users what Android apps you build..."
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>
                  <i className="fas fa-venus-mars" /> Gender &amp; Avatar *
                </label>
                <div className="gender-selector-grid" role="radiogroup" aria-label="Select avatar">
                  {activeGooglePhoto && (
                    <button
                      type="button"
                      id="editProfileAvatarGoogle"
                      role="radio"
                      aria-checked={avatarMode === 'google'}
                      className={`gender-option-card is-full-row${avatarMode === 'google' ? ' selected' : ''}`}
                      onClick={() => setAvatarMode('google')}
                    >
                      <img
                        src={activeGooglePhoto}
                        alt="Google profile photo"
                        className="gender-option-avatar"
                        referrerPolicy="no-referrer"
                        onError={(e) => applyAvatarFallback(e, fallbackGenderAvatar)}
                      />
                      <div className="gender-option-info">
                        <strong>Google Photo</strong>
                        <span>Your Google account picture</span>
                      </div>
                      <i
                        className={`fas ${avatarMode === 'google' ? 'fa-check-circle' : 'fa-circle'} gender-option-check`}
                      />
                    </button>
                  )}

                  <button
                    type="button"
                    id="editProfileGenderBoy"
                    role="radio"
                    aria-checked={avatarMode === 'gender' && gender === 'boy'}
                    className={`gender-option-card${avatarMode === 'gender' && gender === 'boy' ? ' selected' : ''}`}
                    onClick={() => {
                      setGender('boy');
                      setAvatarMode('gender');
                    }}
                  >
                    <img src={GENDER_AVATARS.boy} alt="Boy avatar" className="gender-option-avatar" />
                    <div className="gender-option-info">
                      <strong>Boy</strong>
                      <span>Animated male dev avatar</span>
                    </div>
                    <i
                      className={`fas ${
                        avatarMode === 'gender' && gender === 'boy' ? 'fa-check-circle' : 'fa-circle'
                      } gender-option-check`}
                    />
                  </button>

                  <button
                    type="button"
                    id="editProfileGenderGirl"
                    role="radio"
                    aria-checked={avatarMode === 'gender' && gender === 'girl'}
                    className={`gender-option-card${avatarMode === 'gender' && gender === 'girl' ? ' selected' : ''}`}
                    onClick={() => {
                      setGender('girl');
                      setAvatarMode('gender');
                    }}
                  >
                    <img src={GENDER_AVATARS.girl} alt="Girl avatar" className="gender-option-avatar" />
                    <div className="gender-option-info">
                      <strong>Girl</strong>
                      <span>Animated female dev avatar</span>
                    </div>
                    <i
                      className={`fas ${
                        avatarMode === 'gender' && gender === 'girl' ? 'fa-check-circle' : 'fa-circle'
                      } gender-option-check`}
                    />
                  </button>
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="editProfileWebsite">
                    <i className="fas fa-globe" /> Website URL (Optional)
                  </label>
                  <input
                    type="url"
                    id="editProfileWebsite"
                    placeholder="https://mocosn.in"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="editProfileGithub">
                    <i className="fab fa-github" /> GitHub URL (Optional)
                  </label>
                  <input
                    type="url"
                    id="editProfileGithub"
                    placeholder="https://github.com/username"
                    value={github}
                    onChange={(e) => setGithub(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-actions">
                <button
                  type="submit"
                  id="saveProfileBtn"
                  className="btn btn-primary"
                  disabled={submitting}
                >
                  {submitting ? (
                    <>
                      <i className="fas fa-spinner fa-spin" /> Saving...
                    </>
                  ) : (
                    <>
                      <i className="fas fa-save" /> Save Profile
                    </>
                  )}
                </button>
                <button
                  type="button"
                  id="cancelEditProfileBtn"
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
