import { getGoogleProviderProfile, isSafeHttpUrl } from './avatars';
import { appChildRef, appsRef, get, profileChildRef, push, set, update } from './firebase';

export const DEFAULT_CATEGORIES = [
  { value: 'games', label: 'Games' },
  { value: 'social', label: 'Social' },
  { value: 'tools', label: 'Tools' },
  { value: 'entertainment', label: 'Entertainment' },
  { value: 'education', label: 'Education' },
];

export function resolveCategoryValue(rawVal) {
  const raw = (rawVal || '').trim();
  if (!raw) return '';
  const matched = DEFAULT_CATEGORIES.find((c) => c.value.toLowerCase() === raw.toLowerCase());
  return matched ? matched.value : raw;
}

export function getCategoryOptions(currentCategory) {
  const raw = (currentCategory || '').trim();
  if (!raw) return DEFAULT_CATEGORIES;
  const matched = DEFAULT_CATEGORIES.find((c) => c.value.toLowerCase() === raw.toLowerCase());
  if (matched) return DEFAULT_CATEGORIES;
  return [...DEFAULT_CATEGORIES, { value: raw, label: raw }];
}

export const NO_RELEASE_INFO_TEXT = 'No release info available';
const MAX_RELEASE_NOTES_LENGTH = 5000;
const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseDateValue(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return null;
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const str = String(raw).trim();
  if (!str) return null;

  // Parse date-only strings in local time so YYYY-MM-DD does not shift across UTC offsets.
  const ymdMatch = str.match(DATE_ONLY_RE);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);
    const d = new Date(year, month - 1, day);
    if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
      return null;
    }
    return d;
  }

  if (/^\d{10,13}$/.test(str)) {
    const num = Number(str);
    const ms = str.length === 10 ? num * 1000 : num;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatParsedDate(date) {
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Format a releaseDate or timestamp into a human-readable date string, or empty string if invalid. */
export function formatReleaseDate(rawDate) {
  const parsed = parseDateValue(rawDate);
  if (!parsed) return '';
  return formatParsedDate(parsed);
}

/** Normalize an app releaseDate value to YYYY-MM-DD for HTML date inputs. */
export function normalizeReleaseDateInput(rawDate) {
  const parsed = parseDateValue(rawDate);
  if (!parsed) return '';
  return formatIsoDate(parsed);
}

/** Resolve unified release metadata (explicit releaseDate/releaseNotes with updatedAt/createdAt date fallback). */
export function getAppReleaseInfo(app) {
  const rawReleaseDate = String(app?.releaseDate ?? '').trim();
  const releaseNotes = String(app?.releaseNotes ?? '').trim();

  let formattedDate = '';
  let isoDate = '';
  let dateSource = null;
  let dateSourceText = 'Release Date';
  let dateShortPrefix = 'Released';

  const explicitDate = parseDateValue(rawReleaseDate);
  const updatedDate = parseDateValue(app?.updatedAt);
  const createdDate = parseDateValue(app?.createdAt);

  if (explicitDate) {
    formattedDate = formatParsedDate(explicitDate);
    isoDate = formatIsoDate(explicitDate);
    dateSource = 'releaseDate';
    dateSourceText = 'Release Date';
    dateShortPrefix = 'Released';
  } else if (rawReleaseDate) {
    formattedDate = rawReleaseDate;
    dateSource = 'releaseDate';
    dateSourceText = 'Release Date';
    dateShortPrefix = 'Released';
  } else if (updatedDate) {
    formattedDate = formatParsedDate(updatedDate);
    isoDate = formatIsoDate(updatedDate);
    dateSource = 'updatedAt';
    dateSourceText = 'Last Updated';
    dateShortPrefix = 'Updated';
  } else if (createdDate) {
    formattedDate = formatParsedDate(createdDate);
    isoDate = formatIsoDate(createdDate);
    dateSource = 'createdAt';
    dateSourceText = 'Published';
    dateShortPrefix = 'Published';
  }

  const hasReleaseDate = Boolean(formattedDate);
  const hasReleaseNotes = Boolean(releaseNotes);
  const hasAnyReleaseInfo = hasReleaseDate || hasReleaseNotes;

  let cardSummary = NO_RELEASE_INFO_TEXT;
  if (hasReleaseDate && hasReleaseNotes) {
    cardSummary = `${formattedDate} • ${releaseNotes}`;
  } else if (hasReleaseDate) {
    cardSummary = `${dateShortPrefix} ${formattedDate}`;
  } else if (hasReleaseNotes) {
    cardSummary = releaseNotes;
  }

  return {
    hasReleaseDate,
    hasReleaseNotes,
    hasAnyReleaseInfo,
    formattedDate,
    isoDate,
    dateSource,
    dateSourceText,
    dateShortPrefix,
    releaseNotes,
    cardSummary,
    fallbackText: NO_RELEASE_INFO_TEXT,
  };
}

export function validateAppInput(fields) {
  const name = String(fields?.name ?? '').trim();
  const description = String(fields?.description ?? '').trim();
  const iconUrl = String(fields?.iconUrl ?? '').trim();
  const apkUrl = String(fields?.apkUrl ?? '').trim();
  const category = String(fields?.category ?? '').trim();
  const developer = String(fields?.developer ?? '').trim();
  const version = String(fields?.version ?? '').trim();
  const size = String(fields?.size ?? '').trim();
  const releaseDate = String(fields?.releaseDate ?? '').trim();
  const releaseNotes = String(fields?.releaseNotes ?? '').trim();

  if (!name) return { valid: false, error: 'Please enter the App Name.' };
  if (!description) return { valid: false, error: 'Please enter the App Description.' };
  if (!iconUrl || !apkUrl) {
    return { valid: false, error: 'Please fill Name, Description, Icon URL, and APK URL.' };
  }
  if (!isSafeHttpUrl(iconUrl)) {
    return { valid: false, error: 'Icon URL must be a valid http:// or https:// URL.' };
  }
  if (!isSafeHttpUrl(apkUrl)) {
    return { valid: false, error: 'APK URL must be a valid http:// or https:// URL.' };
  }
  if (releaseDate && !parseDateValue(releaseDate)) {
    return { valid: false, error: 'Please enter a valid Release Date.' };
  }
  if (releaseNotes.length > MAX_RELEASE_NOTES_LENGTH) {
    return { valid: false, error: `Release notes must be ${MAX_RELEASE_NOTES_LENGTH} characters or less.` };
  }

  return {
    valid: true,
    error: '',
    normalized: {
      name,
      description,
      iconUrl,
      apkUrl,
      category,
      developer,
      version,
      size,
      releaseDate: releaseDate ? normalizeReleaseDateInput(releaseDate) : '',
      releaseNotes,
    },
  };
}

export async function createAppListing(user, fields) {
  if (!user?.uid) {
    throw new Error('Authentication required to list an app.');
  }
  const check = validateAppInput(fields);
  if (!check.valid) {
    throw new Error(check.error);
  }

  let ownerUsername = '';
  try {
    const profSnap = await get(profileChildRef(user.uid));
    ownerUsername = profSnap.val()?.username || '';
  } catch {
    ownerUsername = '';
  }

  const googleProfile = getGoogleProviderProfile(user);
  const resolvedOwnerName = user.displayName || googleProfile.displayName || '';
  const resolvedOwnerEmail = user.email || googleProfile.email || '';

  const payload = {
    ...check.normalized,
    developer: check.normalized.developer || resolvedOwnerName,
    views: 0,
    likes: 0,
    ownerUid: user.uid,
    ownerEmail: resolvedOwnerEmail,
    ownerName: resolvedOwnerName,
    ...(ownerUsername ? { ownerUsername } : {}),
    createdAt: Date.now(),
  };

  const newAppRef = push(appsRef);
  await set(newAppRef, payload);
  return { id: newAppRef.key, ...payload };
}

export async function updateAppListing(user, appId, fields) {
  if (!user?.uid) {
    throw new Error('Authentication required to edit an app.');
  }
  if (!appId) {
    throw new Error('Missing app ID.');
  }
  const check = validateAppInput(fields);
  if (!check.valid) {
    throw new Error(check.error);
  }

  const targetRef = appChildRef(appId);
  const snapshot = await get(targetRef);
  const current = snapshot.val();

  if (!current || current.ownerUid !== user.uid) {
    throw new Error('You do not have permission to edit this app.');
  }

  let ownerUsername = current.ownerUsername || '';
  try {
    const profSnap = await get(profileChildRef(user.uid));
    if (profSnap.val()?.username) {
      ownerUsername = profSnap.val().username;
    }
  } catch {
    // keep existing ownerUsername
  }

  const googleProfile = getGoogleProviderProfile(user);
  const resolvedOwnerName = user.displayName || googleProfile.displayName || current.ownerName || '';
  const resolvedOwnerEmail = user.email || googleProfile.email || current.ownerEmail || '';

  const updates = {
    ...check.normalized,
    ownerUid: user.uid,
    ownerEmail: resolvedOwnerEmail,
    ownerName: resolvedOwnerName,
    ...(ownerUsername ? { ownerUsername } : {}),
    updatedAt: Date.now(),
  };

  await update(targetRef, updates);
  return { id: appId, ...current, ...updates };
}
