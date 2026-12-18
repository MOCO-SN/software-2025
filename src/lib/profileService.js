import {
  applyAvatarFallback,
  GENDER_AVATARS,
  getAvatarByGender,
  getGoogleProviderProfile,
  isSafeHttpUrl,
  normalizeGender,
  resolveUserAvatar,
  resolveUserDisplayName,
  resolveUserEmail,
} from './avatars';
import {
  appChildRef,
  appsRef,
  get,
  profileChildRef,
  remove,
  set,
  update,
  updateProfile,
  usernameRef,
} from './firebase';

export {
  applyAvatarFallback,
  GENDER_AVATARS,
  getAvatarByGender,
  getGoogleProviderProfile,
  isSafeHttpUrl,
  normalizeGender,
  resolveUserAvatar,
  resolveUserDisplayName,
  resolveUserEmail,
};

const USERNAME_RE = /^[a-z0-9][a-z0-9_-]{2,29}$/;
const RESERVED_USERNAMES = new Set([
  'admin',
  'api',
  'app',
  'apps',
  'assets',
  'bugreport',
  'bugreports',
  'contact',
  'dashboard',
  'dev',
  'login',
  'null',
  'root',
  'undefined',
  'upload',
]);

export function normalizeUsername(raw) {
  return String(raw || '').trim().toLowerCase();
}

export function validateUsername(raw) {
  const normalized = normalizeUsername(raw);
  if (!normalized) {
    return { valid: false, error: 'Please enter a username.' };
  }
  if (normalized.startsWith('_')) {
    return {
      valid: false,
      error: 'Username cannot start with "_". Please create another username.',
    };
  }
  if (normalized.startsWith('-')) {
    return {
      valid: false,
      error: 'Username cannot start with "-". Please start with a letter or number.',
    };
  }
  if (!USERNAME_RE.test(normalized)) {
    return {
      valid: false,
      error:
        'Username must be 3–30 characters using lowercase letters, numbers, "-" or "_" and start with a letter or number.',
    };
  }
  if (RESERVED_USERNAMES.has(normalized)) {
    return { valid: false, error: 'That username is reserved. Please create another username.' };
  }
  return { valid: true, error: '', username: normalized };
}

export function validateProfileInput(fields) {
  const displayName = (fields?.displayName || '').trim();
  const bio = (fields?.bio || '').trim();
  const website = (fields?.website || '').trim();
  const github = (fields?.github || '').trim();
  const photoUrl = (fields?.photoUrl || '').trim();
  const rawGender = fields?.gender === undefined || fields?.gender === null ? '' : String(fields.gender).trim().toLowerCase();

  if (rawGender && rawGender !== 'boy' && rawGender !== 'girl') {
    return { valid: false, error: 'Please select a valid gender option (Boy or Girl).' };
  }
  const gender = rawGender === 'girl' ? 'girl' : 'boy';

  if (!displayName) {
    return { valid: false, error: 'Please enter a display name.' };
  }
  if (displayName.length > 60) {
    return { valid: false, error: 'Display name must be 60 characters or fewer.' };
  }

  const userCheck = validateUsername(fields?.username);
  if (!userCheck.valid) {
    return { valid: false, error: userCheck.error };
  }

  if (bio.length > 280) {
    return { valid: false, error: 'Bio must be 280 characters or fewer.' };
  }
  if (photoUrl && !isSafeHttpUrl(photoUrl)) {
    return { valid: false, error: 'Avatar Photo URL must be a valid http:// or https:// URL.' };
  }
  if (photoUrl.length > 500) {
    return { valid: false, error: 'Avatar Photo URL must be 500 characters or fewer.' };
  }
  if (website && !isSafeHttpUrl(website)) {
    return { valid: false, error: 'Website URL must be a valid http:// or https:// URL.' };
  }
  if (github && !isSafeHttpUrl(github)) {
    return { valid: false, error: 'GitHub URL must be a valid http:// or https:// URL.' };
  }

  return {
    valid: true,
    error: '',
    normalized: {
      displayName,
      username: userCheck.username,
      bio,
      gender,
      website,
      github,
      photoUrl,
    },
  };
}

function buildFallbackDeveloperProfile(uid, normalized) {
  return {
    uid,
    username: normalized,
    displayName: normalized,
    bio: '',
    gender: 'boy',
    website: '',
    github: '',
    photoUrl: '',
  };
}

export async function getDeveloperProfileByUid(uid) {
  if (!uid) return null;
  const snap = await get(profileChildRef(uid));
  const val = snap.val();
  return val ? { uid, ...val } : null;
}

export async function getDeveloperProfileByUsername(rawUsername) {
  const normalized = normalizeUsername(rawUsername);
  if (!normalized || !USERNAME_RE.test(normalized)) return null;

  const mapSnap = await get(usernameRef(normalized));
  const uid = mapSnap.val();
  if (!uid || typeof uid !== 'string') {
    return null;
  }

  const profile = await getDeveloperProfileByUid(uid);
  if (profile) {
    return { ...profile, username: profile.username || normalized };
  }

  return buildFallbackDeveloperProfile(uid, normalized);
}

/**
 * Fetches developer profile and published apps concurrently using Promise.all.
 */
export async function fetchDeveloperShowcaseData(rawUsername) {
  const normalized = normalizeUsername(rawUsername);
  if (!normalized || !USERNAME_RE.test(normalized)) {
    return { profile: null, apps: [] };
  }

  const [mapSnap, appsSnap] = await Promise.all([
    get(usernameRef(normalized)),
    get(appsRef),
  ]);

  const uid = mapSnap.val();
  if (!uid || typeof uid !== 'string') {
    return { profile: null, apps: [] };
  }

  const loadedProfile = await getDeveloperProfileByUid(uid);
  const profile = loadedProfile
    ? { ...loadedProfile, username: loadedProfile.username || normalized }
    : buildFallbackDeveloperProfile(uid, normalized);

  const apps = [];
  appsSnap.forEach((child) => {
    const val = child.val();
    if (!val) return;
    if (val.ownerUid === profile.uid || normalizeUsername(val.ownerUsername) === normalized) {
      apps.push({ id: child.key, ...val });
    }
  });
  apps.sort((a, b) => Number(b.views || 0) - Number(a.views || 0));

  return { profile, apps };
}

export async function checkUsernameAvailability(rawUsername, currentUid = '') {
  const check = validateUsername(rawUsername);
  if (!check.valid) {
    return {
      available: false,
      status: 'invalid',
      username: normalizeUsername(rawUsername),
      message: check.error,
    };
  }

  const snap = await get(usernameRef(check.username));
  const ownerUid = snap.val();
  if (ownerUid && typeof ownerUid === 'string') {
    if (currentUid && ownerUid === currentUid) {
      return {
        available: true,
        status: 'owned',
        username: check.username,
        message: `@${check.username} is your current profile link.`,
      };
    }
    return {
      available: false,
      status: 'taken',
      username: check.username,
      message: `Username "@${check.username}" already exists. Please create another username.`,
    };
  }

  return {
    available: true,
    status: 'available',
    username: check.username,
    message: `@${check.username} is available.`,
  };
}

export async function saveDeveloperProfile(user, fields) {
  if (!user?.uid) {
    throw new Error('Authentication required to update profile.');
  }

  const check = validateProfileInput(fields);
  if (!check.valid) {
    throw new Error(check.error);
  }

  const { displayName, username, bio, gender, website, github, photoUrl } = check.normalized;

  // Check username uniqueness before claiming
  const targetUserRef = usernameRef(username);
  const existingOwnerSnap = await get(targetUserRef);
  const existingOwner = existingOwnerSnap.val();
  if (existingOwner && existingOwner !== user.uid) {
    throw new Error(`Username "@${username}" already exists. Please create another username.`);
  }

  const previousProfile = await getDeveloperProfileByUid(user.uid);
  const previousUsername = normalizeUsername(previousProfile?.username);

  // Claim new username first (RTDB rules reject if another user already owns or format is invalid)
  const claimedFresh = !existingOwner && previousUsername !== username;
  try {
    await set(targetUserRef, user.uid);
  } catch (err) {
    if (err?.code === 'PERMISSION_DENIED' || /PERMISSION_DENIED/i.test(err?.message || '')) {
      throw new Error(`Username "@${username}" already exists. Please create another username.`);
    }
    throw err;
  }

  const profilePayload = {
    uid: user.uid,
    username,
    displayName,
    bio,
    gender,
    website,
    github,
    photoUrl,
    ...(fields?.avatarType === 'gender' && !photoUrl ? { avatarType: 'gender' } : {}),
    updatedAt: Date.now(),
  };

  try {
    await set(profileChildRef(user.uid), profilePayload);
  } catch (err) {
    if (claimedFresh) {
      try {
        await remove(targetUserRef);
      } catch {
        // Best-effort rollback if profile write fails
      }
    }
    throw err;
  }

  if (previousUsername && previousUsername !== username) {
    try {
      const oldMapSnap = await get(usernameRef(previousUsername));
      if (oldMapSnap.val() === user.uid) {
        await remove(usernameRef(previousUsername));
      }
    } catch {
      // Non-fatal cleanup error
    }
  }

  try {
    if (typeof updateProfile === 'function') {
      await updateProfile(user, { displayName });
    }
  } catch {
    // Ignore Auth displayName sync failure if RTDB profile succeeded
  }

  // Sync ownerUsername on developer's existing apps so app detail pages link to /dev/:username
  try {
    const appsSnap = await get(appsRef);
    const syncTasks = [];
    appsSnap.forEach((child) => {
      const val = child.val();
      if (val && val.ownerUid === user.uid && val.ownerUsername !== username) {
        syncTasks.push(update(appChildRef(child.key), { ownerUsername: username }));
      }
    });
    if (syncTasks.length > 0) {
      await Promise.all(syncTasks);
    }
  } catch {
    // Non-fatal sync failure
  }

  return profilePayload;
}
