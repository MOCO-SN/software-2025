import { isSafeHttpUrl } from '../context/AuthContext';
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

export function validateAppInput(fields) {
  const name = (fields?.name || '').trim();
  const description = (fields?.description || '').trim();
  const iconUrl = (fields?.iconUrl || '').trim();
  const apkUrl = (fields?.apkUrl || '').trim();
  const category = (fields?.category || '').trim();
  const developer = (fields?.developer || '').trim();
  const version = (fields?.version || '').trim();
  const size = (fields?.size || '').trim();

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

  const payload = {
    ...check.normalized,
    developer: check.normalized.developer || user.displayName || '',
    views: 0,
    likes: 0,
    ownerUid: user.uid,
    ownerEmail: user.email || '',
    ownerName: user.displayName || '',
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

  const updates = {
    ...check.normalized,
    ownerUid: user.uid,
    ownerEmail: user.email || current.ownerEmail || '',
    ownerName: user.displayName || current.ownerName || '',
    ...(ownerUsername ? { ownerUsername } : {}),
    updatedAt: Date.now(),
  };

  await update(targetRef, updates);
  return { id: appId, ...current, ...updates };
}
