import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { getAuthErrorMessage, useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  cancelGoogleOneTap,
  getGoogleClientId,
  startGoogleOneTap,
} from '../lib/googleOneTap';

let loggedMissingClientId = false;

/**
 * Displays Google One Tap sign-in prompt for signed-out visitors.
 * If browser/GIS cooldown suppresses the native prompt on a fresh load,
 * falls back to a top-right Google sign-in card until dismissed or signed in.
 */
export default function GoogleOneTap({ clientId }) {
  const { user, authLoading, signInWithGoogle, signInWithGoogleIdToken } = useAuth();
  const { showToast } = useToast();
  const location = useLocation();

  const [showFallback, setShowFallback] = useState(false);
  const [popupSubmitting, setPopupSubmitting] = useState(false);

  const prevUserRef = useRef(user);
  const suppressedRef = useRef(false);
  const isSigningInRef = useRef(false);
  const isMountedRef = useRef(true);

  const resolvedClientId = (clientId ?? getGoogleClientId()).trim();
  const isLoginRoute = location.pathname === '/login' || location.pathname === '/login.html';

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const wasSignedIn = Boolean(prevUserRef.current);
    prevUserRef.current = user;

    if (authLoading) {
      return undefined;
    }

    if (user) {
      setShowFallback(false);
      cancelGoogleOneTap();
      return undefined;
    }

    if (wasSignedIn) {
      suppressedRef.current = true;
      setShowFallback(false);
      cancelGoogleOneTap();
      return undefined;
    }

    if (suppressedRef.current) {
      return undefined;
    }

    if (!resolvedClientId) {
      if (import.meta.env.MODE === 'development' && !loggedMissingClientId) {
        loggedMissingClientId = true;
        console.info(
          '[GoogleOneTap] Set VITE_GOOGLE_CLIENT_ID in .env to enable Google One Tap sign-in.'
        );
      }
      return undefined;
    }

    const controller = new AbortController();
    let stopOneTap = () => {};

    startGoogleOneTap({
      clientId: resolvedClientId,
      signal: controller.signal,
      onCredential: async (idToken) => {
        if (controller.signal.aborted || isSigningInRef.current) return;
        isSigningInRef.current = true;
        try {
          await signInWithGoogleIdToken(idToken);
          if (!controller.signal.aborted) {
            setShowFallback(false);
            showToast('Signed in with Google!');
          }
        } catch (err) {
          if (!controller.signal.aborted) {
            const msg =
              err?.code === 'auth/invalid-credential'
                ? 'Google One Tap credential was invalid or expired. Please try again.'
                : getAuthErrorMessage(err);
            showToast(msg);
          }
        } finally {
          isSigningInRef.current = false;
        }
      },
      onDismissed: (reason) => {
        if (controller.signal.aborted) return;
        if (reason !== 'cancel_called' && reason !== 'credential_returned') {
          suppressedRef.current = true;
          setShowFallback(false);
        }
      },
      onSkipped: ({ immediate } = {}) => {
        if (controller.signal.aborted) return;
        if (immediate) {
          setShowFallback(true);
        } else {
          suppressedRef.current = true;
          setShowFallback(false);
        }
      },
    })
      .then((cleanup) => {
        if (controller.signal.aborted) {
          cleanup?.();
          return;
        }
        stopOneTap = cleanup || (() => {});
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setShowFallback(true);
        }
      });

    return () => {
      controller.abort();
      stopOneTap();
      cancelGoogleOneTap();
    };
  }, [authLoading, user, resolvedClientId, signInWithGoogleIdToken, showToast]);

  const handleDismissFallback = () => {
    suppressedRef.current = true;
    setShowFallback(false);
  };

  const handleFallbackGoogleSignIn = async () => {
    if (popupSubmitting) return;
    setPopupSubmitting(true);
    try {
      await signInWithGoogle();
      if (isMountedRef.current) {
        setShowFallback(false);
        showToast('Signed in with Google!');
      }
    } catch (err) {
      if (isMountedRef.current) {
        showToast(getAuthErrorMessage(err));
      }
    } finally {
      if (isMountedRef.current) {
        setPopupSubmitting(false);
      }
    }
  };

  if (authLoading || user || isLoginRoute || !showFallback) {
    return null;
  }

  return (
    <aside
      id="googleOneTapFallback"
      className="google-onetap-card"
      role="region"
      aria-label="Sign in to MocoStore with Google"
    >
      <div className="google-onetap-header">
        <div className="google-onetap-brand">
          <svg
            className="google-onetap-g-icon"
            viewBox="0 0 24 24"
            width="18"
            height="18"
            aria-hidden="true"
          >
            <path
              fill="#4285F4"
              d="M23.49 12.27c0-.79-.07-1.54-.21-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.27 14.29c-.24-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
            />
          </svg>
          <span>Sign in to MocoStore with Google</span>
        </div>
        <button
          type="button"
          id="googleOneTapCloseBtn"
          className="google-onetap-close"
          aria-label="Close Google sign-in prompt"
          onClick={handleDismissFallback}
        >
          <i className="fas fa-times" />
        </button>
      </div>

      <div className="google-onetap-body">
        <div className="google-onetap-info">
          <img src="/icon.gif" alt="MocoStore" className="google-onetap-avatar" />
          <div className="google-onetap-copy">
            <strong>Continue to MocoStore</strong>
            <span>Quick Google sign-in for your developer hub</span>
          </div>
        </div>

        <button
          type="button"
          id="googleOneTapContinueBtn"
          className="google-onetap-continue"
          disabled={popupSubmitting}
          onClick={handleFallbackGoogleSignIn}
        >
          {popupSubmitting ? 'Signing in...' : 'Continue with Google'}
        </button>
      </div>
    </aside>
  );
}
