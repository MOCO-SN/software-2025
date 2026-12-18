import React from 'react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App';
import { AuthProvider, getSafeRedirectPath, isSafeHttpUrl } from '../context/AuthContext';
import { ThemeProvider } from '../context/ThemeContext';
import { ToastProvider } from '../context/ToastContext';
import { hashAccessCode } from '../lib/hash';
import {
  fetchDeveloperShowcaseData,
  getAvatarByGender,
  getGoogleProviderProfile,
  resolveUserAvatar,
  resolveUserDisplayName,
  validateProfileInput,
  validateUsername,
} from '../lib/profileService';
import {
  __resetGoogleIdentityScriptCacheForTests,
  DEFAULT_GOOGLE_CLIENT_ID,
  getGoogleClientId,
  GIS_SCRIPT_URL,
  loadGoogleIdentityScript,
} from '../lib/googleOneTap';
import * as firebaseLib from '../lib/firebase';

let currentMockUser = null;
let authStateListener = null;

const initialMockApps = {
  app1: {
    name: 'Moco Runner',
    description: 'Fast arcade game for Android',
    iconUrl: 'https://example.com/runner.png',
    apkUrl: 'https://example.com/runner.apk',
    category: 'games',
    developer: 'Sachin',
    version: '1.2.0',
    size: '18 MB',
    views: 120,
    likes: 15,
    ownerUid: 'user-1',
    ownerEmail: 'dev@example.com',
    createdAt: 1700000000000,
  },
  app2: {
    name: 'Dev ToolKit',
    description: 'Utilities for Android developers',
    iconUrl: 'https://example.com/tools.png',
    apkUrl: 'https://example.com/tools.apk',
    category: 'tools',
    developer: 'Moco Team',
    version: '2.0.1',
    size: '9 MB',
    views: 45,
    likes: 7,
    ownerUid: 'user-2',
    ownerUsername: 'mocoteam',
    ownerEmail: 'other@example.com',
    createdAt: 1700000050000,
  },
};

const initialMockProfiles = {
  'user-2': {
    uid: 'user-2',
    username: 'mocoteam',
    displayName: 'Moco Team',
    bio: 'Building clean Android tools for developers.',
    gender: 'girl',
    website: 'https://mocosn.in',
    github: 'https://github.com/mocoteam',
    photoUrl: '',
    updatedAt: 1700000060000,
  },
};

const initialMockUsernames = {
  mocoteam: 'user-2',
};

let mockApps = JSON.parse(JSON.stringify(initialMockApps));
let mockProfiles = JSON.parse(JSON.stringify(initialMockProfiles));
let mockUsernames = JSON.parse(JSON.stringify(initialMockUsernames));

const mockBugs = {
  bug1: {
    title: 'Broken APK link on v1.0',
    type: 'broken-link',
    severity: 'high',
    appRef: 'Moco Runner (app1)',
    environment: 'Android 14 / Chrome',
    description: 'Clicking download leads to 404',
    reporter: 'Tester',
    status: 'open',
    createdAt: 1700000100000,
  },
  bug2: {
    title: 'Minor spacing glitch',
    type: 'ui-bug',
    severity: 'low',
    description: 'Card margin looks slightly tight',
    status: 'closed',
    createdAt: 1700000050000,
    closedAt: 1700000090000,
  },
};

function makeSnapshot(obj) {
  const entries = Object.entries(obj || {});
  return {
    val: () => obj,
    forEach: (cb) => {
      entries.forEach(([key, val]) => {
        cb({ key, val: () => val });
      });
    },
  };
}

vi.mock('../lib/firebase', () => {
  return {
    db: {},
    auth: {},
    googleProvider: {},
    GoogleAuthProvider: {
      credential: vi.fn((idToken) => ({ providerId: 'google.com', idToken })),
    },
    onAuthStateChanged: vi.fn((_auth, cb) => {
      authStateListener = cb;
      cb(currentMockUser);
      return () => {
        authStateListener = null;
      };
    }),
    updateProfile: vi.fn(async (u, profile) => {
      if (u && profile?.displayName) {
        u.displayName = profile.displayName;
      }
    }),
    signInWithCredential: vi.fn(async (_auth, credential) => {
      currentMockUser = {
        uid: 'user-onetap',
        email: 'hsmith@gmail.com',
        displayName: 'Harry Smith',
        photoURL: 'https://lh3.googleusercontent.com/a/harry-photo',
        providerData: [
          {
            providerId: 'google.com',
            displayName: 'Harry Smith',
            email: 'hsmith@gmail.com',
            photoURL: 'https://lh3.googleusercontent.com/a/harry-photo',
          },
        ],
      };
      if (authStateListener) authStateListener(currentMockUser);
      return { user: currentMockUser, credential };
    }),
    signInWithPopup: vi.fn(async () => {
      currentMockUser = {
        uid: 'user-google',
        email: 'google@example.com',
        displayName: 'Google Dev',
        photoURL: 'https://lh3.googleusercontent.com/a/google-dev-photo',
        providerData: [
          {
            providerId: 'google.com',
            displayName: 'Google Dev',
            email: 'google@example.com',
            photoURL: 'https://lh3.googleusercontent.com/a/google-dev-photo',
          },
        ],
      };
      if (authStateListener) authStateListener(currentMockUser);
      return { user: currentMockUser };
    }),
    signOut: vi.fn(async () => {
      currentMockUser = null;
      if (authStateListener) authStateListener(null);
    }),
    appsRef: { _path: 'apps' },
    bugReportsRef: { _path: 'bugReports' },
    contactMessagesRef: { _path: 'contactMessages' },
    profilesRef: { _path: 'profiles' },
    usernamesRef: { _path: 'usernames' },
    appChildRef: (id) => ({ _path: `apps/${id}`, key: id }),
    bugReportChildRef: (id) => ({ _path: `bugReports/${id}`, key: id }),
    profileChildRef: (uid) => ({ _path: `profiles/${uid}`, key: uid }),
    usernameRef: (username) => ({ _path: `usernames/${username}`, key: username }),
    ref: (_db, path) => ({ _path: path }),
    query: (target) => target,
    orderByChild: () => ({}),
    limitToLast: () => ({}),
    limitToFirst: () => ({}),
    equalTo: () => ({}),
    get: vi.fn(async (target) => {
      const p = target?._path || '';
      if (p === 'apps') return makeSnapshot(mockApps);
      if (p.startsWith('apps/')) {
        const id = p.replace('apps/', '');
        return makeSnapshot(mockApps[id] || null);
      }
      if (p === 'profiles') return makeSnapshot(mockProfiles);
      if (p.startsWith('profiles/')) {
        const uid = p.replace('profiles/', '');
        return makeSnapshot(mockProfiles[uid] || null);
      }
      if (p === 'usernames') return makeSnapshot(mockUsernames);
      if (p.startsWith('usernames/')) {
        const uname = p.replace('usernames/', '');
        return makeSnapshot(mockUsernames[uname] || null);
      }
      if (p === 'bugReports') return makeSnapshot(mockBugs);
      return makeSnapshot({});
    }),
    push: vi.fn((target) => ({ _path: `${target._path}/new-id`, key: 'new-id' })),
    set: vi.fn(async (target, value) => {
      const p = target?._path || '';
      if (p.startsWith('profiles/')) {
        const uid = p.replace('profiles/', '');
        mockProfiles[uid] = value;
      } else if (p.startsWith('usernames/')) {
        const uname = p.replace('usernames/', '');
        mockUsernames[uname] = value;
      }
    }),
    update: vi.fn(async (target, value) => {
      const p = target?._path || '';
      if (p.startsWith('apps/')) {
        const id = p.replace('apps/', '');
        if (mockApps[id]) {
          mockApps[id] = { ...mockApps[id], ...value };
        }
      } else if (p.startsWith('profiles/')) {
        const uid = p.replace('profiles/', '');
        mockProfiles[uid] = { ...(mockProfiles[uid] || {}), ...value };
      }
    }),
    remove: vi.fn(async (target) => {
      const p = target?._path || '';
      if (p.startsWith('usernames/')) {
        const uname = p.replace('usernames/', '');
        delete mockUsernames[uname];
      } else if (p.startsWith('profiles/')) {
        const uid = p.replace('profiles/', '');
        delete mockProfiles[uid];
      }
    }),
    onValue: vi.fn((target, cb) => {
      if (target?._path === 'contactMessages') {
        cb(
          makeSnapshot({
            msg1: {
              name: 'Alice',
              email: 'alice@example.com',
              message: 'Great Android store!',
              timestamp: 1700000000000,
            },
          })
        );
      } else if (target?._path?.startsWith('profiles/')) {
        const uid = target._path.replace('profiles/', '');
        cb(makeSnapshot(mockProfiles[uid] || null));
      } else {
        cb(makeSnapshot({}));
      }
      return () => {};
    }),
    runTransaction: vi.fn(async () => ({ committed: true })),
  };
});

function renderAt(route) {
  return render(
    <ThemeProvider>
      <AuthProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={[route]}>
            <AppRoutes />
          </MemoryRouter>
        </ToastProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

describe('Security & validation helpers', () => {
  it('blocks open redirects in getSafeRedirectPath', () => {
    expect(getSafeRedirectPath('/upload?mode=edit')).toBe('/upload?mode=edit');
    expect(getSafeRedirectPath('//evil.com')).toBe('/upload');
    expect(getSafeRedirectPath('/\\evil.com')).toBe('/upload');
    expect(getSafeRedirectPath('https://evil.com/phish')).toBe('/upload');
    expect(getSafeRedirectPath('javascript:alert(1)')).toBe('/upload');
  });

  it('rejects non-http(s) URLs in isSafeHttpUrl', () => {
    expect(isSafeHttpUrl('https://example.com/app.apk')).toBe(true);
    expect(isSafeHttpUrl('http://localhost:8080/icon.png')).toBe(true);
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeHttpUrl('not a url')).toBe(false);
  });

  it('produces deterministic SHA-256 hex digest for bug report developer key', () => {
    const digest = hashAccessCode('sample');
    expect(digest).toHaveLength(64);
    expect(digest).toBe(hashAccessCode('sample'));
  });

  it('validates developer usernames and rejects unsafe profile URLs', () => {
    expect(validateUsername('Sachin_Dev-1').valid).toBe(true);
    expect(validateUsername('Sachin_Dev-1').username).toBe('sachin_dev-1');
    expect(validateUsername('_sachin').valid).toBe(false);
    expect(validateUsername('_sachin').error).toMatch(/cannot start with "_"/i);
    expect(validateUsername('-sachin').valid).toBe(false);
    expect(validateUsername('dashboard').valid).toBe(false);
    expect(validateUsername('ab').valid).toBe(false);

    const badUrl = validateProfileInput({
      displayName: 'Sachin',
      username: 'sachin',
      website: 'javascript:alert(1)',
    });
    expect(badUrl.valid).toBe(false);
    expect(badUrl.error).toMatch(/Website URL/i);

    expect(getAvatarByGender('boy')).toBe('/assets/boy.gif');
    expect(getAvatarByGender('girl')).toBe('/assets/girl.gif');
    expect(getAvatarByGender(null)).toBe('/assets/boy.gif');

    const badGender = validateProfileInput({
      displayName: 'Sachin',
      username: 'sachin',
      gender: 'invalid',
    });
    expect(badGender.valid).toBe(false);
    expect(badGender.error).toMatch(/gender/i);
  });
});

describe('MocoStore React pages, auth, and routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __resetGoogleIdentityScriptCacheForTests();
    delete window.google;
    document.querySelectorAll(`script[src="${GIS_SCRIPT_URL}"]`).forEach((el) => el.remove());
    currentMockUser = null;
    mockApps = JSON.parse(JSON.stringify(initialMockApps));
    mockProfiles = JSON.parse(JSON.stringify(initialMockProfiles));
    mockUsernames = JSON.parse(JSON.stringify(initialMockUsernames));
    sessionStorage.clear();
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
    delete window.google;
    document.querySelectorAll(`script[src="${GIS_SCRIPT_URL}"]`).forEach((el) => el.remove());
    __resetGoogleIdentityScriptCacheForTests();
  });

  it('renders Home page, loads apps, and shows Login button when signed out', async () => {
    renderAt('/');
    expect(screen.getByText(/Trending Apps/i)).toBeInTheDocument();
    expect(screen.getByText(/Latest Apps/i)).toBeInTheDocument();
    expect(document.getElementById('headerLoginBtn')).toBeInTheDocument();

    expect((await screen.findAllByText('Moco Runner')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Dev ToolKit').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Tools' }));
    expect(screen.queryAllByText('Moco Runner').length).toBe(1);
    expect(screen.getAllByText('Dev ToolKit').length).toBeGreaterThan(1);
  });

  it('redirects unauthenticated users from /upload to /login with Google-only sign-in and completes sign-in', async () => {
    renderAt('/upload');

    expect(await screen.findByRole('heading', { name: /Developer Sign In/i })).toBeInTheDocument();
    expect(document.getElementById('authForm')).not.toBeInTheDocument();
    expect(document.getElementById('authEmail')).not.toBeInTheDocument();
    expect(document.getElementById('authPassword')).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Create Account/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Forgot password\?/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/i }));

    expect(await screen.findByRole('heading', { name: /List Your App/i })).toBeInTheDocument();
    expect(firebaseLib.signInWithPopup).toHaveBeenCalledTimes(1);
    expect(document.getElementById('headerLogoutBtn')).toBeInTheDocument();
  });

  it('shows Google Sign-In error feedback and redirects to Developer Dashboard by default on /login', async () => {
    firebaseLib.signInWithPopup.mockRejectedValueOnce({ code: 'auth/popup-closed-by-user' });
    renderAt('/login');

    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/i }));
    expect(await screen.findByText(/Google sign-in popup was closed before completing login\./i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/i }));
    expect(await screen.findByRole('heading', { name: /Welcome back, Google Dev/i })).toBeInTheDocument();
    expect(firebaseLib.signInWithPopup).toHaveBeenCalledTimes(2);
  });

  it('protects /dashboard when signed out and displays owned apps, stats, bugs, and delete when signed in', async () => {
    renderAt('/dashboard');
    expect(await screen.findByRole('heading', { name: /Developer Sign In/i })).toBeInTheDocument();

    currentMockUser = { uid: 'user-1', email: 'dev@example.com', displayName: 'Sachin Dev' };
    renderAt('/dashboard');

    expect(await screen.findByRole('heading', { name: /Welcome back, Sachin Dev/i })).toBeInTheDocument();
    expect((await screen.findAllByText('Moco Runner')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Dev ToolKit')).not.toBeInTheDocument();

    expect(document.getElementById('dashStatApps')).toHaveTextContent('1');
    expect(document.getElementById('dashStatViews')).toHaveTextContent('120');
    expect(document.getElementById('dashStatLikes')).toHaveTextContent('15');
    expect(document.getElementById('dashStatBugs')).toHaveTextContent('1');
    expect(screen.getByText('Broken APK link on v1.0')).toBeInTheDocument();

    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: /Delete/i }));
    await waitFor(() => {
      expect(firebaseLib.remove).toHaveBeenCalledWith(expect.objectContaining({ key: 'app1' }));
    });
    confirmSpy.mockRestore();
  });

  it('opens Upload Dialog and Edit Dialog from Developer Dashboard and persists updates', async () => {
    currentMockUser = { uid: 'user-1', email: 'dev@example.com', displayName: 'Sachin Dev' };
    renderAt('/dashboard');

    expect(await screen.findByRole('heading', { name: /Welcome back, Sachin Dev/i })).toBeInTheDocument();
    expect((await screen.findAllByText('Moco Runner')).length).toBeGreaterThan(0);

    // Open Edit Dialog for Moco Runner
    fireEvent.click(screen.getByRole('button', { name: /^Edit$/i }));
    expect(screen.getByRole('dialog', { name: /Edit App/i })).toBeInTheDocument();

    fireEvent.change(document.getElementById('dlgEditAppName'), { target: { value: 'Moco Runner Pro' } });
    fireEvent.submit(document.getElementById('editDialogForm'));

    await waitFor(() => {
      expect(firebaseLib.update).toHaveBeenCalledWith(
        expect.objectContaining({ key: 'app1' }),
        expect.objectContaining({ name: 'Moco Runner Pro', ownerUid: 'user-1' })
      );
    });
    expect(screen.queryByRole('dialog', { name: /Edit App/i })).not.toBeInTheDocument();
    expect((await screen.findAllByText('Moco Runner Pro')).length).toBeGreaterThan(0);

    // Open Upload Dialog
    fireEvent.click(screen.getByRole('button', { name: /List New App/i }));
    expect(screen.getByRole('dialog', { name: /List New App/i })).toBeInTheDocument();

    fireEvent.change(document.getElementById('dlgUploadAppName'), { target: { value: 'Dialog App' } });
    fireEvent.change(document.getElementById('dlgUploadAppDesc'), { target: { value: 'Uploaded via modal' } });
    fireEvent.change(document.getElementById('dlgUploadAppIcon'), { target: { value: 'https://example.com/d.png' } });
    fireEvent.change(document.getElementById('dlgUploadAppApk'), { target: { value: 'https://example.com/d.apk' } });
    fireEvent.submit(document.getElementById('uploadDialogForm'));

    await waitFor(() => {
      expect(firebaseLib.set).toHaveBeenCalledWith(
        expect.objectContaining({ key: 'new-id' }),
        expect.objectContaining({ name: 'Dialog App', ownerUid: 'user-1' })
      );
    });
    expect(screen.queryByRole('dialog', { name: /List New App/i })).not.toBeInTheDocument();
    expect((await screen.findAllByText('Dialog App')).length).toBeGreaterThan(0);
  });

  it('uploads with ownerUid, rejects unsafe URLs, and restricts Edit App to owner listings', async () => {
    currentMockUser = { uid: 'user-1', email: 'dev@example.com', displayName: 'Sachin Dev' };
    renderAt('/upload');

    expect(await screen.findByRole('heading', { name: /List Your App/i })).toBeInTheDocument();

    // Reject javascript: APK URL
    fireEvent.change(screen.getByLabelText(/App Name/i), { target: { value: 'Bad App' } });
    fireEvent.change(screen.getByLabelText(/Description/i), { target: { value: 'Desc' } });
    fireEvent.change(screen.getByLabelText(/Icon URL/i), { target: { value: 'https://example.com/i.png' } });
    fireEvent.change(screen.getByLabelText(/APK URL/i), { target: { value: 'javascript:alert(1)' } });
    fireEvent.submit(document.getElementById('uploadForm'));
    expect(firebaseLib.set).not.toHaveBeenCalled();

    // Valid upload
    fireEvent.change(screen.getByLabelText(/App Name/i), { target: { value: 'New Cool App' } });
    fireEvent.change(screen.getByLabelText(/APK URL/i), { target: { value: 'https://example.com/a.apk' } });
    fireEvent.submit(document.getElementById('uploadForm'));

    expect((await screen.findAllByText(/App Listed Successfully!/i)).length).toBeGreaterThanOrEqual(1);
    expect(firebaseLib.set).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'new-id' }),
      expect.objectContaining({
        name: 'New Cool App',
        ownerUid: 'user-1',
        ownerEmail: 'dev@example.com',
      })
    );

    // Edit App shows only user-1's apps (Moco Runner), NOT user-2's Dev ToolKit
    fireEvent.click(screen.getByRole('tab', { name: /Edit App/i }));
    expect(await screen.findByText('Moco Runner')).toBeInTheDocument();
    expect(screen.queryByText('Dev ToolKit')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Edit Info/i }));
    expect(await screen.findByRole('button', { name: /Save Changes/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));
    expect((await screen.findAllByText(/App details updated successfully!/i)).length).toBeGreaterThanOrEqual(1);
    expect(firebaseLib.update).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'app1' }),
      expect.objectContaining({ ownerUid: 'user-1' })
    );
  });

  it('prevents editing another user app via ?edit=app2 deep link', async () => {
    currentMockUser = { uid: 'user-1', email: 'dev@example.com', displayName: 'Sachin Dev' };
    renderAt('/upload?edit=app2');

    expect(await screen.findByText(/No app with that ID was found under your account\./i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Save Changes/i })).not.toBeInTheDocument();
  });

  it('renders All Apps page with sorting, filtering, and Clear Filters', async () => {
    renderAt('/apps');
    expect(await screen.findByText('Moco Runner')).toBeInTheDocument();
    expect(screen.getByText('Dev ToolKit')).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText('Search all apps...');
    fireEvent.change(searchInput, { target: { value: 'ToolKit' } });
    expect(screen.queryByText('Moco Runner')).not.toBeInTheDocument();
    expect(screen.getByText('Dev ToolKit')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Clear Filters/i }));
    expect(screen.getByText('Moco Runner')).toBeInTheDocument();
  });

  it('renders App Detail page, finishes 10s countdown, and toggles Like', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    renderAt('/app?id=app1');

    expect(await screen.findByRole('heading', { name: 'Moco Runner' })).toBeInTheDocument();

    const likeBtn = screen.getByRole('button', { name: /Like app/i });
    fireEvent.click(likeBtn);
    expect(localStorage.getItem('liked_app1')).toBe('true');

    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: /Download APK/i }));
    expect(screen.getByText(/Generating Secure Download Link/i)).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(10000);
    });

    expect(screen.getByRole('heading', { name: /Your Download Link is Ready!/i })).toBeInTheDocument();
    expect(openSpy).toHaveBeenCalledWith('https://example.com/runner.apk', '_blank', 'noopener,noreferrer');
    openSpy.mockRestore();
  });

  it('submits Bug Report and displays Bug Reports dashboard controls', async () => {
    renderAt('/bugreport');
    fireEvent.change(screen.getByLabelText(/Issue Summary/i), { target: { value: 'Download slow' } });
    fireEvent.change(screen.getByLabelText(/Issue Type/i), { target: { value: 'performance' } });
    fireEvent.change(screen.getByLabelText(/Details & Steps to Reproduce/i), {
      target: { value: 'Takes 20s to load' },
    });
    fireEvent.submit(document.getElementById('bugReportForm'));

    expect(await screen.findByText(/Bug Report Submitted!/i)).toBeInTheDocument();

    renderAt('/bugreports');
    expect(await screen.findByText('Broken APK link on v1.0')).toBeInTheDocument();
    expect(screen.getByText('Minor spacing glitch')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.getByText('Broken APK link on v1.0')).toBeInTheDocument();
    expect(screen.queryByText('Minor spacing glitch')).not.toBeInTheDocument();
  });

  it('omits List Your App from navbar and toggles side drawer outside header', async () => {
    renderAt('/');
    await screen.findAllByText('Moco Runner');

    const navList = document.getElementById('navList');
    const drawer = document.getElementById('mobileDrawer');
    const header = document.querySelector('header.header');

    expect(navList).toBeInTheDocument();
    expect(navList).not.toHaveTextContent(/List Your App/i);
    expect(drawer).toBeInTheDocument();
    expect(drawer).not.toHaveTextContent(/List Your App/i);
    expect(header).not.toContainElement(drawer);

    fireEvent.click(document.getElementById('mobileMenuBtn'));
    expect(drawer).toHaveClass('open');
    expect(document.getElementById('navBackdrop')).toHaveClass('active');

    fireEvent.click(document.getElementById('navCloseBtn'));
    expect(drawer).not.toHaveClass('open');
    expect(document.getElementById('navBackdrop')).not.toHaveClass('active');
  });

  it('toggles light and dark theme from navbar toggle button', async () => {
    renderAt('/');
    await screen.findAllByText('Moco Runner');

    const toggleBtn = document.getElementById('themeToggleBtn');
    expect(toggleBtn).toBeInTheDocument();
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');

    fireEvent.click(toggleBtn);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem('mocostore_theme')).toBe('dark');

    fireEvent.click(toggleBtn);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(localStorage.getItem('mocostore_theme')).toBe('light');
  });

  it('redirects legacy app URLs by app id (/app.html?id=, /?id=, /-pushId)', async () => {
    renderAt('/app.html?id=app1');
    expect(await screen.findByRole('heading', { name: 'Moco Runner' })).toBeInTheDocument();

    renderAt('/?id=app1');
    expect((await screen.findAllByRole('heading', { name: 'Moco Runner' })).length).toBeGreaterThan(0);

    renderAt('/-OkjIhK6-Od12kC9uTrR');
    expect(await screen.findByRole('heading', { name: /App Not Found/i })).toBeInTheDocument();

    renderAt('/app.html');
    expect(await screen.findByRole('heading', { name: /All Apps/i })).toBeInTheDocument();
  });

  it('renders Contact page with live messages and Not Found page', () => {
    renderAt('/contact');
    expect(screen.getByRole('heading', { name: /Contact Messages/i })).toBeInTheDocument();
    expect(screen.getByText(/Great Android store!/i)).toBeInTheDocument();

    renderAt('/does-not-exist');
    expect(screen.getByRole('heading', { name: /Page Not Found/i })).toBeInTheDocument();
  });

  it('allows developer to edit profile from dashboard and claim /dev/:username link', async () => {
    currentMockUser = { uid: 'user-1', email: 'dev@example.com', displayName: 'Sachin Dev' };
    renderAt('/dashboard');

    await screen.findAllByText('Moco Runner');
    expect(document.getElementById('dashProfileAvatarImg')).toHaveAttribute('src', '/assets/boy.gif');

    const editProfileBtn = document.getElementById('dashEditProfileBtn');
    expect(editProfileBtn).toBeInTheDocument();
    fireEvent.click(editProfileBtn);

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(document.getElementById('editProfileAvatarPreview')).toHaveAttribute('src', '/assets/boy.gif');

    fireEvent.change(document.getElementById('editProfileDisplayName'), {
      target: { value: 'Sachin Patel' },
    });
    fireEvent.change(document.getElementById('editProfileUsername'), {
      target: { value: 'sachinpatel' },
    });
    fireEvent.click(document.getElementById('editProfileGenderGirl'));
    expect(document.getElementById('editProfileAvatarPreview')).toHaveAttribute('src', '/assets/girl.gif');
    fireEvent.change(document.getElementById('editProfileBio'), {
      target: { value: 'Android indie developer & creator of Moco Runner.' },
    });
    fireEvent.change(document.getElementById('editProfileWebsite'), {
      target: { value: 'https://mocosn.in' },
    });
    fireEvent.change(document.getElementById('editProfileGithub'), {
      target: { value: 'https://github.com/sachinpatel' },
    });

    fireEvent.submit(document.getElementById('editProfileDialogForm'));

    const publicLink = await screen.findByRole('link', { name: /\/dev\/sachinpatel/i });
    expect(publicLink).toHaveAttribute('href', '/dev/sachinpatel');
    expect(mockUsernames.sachinpatel).toBe('user-1');
    expect(mockProfiles['user-1'].gender).toBe('girl');
    expect(document.getElementById('dashProfileAvatarImg')).toHaveAttribute('src', '/assets/girl.gif');
    expect(document.querySelector('.nav-account-avatar-img')).toHaveAttribute('src', '/assets/girl.gif');
    expect(mockApps.app1.ownerUsername).toBe('sachinpatel');
  });

  it('rejects leading underscore and existing usernames live and on submit when editing profile', async () => {
    currentMockUser = { uid: 'user-1', email: 'dev@example.com', displayName: 'Sachin Dev' };
    renderAt('/dashboard');

    await screen.findAllByText('Moco Runner');
    fireEvent.click(document.getElementById('dashEditProfileBtn'));

    const usernameInput = document.getElementById('editProfileUsername');
    const form = document.getElementById('editProfileDialogForm');

    // Leading underscore check (live + submit)
    fireEvent.change(usernameInput, { target: { value: '_sachin' } });
    expect(document.getElementById('usernameAvailabilityMsg')).toHaveTextContent(/cannot start with "_"/i);
    fireEvent.submit(form);
    await waitFor(() => {
      expect(document.getElementById('editProfileDialogError')).toHaveTextContent(
        /cannot start with "_"/i
      );
    });

    // Existing taken username check (live + submit)
    fireEvent.change(usernameInput, { target: { value: 'mocoteam' } });
    await waitFor(() => {
      expect(document.getElementById('usernameAvailabilityMsg')).toHaveTextContent(
        /already exists.*create another username/i
      );
    });
    fireEvent.submit(form);
    await waitFor(() => {
      expect(document.getElementById('editProfileDialogError')).toHaveTextContent(
        /already exists.*create another username/i
      );
    });

    // Valid unused username shows available status
    fireEvent.change(usernameInput, { target: { value: 'fresh_dev1' } });
    await waitFor(() => {
      expect(document.getElementById('usernameAvailabilityMsg')).toHaveTextContent(
        /@fresh_dev1 is available/i
      );
    });
  });

  it('renders public /dev/:username profile page without top nav and links developer from app detail page', async () => {
    const devView = renderAt('/dev/mocoteam');
    expect(await screen.findByRole('heading', { name: 'Moco Team' })).toBeInTheDocument();
    expect(document.getElementById('publicDevAvatarImg')).toHaveAttribute('src', '/assets/girl.gif');
    expect(document.querySelector('.dev-showcase-container')).toBeInTheDocument();
    expect(document.querySelector('.dev-showcase-card')).toBeInTheDocument();
    expect(screen.getByLabelText('Verified Developer')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Get In Touch/i })).toHaveAttribute('href', 'https://mocosn.in');
    expect(screen.getByRole('link', { name: /GitHub profile/i })).toHaveAttribute(
      'href',
      'https://github.com/mocoteam'
    );
    expect(screen.getByRole('button', { name: /Share Profile/i })).toBeInTheDocument();
    expect(document.querySelector('header.header')).not.toBeInTheDocument();
    expect(document.getElementById('navList')).not.toBeInTheDocument();
    expect(document.body).toHaveClass('no-top-navbar');
    expect(screen.getByText('@mocoteam')).toBeInTheDocument();
    expect(screen.getByText(/Building clean Android tools for developers\./i)).toBeInTheDocument();
    expect(screen.getByText('Dev ToolKit')).toBeInTheDocument();
    expect(screen.queryByText('Moco Runner')).not.toBeInTheDocument();
    expect(screen.queryByText('other@example.com')).not.toBeInTheDocument();
    devView.unmount();
    expect(document.body).not.toHaveClass('no-top-navbar');

    const missingView = renderAt('/dev/unknown-handle');
    expect(await screen.findByRole('heading', { name: /Developer Not Found/i })).toBeInTheDocument();
    expect(document.querySelector('header.header')).not.toBeInTheDocument();
    missingView.unmount();

    renderAt('/app/app2');
    await screen.findByRole('heading', { name: 'Dev ToolKit' });
    expect(document.querySelector('header.header')).toBeInTheDocument();
    const devLink = document.getElementById('appDeveloper');
    expect(devLink).toHaveAttribute('href', '/dev/mocoteam');
  });

  it('renders empty dashboard CTA button inside centered empty-state container', async () => {
    currentMockUser = { uid: 'user-empty', email: 'empty@example.com', displayName: 'Fresh Dev' };
    renderAt('/dashboard');

    const ctaBtn = await screen.findByRole('button', { name: /List Your First App/i });
    expect(ctaBtn).toHaveClass('btn', 'btn-primary');
    expect(ctaBtn.closest('.bug-empty-state')).toBeInTheDocument();

    fireEvent.click(ctaBtn);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('uses configured default Google Client ID unless overridden or disabled via VITE_GOOGLE_CLIENT_ID', async () => {
    expect(getGoogleClientId()).toBe(DEFAULT_GOOGLE_CLIENT_ID);

    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'custom-client.apps.googleusercontent.com');
    expect(getGoogleClientId()).toBe('custom-client.apps.googleusercontent.com');

    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '');
    expect(getGoogleClientId()).toBe('');
    renderAt('/');
    await screen.findAllByText('Moco Runner');

    expect(document.querySelector(`script[src="${GIS_SCRIPT_URL}"]`)).toBeNull();
  });

  it('initializes Google One Tap with default client ID when signed out, signs in with Firebase credential, and updates header', async () => {
    let capturedInitConfig = null;
    const initializeMock = vi.fn((config) => {
      capturedInitConfig = config;
    });
    const promptMock = vi.fn();
    const cancelMock = vi.fn();
    const disableAutoSelectMock = vi.fn();

    renderAt('/');
    await screen.findAllByText('Moco Runner');

    const gisScript = await waitFor(() => {
      const el = document.querySelector(`script[src="${GIS_SCRIPT_URL}"]`);
      expect(el).not.toBeNull();
      return el;
    });

    window.google = {
      accounts: {
        id: {
          initialize: initializeMock,
          prompt: promptMock,
          cancel: cancelMock,
          disableAutoSelect: disableAutoSelectMock,
        },
      },
    };
    fireEvent.load(gisScript);

    await waitFor(() => {
      expect(initializeMock).toHaveBeenCalledWith(
        expect.objectContaining({
          client_id: DEFAULT_GOOGLE_CLIENT_ID,
          auto_select: false,
          cancel_on_tap_outside: false,
          context: 'signin',
          itp_support: true,
          callback: expect.any(Function),
        })
      );
      expect(promptMock).toHaveBeenCalledTimes(1);
    });

    // Empty credentials from GIS callback should be ignored safely
    await act(async () => {
      capturedInitConfig.callback({ credential: '   ' });
    });
    expect(firebaseLib.signInWithCredential).not.toHaveBeenCalled();

    // Valid credential signs user in via Firebase Auth
    await act(async () => {
      capturedInitConfig.callback({ credential: 'mock.google.id.token' });
    });

    expect(firebaseLib.GoogleAuthProvider.credential).toHaveBeenCalledWith('mock.google.id.token');
    expect(firebaseLib.signInWithCredential).toHaveBeenCalledTimes(1);
    expect((await screen.findAllByText('Harry Smith')).length).toBeGreaterThanOrEqual(1);
    expect(document.querySelector('.nav-account-name')).toHaveTextContent('Harry Smith');
    expect(screen.getByText(/Signed in with Google!/i)).toBeInTheDocument();
    expect(document.getElementById('headerLoginBtn')).not.toBeInTheDocument();

    // Explicit logout calls disableAutoSelect and does not immediately re-prompt One Tap
    promptMock.mockClear();
    fireEvent.click(document.getElementById('headerLogoutBtn'));
    await waitFor(() => {
      expect(firebaseLib.signOut).toHaveBeenCalledTimes(1);
    });
    expect(disableAutoSelectMock).toHaveBeenCalledTimes(1);
    expect(promptMock).not.toHaveBeenCalled();
  });

  it('redirects from /login after Google One Tap sign-in and suppresses re-prompt after dismissal', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '96132308835-testclient.apps.googleusercontent.com');

    let capturedInitConfig = null;
    let capturedPromptCb = null;
    window.google = {
      accounts: {
        id: {
          initialize: vi.fn((config) => {
            capturedInitConfig = config;
          }),
          prompt: vi.fn((cb) => {
            capturedPromptCb = cb;
          }),
          cancel: vi.fn(),
          disableAutoSelect: vi.fn(),
        },
      },
    };

    const view = renderAt('/login?redirect=%2Fupload');
    await waitFor(() => {
      expect(window.google.accounts.id.prompt).toHaveBeenCalledTimes(1);
    });

    // Clicking Continue inside One Tap on /login signs in and redirects to /upload
    await act(async () => {
      capturedInitConfig.callback({ credential: 'mock.redirect.token' });
    });
    expect(await screen.findByRole('heading', { name: /List Your App/i })).toBeInTheDocument();
    view.unmount();

    // Dismissal sets session suppression without breaking subsequent navigation
    currentMockUser = null;
    window.google.accounts.id.prompt.mockClear();
    renderAt('/');
    await waitFor(() => {
      expect(window.google.accounts.id.prompt).toHaveBeenCalledTimes(1);
    });

    act(() => {
      capturedPromptCb({
        isDismissedMoment: () => true,
        getDismissedReason: () => 'user_cancel',
      });
    });

    expect(document.getElementById('googleOneTapFallback')).not.toBeInTheDocument();
    fireEvent.click(document.querySelector('#navList a[href="/apps"]'));
    expect(await screen.findByRole('heading', { name: /All Apps/i })).toBeInTheDocument();
    expect(window.google.accounts.id.prompt).toHaveBeenCalledTimes(1);
    expect(document.getElementById('googleOneTapFallback')).not.toBeInTheDocument();
  });

  it('shows friendly toast on Google One Tap credential error and deduplicates GIS script loading', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '96132308835-testclient.apps.googleusercontent.com');
    firebaseLib.signInWithCredential.mockRejectedValueOnce({ code: 'auth/invalid-credential' });

    let capturedInitConfig = null;
    window.google = {
      accounts: {
        id: {
          initialize: vi.fn((config) => {
            capturedInitConfig = config;
          }),
          prompt: vi.fn(),
          cancel: vi.fn(),
          disableAutoSelect: vi.fn(),
        },
      },
    };

    renderAt('/');
    await waitFor(() => {
      expect(window.google.accounts.id.prompt).toHaveBeenCalledTimes(1);
    });

    await act(async () => {
      capturedInitConfig.callback({ credential: 'expired.token' });
    });
    expect(await screen.findByText(/Google One Tap credential was invalid or expired/i)).toBeInTheDocument();

    // Deduplicated script loading + error recovery when script fails
    delete window.google;
    __resetGoogleIdentityScriptCacheForTests();
    const p1 = loadGoogleIdentityScript();
    const p2 = loadGoogleIdentityScript();
    const scripts = document.querySelectorAll(`script[src="${GIS_SCRIPT_URL}"]`);
    expect(scripts).toHaveLength(1);
    fireEvent.error(scripts[0]);
    await expect(p1).rejects.toThrow(/Failed to load Google Identity Services script/i);
    await expect(p2).rejects.toThrow(/Failed to load Google Identity Services script/i);
    expect(document.querySelectorAll(`script[src="${GIS_SCRIPT_URL}"]`)).toHaveLength(0);
  });

  it('shows fallback prompt when GIS is in cooldown, hides on close, and shows again on reload while signed out', async () => {
    window.google = {
      accounts: {
        id: {
          initialize: vi.fn(),
          prompt: vi.fn((cb) => {
            cb({
              isNotDisplayed: () => true,
              getNotDisplayedReason: () => 'suppressed_by_user',
            });
          }),
          cancel: vi.fn(),
          disableAutoSelect: vi.fn(),
        },
      },
    };

    const firstVisit = renderAt('/');
    expect(await screen.findByText(/Sign in to MocoStore with Google/i)).toBeInTheDocument();

    // Closing hides it for the current page view without persisting across reloads
    fireEvent.click(document.getElementById('googleOneTapCloseBtn'));
    expect(document.getElementById('googleOneTapFallback')).not.toBeInTheDocument();
    firstVisit.unmount();

    // Simulated reload/refresh while still signed out shows the prompt again
    const reloadVisit = renderAt('/');
    expect(await screen.findByText(/Sign in to MocoStore with Google/i)).toBeInTheDocument();

    // Clicking Continue with Google signs the user in via Firebase popup and hides the card
    fireEvent.click(document.getElementById('googleOneTapContinueBtn'));
    await waitFor(() => {
      expect(firebaseLib.signInWithPopup).toHaveBeenCalledTimes(1);
    });
    expect(document.getElementById('googleOneTapFallback')).not.toBeInTheDocument();
    expect((await screen.findAllByText('Google Dev')).length).toBeGreaterThanOrEqual(1);
    reloadVisit.unmount();

    // On /login, fallback floating card is omitted since LoginPage already renders Google Sign-In
    currentMockUser = null;
    const loginView = renderAt('/login');
    await screen.findByRole('button', { name: /Continue with Google/i });
    expect(document.getElementById('googleOneTapFallback')).not.toBeInTheDocument();
    loginView.unmount();

    // Immediate isSkippedMoment() (FedCM cooldown) also triggers fallback on fresh reload
    window.google.accounts.id.prompt = vi.fn((cb) => {
      cb({
        isSkippedMoment: () => true,
        getSkippedReason: () => '',
      });
    });
    renderAt('/');
    expect(await screen.findByText(/Sign in to MocoStore with Google/i)).toBeInTheDocument();
  });

  it('displays Google profile image and user details across header, dashboard, upload, edit dialog, and public profile', async () => {
    const googleUser = {
      uid: 'user-onetap',
      email: 'hsmith@gmail.com',
      displayName: 'Harry Smith',
      photoURL: 'https://lh3.googleusercontent.com/a/harry-photo',
      providerData: [
        {
          providerId: 'google.com',
          displayName: 'Harry Smith',
          email: 'hsmith@gmail.com',
          photoURL: 'https://lh3.googleusercontent.com/a/harry-photo',
        },
      ],
    };

    // Security & helper checks: rejects unsafe photoURL and falls back cleanly
    expect(
      resolveUserAvatar(
        { uid: 'bad', photoURL: 'javascript:alert(1)' },
        null
      )
    ).toBe('/assets/boy.gif');
    expect(
      getGoogleProviderProfile({
        providerData: [{ providerId: 'google.com', photoURL: 'https://lh3.googleusercontent.com/a/p' }],
      }).photoUrl
    ).toBe('https://lh3.googleusercontent.com/a/p');
    expect(resolveUserDisplayName(googleUser, null)).toBe('Harry Smith');

    // Sign in with Google on dashboard (even with legacy RTDB profile lacking photoUrl)
    currentMockUser = googleUser;
    mockUsernames.harrylegacy = 'user-onetap';
    mockProfiles['user-onetap'] = {
      uid: 'user-onetap',
      username: 'harrylegacy',
      displayName: '',
      gender: 'boy',
      photoUrl: '',
    };
    const dashView = renderAt('/dashboard');

    expect(await screen.findByRole('heading', { name: /Welcome back, Harry Smith/i })).toBeInTheDocument();
    await waitFor(() => {
      expect(mockProfiles['user-onetap'].photoUrl).toBe('https://lh3.googleusercontent.com/a/harry-photo');
      expect(mockProfiles['user-onetap'].displayName).toBe('Harry Smith');
    });
    expect(document.getElementById('dashProfileAvatarImg')).toHaveAttribute(
      'src',
      'https://lh3.googleusercontent.com/a/harry-photo'
    );
    expect(document.querySelector('.nav-account-avatar-img')).toHaveAttribute(
      'src',
      'https://lh3.googleusercontent.com/a/harry-photo'
    );
    expect(document.querySelector('.nav-account-name')).toHaveTextContent('Harry Smith');
    expect(screen.getByText(/hsmith@gmail\.com/i)).toBeInTheDocument();

    // Edit Profile defaults to Google photo & Google display name and saves photoUrl to RTDB
    fireEvent.click(document.getElementById('dashEditProfileBtn'));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(document.getElementById('editProfileDisplayName')).toHaveValue('Harry Smith');
    expect(document.getElementById('editProfileAvatarGoogle')).toHaveAttribute('aria-checked', 'true');
    expect(document.getElementById('editProfileAvatarPreview')).toHaveAttribute(
      'src',
      'https://lh3.googleusercontent.com/a/harry-photo'
    );

    fireEvent.change(document.getElementById('editProfileUsername'), {
      target: { value: 'harrysmith' },
    });
    fireEvent.submit(document.getElementById('editProfileDialogForm'));

    await waitFor(() => {
      expect(mockProfiles['user-onetap'].photoUrl).toBe('https://lh3.googleusercontent.com/a/harry-photo');
    });
    dashView.unmount();

    // Upload page uses Google photo instead of letter initial / default avatar
    const uploadView = renderAt('/upload');
    expect(await screen.findByRole('heading', { name: /List Your App/i })).toBeInTheDocument();
    expect(document.getElementById('uploadAccountAvatarImg')).toHaveAttribute(
      'src',
      'https://lh3.googleusercontent.com/a/harry-photo'
    );
    uploadView.unmount();

    // Public /dev/:username profile displays saved Google profile photo even when visited signed-out
    currentMockUser = null;
    const pubView = renderAt('/dev/harrysmith');
    expect(await screen.findByRole('heading', { name: 'Harry Smith' })).toBeInTheDocument();
    expect(document.getElementById('publicDevAvatarImg')).toHaveAttribute(
      'src',
      'https://lh3.googleusercontent.com/a/harry-photo'
    );
    pubView.unmount();

    // Explicitly switching to Girl avatar overrides Google photo on dashboard and /dev/:username
    currentMockUser = googleUser;
    const dashSwitchView = renderAt('/dashboard');
    await screen.findByRole('heading', { name: /Welcome back, Harry Smith/i });
    fireEvent.click(document.getElementById('dashEditProfileBtn'));
    fireEvent.click(await screen.findByRole('radio', { name: /Girl/i }));
    expect(document.getElementById('editProfileAvatarPreview')).toHaveAttribute('src', '/assets/girl.gif');
    fireEvent.submit(document.getElementById('editProfileDialogForm'));

    await waitFor(() => {
      expect(mockProfiles['user-onetap'].avatarType).toBe('gender');
      expect(document.getElementById('dashProfileAvatarImg')).toHaveAttribute('src', '/assets/girl.gif');
    });
    dashSwitchView.unmount();

    const switchedSlug = mockProfiles['user-onetap'].username;
    const pubSwitchedView = renderAt(`/dev/${switchedSlug}`);
    await waitFor(() => {
      expect(document.getElementById('publicDevAvatarImg')).toHaveAttribute('src', '/assets/girl.gif');
    });
    pubSwitchedView.unmount();

    // When owner visits /dev/:username with no saved RTDB profile doc yet, Google photo still displays
    mockUsernames.directgoogle = 'user-onetap';
    delete mockProfiles['user-onetap'];
    const ownerDirectPubView = renderAt('/dev/directgoogle');
    await waitFor(() => {
      expect(document.getElementById('publicDevAvatarImg')).toHaveAttribute(
        'src',
        'https://lh3.googleusercontent.com/a/harry-photo'
      );
    });
    ownerDirectPubView.unmount();
  });

  it('loads developer showcase data concurrently with Promise.all and displays loading skeleton content', async () => {
    // Rejects invalid username immediately without Firebase calls
    const invalidRes = await fetchDeveloperShowcaseData('_invalid');
    expect(invalidRes).toEqual({ profile: null, apps: [] });
    expect(firebaseLib.get).not.toHaveBeenCalled();

    // Promise.all fetches username mapping and apps concurrently before resolving showcase data
    const realImpl = firebaseLib.get.getMockImplementation();
    let resolveGate;
    const gate = new Promise((resolve) => {
      resolveGate = resolve;
    });

    firebaseLib.get.mockImplementation(async (target) => {
      if (target?._path === 'usernames/mocoteam' || target?._path === 'apps') {
        await gate;
      }
      return realImpl(target);
    });

    renderAt('/dev/mocoteam');

    const loadingEl = document.getElementById('devProfileLoading');
    expect(loadingEl).toBeInTheDocument();
    expect(loadingEl).toHaveAttribute('aria-busy', 'true');
    expect(document.querySelector('.dev-showcase-skeleton')).toBeInTheDocument();
    expect(document.querySelectorAll('.skeleton-card').length).toBeGreaterThanOrEqual(1);

    // Both usernames/mocoteam and apps calls are initiated concurrently before gate resolves
    const requestedPaths = firebaseLib.get.mock.calls.map(([target]) => target?._path);
    expect(requestedPaths).toContain('usernames/mocoteam');
    expect(requestedPaths).toContain('apps');

    await act(async () => {
      resolveGate();
    });

    expect(await screen.findByRole('heading', { name: 'Moco Team' })).toBeInTheDocument();
    expect(document.getElementById('devProfileLoading')).not.toBeInTheDocument();
    expect(screen.getByText('Dev ToolKit')).toBeInTheDocument();

    firebaseLib.get.mockImplementation(realImpl);
  });
});
