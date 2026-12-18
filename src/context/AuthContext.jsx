import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  auth,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  googleProvider,
  onAuthStateChanged,
  onValue,
  profileChildRef,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from '../lib/firebase';
import { getAvatarByGender, normalizeGender } from '../lib/avatars';
import { cancelGoogleOneTap, disableGoogleAutoSelect } from '../lib/googleOneTap';

const AuthContext = createContext(null);

export function getAuthErrorMessage(err) {
  const code = err?.code || '';
  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Invalid email or password.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing login.';
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Please allow popups and try again.';
    case 'auth/operation-not-allowed':
      return 'This sign-in method is not enabled in Firebase Authentication Console yet.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized in Firebase Authentication settings.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to authentication service.';
    default:
      return err?.message || 'Authentication failed. Please try again.';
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

export function isSafeHttpUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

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
  const userAvatar = getAvatarByGender(userGender);

  const signInWithEmail = useCallback(async (email, password) => {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    return cred.user;
  }, []);

  const signUpWithEmail = useCallback(async ({ name, email, password }) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    const trimmedName = (name || '').trim();
    if (trimmedName && cred.user) {
      await updateProfile(cred.user, { displayName: trimmedName });
    }
    return cred.user;
  }, []);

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

  const resetPassword = useCallback(async (email) => {
    await sendPasswordResetEmail(auth, email.trim());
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
        userGender,
        userAvatar,
        refreshUserProfile,
        authLoading,
        signInWithEmail,
        signUpWithEmail,
        signInWithGoogle,
        signInWithGoogleIdToken,
        resetPassword,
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
