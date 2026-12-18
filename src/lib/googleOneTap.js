export const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
export const DEFAULT_GOOGLE_CLIENT_ID =
  '96132308835-135034snl72mqd15e6ph31ls76re90i4.apps.googleusercontent.com';

let scriptLoadPromise = null;

/**
 * Returns the configured Google OAuth 2.0 Web Client ID for Google One Tap.
 */
export function getGoogleClientId() {
  const configured = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  if (configured !== undefined) {
    return String(configured).trim();
  }
  return DEFAULT_GOOGLE_CLIENT_ID;
}

/**
 * Returns true when the Google Identity Services client library is loaded.
 */
export function isGoogleIdentityReady() {
  return Boolean(typeof window !== 'undefined' && window.google?.accounts?.id);
}

/**
 * Dynamically loads the Google Identity Services script once and resolves with `window.google`.
 */
export function loadGoogleIdentityScript() {
  if (typeof document === 'undefined') {
    return Promise.reject(new Error('Google Identity Services requires a browser document.'));
  }

  if (isGoogleIdentityReady()) {
    return Promise.resolve(window.google);
  }

  if (scriptLoadPromise) {
    return scriptLoadPromise;
  }

  scriptLoadPromise = new Promise((resolve, reject) => {
    const existingScript = document.querySelector(`script[src="${GIS_SCRIPT_URL}"]`);
    const script = existingScript || document.createElement('script');
    const createdByUs = !existingScript;

    const handleLoad = () => {
      if (isGoogleIdentityReady()) {
        script.dataset.gisLoaded = 'true';
        resolve(window.google);
        return;
      }
      scriptLoadPromise = null;
      reject(new Error('Google Identity Services failed to initialize.'));
    };

    const handleError = () => {
      scriptLoadPromise = null;
      if (createdByUs && script.parentNode) {
        script.parentNode.removeChild(script);
      }
      reject(new Error('Failed to load Google Identity Services script.'));
    };

    if (existingScript && existingScript.dataset.gisLoaded === 'true') {
      handleLoad();
      return;
    }

    script.addEventListener('load', handleLoad, { once: true });
    script.addEventListener('error', handleError, { once: true });

    if (createdByUs) {
      script.src = GIS_SCRIPT_URL;
      script.async = true;
      script.defer = true;
      (document.head || document.body).appendChild(script);
    }
  });

  return scriptLoadPromise;
}

/**
 * Cancels any currently displayed Google One Tap prompt.
 */
export function cancelGoogleOneTap() {
  try {
    window.google?.accounts?.id?.cancel?.();
  } catch {
    // Non-fatal cleanup
  }
}

/**
 * Prevents Google One Tap automatic re-selection immediately after explicit sign-out.
 */
export function disableGoogleAutoSelect() {
  try {
    window.google?.accounts?.id?.disableAutoSelect?.();
  } catch {
    // Non-fatal cleanup
  }
}

/**
 * Initializes Google Identity Services and triggers the One Tap prompt.
 * Returns an async-safe cleanup function that cancels the prompt.
 */
export async function startGoogleOneTap({
  clientId,
  signal,
  onCredential,
  onDismissed,
  onSkipped,
} = {}) {
  const trimmedClientId = (clientId || '').trim();
  if (!trimmedClientId || signal?.aborted) {
    return () => {};
  }

  let cancelled = false;
  const isCancelled = () => cancelled || Boolean(signal?.aborted);
  await loadGoogleIdentityScript();

  if (isCancelled() || !isGoogleIdentityReady()) {
    return () => {};
  }

  window.google.accounts.id.initialize({
    client_id: trimmedClientId,
    callback: (response) => {
      if (isCancelled()) return;
      const idToken = response?.credential;
      if (typeof idToken === 'string' && idToken.trim()) {
        onCredential?.(idToken);
      }
    },
    auto_select: false,
    cancel_on_tap_outside: false,
    context: 'signin',
    itp_support: true,
  });

  const promptStartedAt = Date.now();
  let wasDisplayed = false;

  window.google.accounts.id.prompt((notification) => {
    if (isCancelled() || !notification) return;

    if (notification.isDisplayed?.()) {
      wasDisplayed = true;
    }

    if (notification.isDismissedMoment?.()) {
      const reason = notification.getDismissedReason?.() || '';
      onDismissed?.(reason);
      return;
    }

    if (notification.isNotDisplayed?.()) {
      const reason = notification.getNotDisplayedReason?.() || '';
      onSkipped?.({ type: 'not_displayed', reason, immediate: true });
      return;
    }

    if (notification.isSkippedMoment?.()) {
      const reason = notification.getSkippedReason?.() || '';
      const immediate = !wasDisplayed && Date.now() - promptStartedAt < 1200;
      onSkipped?.({ type: 'skipped', reason, immediate });
    }
  });

  return () => {
    cancelled = true;
    cancelGoogleOneTap();
  };
}

/**
 * Resets cached script promise (for tests only).
 */
export function __resetGoogleIdentityScriptCacheForTests() {
  scriptLoadPromise = null;
}
