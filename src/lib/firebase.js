import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithCredential,
  signInWithPopup,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  getDatabase,
  ref,
  get,
  push,
  set,
  update,
  remove,
  onValue,
  runTransaction,
  query,
  orderByChild,
  limitToLast,
  limitToFirst,
  equalTo,
} from 'firebase/database';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyAvW0n21SzMcG0cT8GdafjHN8LtcLpF89s',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'moco-player-f396a.firebaseapp.com',
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL || 'https://moco-player-f396a-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'moco-player-f396a',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'moco-player-f396a.appspot.com',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '96132308835',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:96132308835:web:90f34c7a8e3cafbbdbbd56',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-CRWNKC0M5N',
};

const firebaseApp = initializeApp(firebaseConfig);
const db = getDatabase(firebaseApp);
const auth = getAuth(firebaseApp);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const appsRef = ref(db, 'apps');
export const bugReportsRef = ref(db, 'bugReports');
export const contactMessagesRef = ref(db, 'contactMessages');
export const profilesRef = ref(db, 'profiles');
export const usernamesRef = ref(db, 'usernames');

export function appChildRef(appId) {
  return ref(db, `apps/${appId}`);
}

export function bugReportChildRef(reportId) {
  return ref(db, `bugReports/${reportId}`);
}

export function profileChildRef(uid) {
  return ref(db, `profiles/${uid}`);
}

export function usernameRef(username) {
  return ref(db, `usernames/${username}`);
}

export {
  db,
  auth,
  googleProvider,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithCredential,
  signInWithPopup,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
  ref,
  get,
  push,
  set,
  update,
  remove,
  onValue,
  runTransaction,
  query,
  orderByChild,
  limitToLast,
  limitToFirst,
  equalTo,
};
