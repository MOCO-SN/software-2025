import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import Layout from '../components/Layout';
import { getAuthErrorMessage, getSafeRedirectPath, useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { updatePageSeo } from '../lib/seo';

export default function LoginPage() {
  const { user, authLoading, signInWithGoogle } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const rawRedirect = location.state?.from || searchParams.get('redirect') || '/dashboard';
  const redirectTarget = getSafeRedirectPath(rawRedirect, '/dashboard');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    updatePageSeo({
      title: 'Developer Login – MocoStore',
      description: 'Sign in with Google to list and edit your Android apps on MocoStore.',
      canonicalPath: '/login',
      robots: 'noindex, nofollow',
    });
  }, []);

  useEffect(() => {
    if (!authLoading && user) {
      navigate(redirectTarget, { replace: true });
    }
  }, [authLoading, user, navigate, redirectTarget]);

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setSubmitting(true);
    try {
      await signInWithGoogle();
      showToast('Signed in with Google!');
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setErrorMsg(getAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Layout searchRedirectPath="/apps">
      <main className="section">
        <div className="container">
          <div className="upload-container auth-container">
            <div className="auth-header-badge">
              <i className="fas fa-shield-alt" /> Google Authentication
            </div>

            <h2>
              <i className="fab fa-google" /> Developer Sign In
            </h2>
            <p className="upload-subtitle">
              Sign in with your Google account to list new Android apps and edit your existing listings.
            </p>

            {errorMsg && (
              <div id="authErrorBox" className="access-error-alert" style={{ marginBottom: '16px' }}>
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              id="googleSignInBtn"
              className="btn-google-auth"
              disabled={submitting}
              onClick={handleGoogleSignIn}
            >
              {submitting ? (
                <>
                  <i className="fas fa-spinner fa-spin" /> Signing in with Google...
                </>
              ) : (
                <>
                  <i className="fab fa-google" /> Continue with Google
                </>
              )}
            </button>

            <p className="auth-google-only-note">
              <i className="fas fa-lock" /> Only Google sign-in is enabled on MocoStore.
            </p>
          </div>
        </div>
      </main>
    </Layout>
  );
}
