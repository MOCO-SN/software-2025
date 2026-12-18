import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import Layout from './components/Layout';
import GoogleOneTap from './components/GoogleOneTap';
import HomePage from './pages/HomePage';
import AllAppsPage from './pages/AllAppsPage';
import AppDetailPage from './pages/AppDetailPage';
import UploadPage from './pages/UploadPage';
import DeveloperDashboardPage from './pages/DeveloperDashboardPage';
import DeveloperProfilePage from './pages/DeveloperProfilePage';
import LoginPage from './pages/LoginPage';
import BugReportPage from './pages/BugReportPage';
import BugReportsPage from './pages/BugReportsPage';
import ContactPage from './pages/ContactPage';
import NotFoundPage from './pages/NotFoundPage';

export function RequireAuth({ children }) {
  const { user, authLoading } = useAuth();
  const location = useLocation();

  if (authLoading) {
    return (
      <Layout searchRedirectPath="/apps">
        <main className="section">
          <div className="container">
            <div className="app-detail-loading">
              <div className="spinner" />
              <p style={{ color: 'var(--text-secondary)', fontSize: '15px' }}>
                Checking your developer session...
              </p>
            </div>
          </div>
        </main>
      </Layout>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: `${location.pathname}${location.search}` }} replace />;
  }

  return children;
}

const SAFE_APP_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

function extractSafeAppId(raw) {
  const trimmed = (raw || '').trim();
  return SAFE_APP_ID_RE.test(trimmed) ? trimmed : '';
}

function LegacyAppHtmlRedirect() {
  const [searchParams] = useSearchParams();
  const appId = extractSafeAppId(searchParams.get('id'));
  if (appId) {
    return <Navigate to={`/app?id=${encodeURIComponent(appId)}`} replace />;
  }
  return <Navigate to="/apps" replace />;
}

function HomeOrLegacyIdRoute() {
  const [searchParams] = useSearchParams();
  const appId = extractSafeAppId(searchParams.get('id'));
  if (appId) {
    return <Navigate to={`/app?id=${encodeURIComponent(appId)}`} replace />;
  }
  return <HomePage />;
}

function LegacyIndexRedirect() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const appId = extractSafeAppId(searchParams.get('id'));
  if (appId) {
    return <Navigate to={`/app?id=${encodeURIComponent(appId)}`} replace />;
  }
  return <Navigate to={`/${location.search}`} replace />;
}

function LegacyPushIdOrNotFound() {
  const location = useLocation();
  const match = location.pathname.match(/^\/(-[A-Za-z0-9_-]{7,127})$/);
  if (match) {
    return <Navigate to={`/app?id=${encodeURIComponent(match[1])}`} replace />;
  }
  return <NotFoundPage />;
}

export function AppRoutes() {
  return (
    <>
      <GoogleOneTap />
      <Routes>
      <Route path="/" element={<HomeOrLegacyIdRoute />} />
      <Route path="/index.html" element={<LegacyIndexRedirect />} />
      <Route path="/apps" element={<AllAppsPage />} />
      <Route path="/apps.html" element={<AllAppsPage />} />
      <Route path="/app" element={<AppDetailPage />} />
      <Route path="/app/:id" element={<AppDetailPage />} />
      <Route path="/app.html" element={<LegacyAppHtmlRedirect />} />
      <Route path="/dev" element={<Navigate to="/apps" replace />} />
      <Route path="/dev/:username" element={<DeveloperProfilePage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/login.html" element={<Navigate to="/login" replace />} />
      <Route
        path="/dashboard"
        element={
          <RequireAuth>
            <DeveloperDashboardPage />
          </RequireAuth>
        }
      />
      <Route
        path="/dashboard.html"
        element={
          <RequireAuth>
            <DeveloperDashboardPage />
          </RequireAuth>
        }
      />
      <Route
        path="/upload"
        element={
          <RequireAuth>
            <UploadPage />
          </RequireAuth>
        }
      />
      <Route
        path="/upload.html"
        element={
          <RequireAuth>
            <UploadPage />
          </RequireAuth>
        }
      />
      <Route path="/bugreport" element={<BugReportPage />} />
      <Route path="/bugreport.html" element={<BugReportPage />} />
      <Route path="/bugreports" element={<BugReportsPage />} />
      <Route path="/bugreports.html" element={<BugReportsPage />} />
      <Route path="/contact" element={<ContactPage />} />
      <Route path="/assets/contact.html" element={<ContactPage />} />
      <Route path="*" element={<LegacyPushIdOrNotFound />} />
    </Routes>
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
