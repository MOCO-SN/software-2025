import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  auth,
  GoogleAuthProvider,
  googleProvider,
  onAuthStateChanged,
  onValue,
  profileChildRef,
  signInWithCredential,
  signInWithPopup,
  signOut,
  update,
} from '../lib/firebase';
import {
  getAvatarByGender,
  getGoogleProviderProfile,
  isSafeHttpUrl,
  normalizeGender,
  resolveUserAvatar,
  resolveUserDisplayName,
  resolveUserEmail,
} from '../lib/avatars';
import { cancelGoogleOneTap, disableGoogleAutoSelect } from '../lib/googleOneTap';

export { isSafeHttpUrl };

const AuthContext = createContext(null);

export function getAuthErrorMessage(err) {
  const code = err?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
      return 'Google authentication credential was invalid or expired. Please try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing login.';
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Please allow popups and try again.';
    case 'auth/operation-not-allowed':
      return 'Google sign-in is not enabled in Firebase Authentication Console yet.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized in Firebase Authentication settings.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to authentication service.';
    default:
      return err?.message || 'Google authentication failed. Please try again.';
  }
}

export function getSafeRedirectPath(rawPath, fallback = '/upload') {
  if (!rawPath || typeof rawPath !== 'string') return fallback;
  const trimmed = rawPath.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return fallback;
  }
  return trimmed;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const syncedProfilePhotoRef = useRef('');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser || null);
      if (!nextUser) {
        setUserProfile(null);
      }
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user?.uid) {
      setUserProfile(null);
      return undefined;
    }

    const unsubscribe = onValue(
      profileChildRef(user.uid),
      (snapshot) => {
        const val = snapshot.val();
        setUserProfile(val && typeof val === 'object' ? { uid: user.uid, ...val } : null);
      },
      () => {
        setUserProfile(null);
      }
    );

    return () => unsubscribe();
  }, [user?.uid]);

  const refreshUserProfile = useCallback((nextProfile) => {
    setUserProfile(nextProfile || null);
  }, []);

  const userGender = normalizeGender(userProfile?.gender);
  const googleProfile = getGoogleProviderProfile(user);
  const userAvatar = resolveUserAvatar(user, userProfile);
  const userDisplayName = resolveUserDisplayName(user, userProfile, 'Account');
  const userEmail = resolveUserEmail(user);

  useEffect(() => {
    if (!user?.uid || !userProfile?.uid || userProfile.uid !== user.uid) return;
    if (!userProfile.username || userProfile.avatarType === 'gender') return;

    const nextPhotoUrl =
      !isSafeHttpUrl(userProfile.photoUrl) &&
      googleProfile.photoUrl &&
      googleProfile.photoUrl.length <= 500
        ? googleProfile.photoUrl
        : '';
    const nextDisplayName =
      !String(userProfile.displayName || '').trim() && googleProfile.displayName
        ? googleProfile.displayName.slice(0, 60)
        : '';

    if (!nextPhotoUrl && !nextDisplayName) return;

    const syncKey = `${user.uid}:${nextPhotoUrl}:${nextDisplayName}`;
    if (syncedProfilePhotoRef.current === syncKey) return;
    syncedProfilePhotoRef.current = syncKey;

    const patch = {
      ...(nextPhotoUrl ? { photoUrl: nextPhotoUrl } : {}),
      ...(nextDisplayName ? { displayName: nextDisplayName } : {}),
    };

    update(profileChildRef(user.uid), patch)
      .then(() => {
        setUserProfile((prev) => (prev && prev.uid === user.uid ? { ...prev, ...patch } : prev));
      })
      .catch(() => {
        // Non-fatal sync failure
      });
  }, [user?.uid, userProfile, googleProfile.photoUrl, googleProfile.displayName]);

  const signInWithGoogle = useCallback(async () => {
    cancelGoogleOneTap();
    const cred = await signInWithPopup(auth, googleProvider);
    return cred.user;
  }, []);

  const signInWithGoogleIdToken = useCallback(async (idToken) => {
    if (!idToken || typeof idToken !== 'string') {
      throw new Error('Missing Google ID token credential.');
    }
    const credential = GoogleAuthProvider.credential(idToken);
    const cred = await signInWithCredential(auth, credential);
    return cred.user;
  }, []);

  const logout = useCallback(async () => {
    cancelGoogleOneTap();
    disableGoogleAutoSelect();
    await signOut(auth);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        googleProfile,
        userDisplayName,
        userEmail,
        userGender,
        userAvatar,
        refreshUserProfile,
        authLoading,
        signInWithGoogle,
        signInWithGoogleIdToken,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
