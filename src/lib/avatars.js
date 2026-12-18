export const GENDER_AVATARS = {
  boy: '/assets/boy.gif',
  girl: '/assets/girl.gif',
};

export function isSafeHttpUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function normalizeGender(raw) {
  return String(raw || '').trim().toLowerCase() === 'girl' ? 'girl' : 'boy';
}

export function getAvatarByGender(genderOrProfile) {
  const raw =
    genderOrProfile && typeof genderOrProfile === 'object'
      ? genderOrProfile.gender
      : genderOrProfile;
  return normalizeGender(raw) === 'girl' ? GENDER_AVATARS.girl : GENDER_AVATARS.boy;
}

export function getGoogleProviderProfile(user) {
  if (!user || typeof user !== 'object') {
    return { displayName: '', email: '', photoUrl: '', isGoogleUser: false };
  }

  const providerList = Array.isArray(user.providerData) ? user.providerData : [];
  const googleEntry = providerList.find((entry) => entry?.providerId === 'google.com') || null;
  const rawPhoto = String(user.photoURL || googleEntry?.photoURL || '').trim();
  const photoUrl = isSafeHttpUrl(rawPhoto) ? rawPhoto : '';
  const displayName = String(user.displayName || googleEntry?.displayName || '').trim();
  const email = String(user.email || googleEntry?.email || '').trim();

  return {
    displayName,
    email,
    photoUrl,
    isGoogleUser: Boolean(googleEntry || photoUrl),
  };
}

export function resolveUserDisplayName(user, profile, fallback = 'Developer') {
  const google = getGoogleProviderProfile(user);
  const emailLocal = (google.email || String(user?.email || '').trim()).split('@')[0] || '';
  return (
    String(profile?.displayName || '').trim() ||
    google.displayName ||
    emailLocal ||
    fallback
  );
}

export function resolveUserEmail(user) {
  const google = getGoogleProviderProfile(user);
  return String(user?.email || google.email || '').trim();
}

export function resolveUserAvatar(user, profile) {
  const savedPhoto = String(profile?.photoUrl || '').trim();
  if (isSafeHttpUrl(savedPhoto)) {
    return savedPhoto;
  }

  const google = getGoogleProviderProfile(user);
  if (google.photoUrl && profile?.avatarType !== 'gender') {
    return google.photoUrl;
  }

  return getAvatarByGender(profile?.gender);
}

export function applyAvatarFallback(event, fallbackSrc) {
  const img = event?.currentTarget;
  if (!img || img.dataset.fallbackApplied === '1') return;
  img.dataset.fallbackApplied = '1';
  img.src = fallbackSrc;
}
