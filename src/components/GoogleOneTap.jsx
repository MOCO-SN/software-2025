import { useEffect, useRef } from 'react';
import { getAuthErrorMessage, useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  cancelGoogleOneTap,
  getGoogleClientId,
  startGoogleOneTap,
} from '../lib/googleOneTap';

let loggedMissingClientId = false;

/**
 * Displays Google One Tap sign-in prompt for signed-out visitors when configured.
 */
export default function GoogleOneTap({ clientId }) {
  const { user, authLoading, signInWithGoogleIdToken } = useAuth();
  const { showToast } = useToast();

  const prevUserRef = useRef(user);
  const suppressedRef = useRef(false);
  const isSigningInRef = useRef(false);

  const resolvedClientId = (clientId ?? getGoogleClientId()).trim();

  useEffect(() => {
    const wasSignedIn = Boolean(prevUserRef.current);
    prevUserRef.current = user;

    if (authLoading) {
      return undefined;
    }

    if (user) {
      cancelGoogleOneTap();
      return undefined;
    }

    if (wasSignedIn) {
      suppressedRef.current = true;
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
        // Ignore network/ad-blocker script load failures silently
      });

    return () => {
      controller.abort();
      stopOneTap();
      cancelGoogleOneTap();
    };
  }, [authLoading, user, resolvedClientId, signInWithGoogleIdToken, showToast]);

  return null;
}
