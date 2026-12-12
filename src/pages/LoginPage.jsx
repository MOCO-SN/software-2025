import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import Layout from '../components/Layout';
import { getAuthErrorMessage, getSafeRedirectPath, useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { updatePageSeo } from '../lib/seo';

export default function LoginPage() {
  const { user, authLoading, signInWithEmail, signUpWithEmail, signInWithGoogle, resetPassword } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const rawRedirect = location.state?.from || searchParams.get('redirect') || '/dashboard';
  const redirectTarget = getSafeRedirectPath(rawRedirect, '/dashboard');

  const [mode, setMode] = useState('signin'); // 'signin' | 'signup' | 'reset'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    updatePageSeo({
      title: 'Developer Login – MocoStore',
      description: 'Sign in or create a developer account to list and edit your Android apps on MocoStore.',
      canonicalPath: '/login',
      robots: 'noindex, nofollow',
    });
  }, []);

  useEffect(() => {
    if (!authLoading && user) {
      navigate(redirectTarget, { replace: true });
    }
  }, [authLoading, user, navigate, redirectTarget]);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setErrorMsg('');
    setSuccessMsg('');
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setSuccessMsg('');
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMsg('Please enter your email address.');
      return;
    }

    if (mode === 'reset') {
      setSubmitting(true);
      try {
        await resetPassword(trimmedEmail);
        setSuccessMsg('Password reset link sent! Check your email inbox (and spam folder).');
      } catch (err) {
        setErrorMsg(getAuthErrorMessage(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'signup') {
      if (!name.trim()) {
        setErrorMsg('Please enter your developer or display name.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'signup') {
        await signUpWithEmail({ name: name.trim(), email: trimmedEmail, password });
        showToast('Account created! Welcome to MocoStore.');
      } else {
        await signInWithEmail(trimmedEmail, password);
        showToast('Signed in successfully!');
      }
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
              <i className="fas fa-shield-alt" /> Developer Hub Authentication
            </div>

            {mode !== 'reset' && (
              <div className="upload-tabs" role="tablist" aria-label="Authentication Mode">
                <button
                  type="button"
                  role="tab"
                  id="tabSignInBtn"
                  aria-selected={mode === 'signin'}
                  className={`upload-tab-btn${mode === 'signin' ? ' active' : ''}`}
                  onClick={() => switchMode('signin')}
                >
                  <i className="fas fa-sign-in-alt" /> Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  id="tabSignUpBtn"
                  aria-selected={mode === 'signup'}
                  className={`upload-tab-btn${mode === 'signup' ? ' active' : ''}`}
                  onClick={() => switchMode('signup')}
                >
                  <i className="fas fa-user-plus" /> Create Account
                </button>
              </div>
            )}

            <h2>
              <i
                className={`fas ${
                  mode === 'signup' ? 'fa-user-plus' : mode === 'reset' ? 'fa-key' : 'fa-user-lock'
                }`}
              />{' '}
              {mode === 'signup'
                ? 'Create Developer Account'
                : mode === 'reset'
                ? 'Reset Password'
                : 'Developer Sign In'}
            </h2>
            <p className="upload-subtitle">
              {mode === 'reset'
                ? 'Enter your account email and we will send you a password reset link.'
                : 'Sign in to list new Android apps and edit your existing listings.'}
            </p>

            {mode !== 'reset' && (
              <>
                <button
                  type="button"
                  id="googleSignInBtn"
                  className="btn-google-auth"
                  disabled={submitting}
                  onClick={handleGoogleSignIn}
                >
                  <i className="fab fa-google" /> Continue with Google
                </button>

                <div className="auth-divider">
                  <span>or continue with email</span>
                </div>
              </>
            )}

            {errorMsg && (
              <div id="authErrorBox" className="access-error-alert" style={{ marginBottom: '16px' }}>
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div id="authSuccessBox" className="edit-success-alert" style={{ marginBottom: '16px' }}>
                <span>
                  <i className="fas fa-check-circle" /> {successMsg}
                </span>
              </div>
            )}

            <form id="authForm" className="upload-form" onSubmit={handleSubmit} noValidate>
              {mode === 'signup' && (
                <div className="form-group">
                  <label htmlFor="authName">
                    <i className="fas fa-user" /> Developer / Display Name *
                  </label>
                  <input
                    type="text"
                    id="authName"
                    placeholder="e.g. Sachin Patel"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>
              )}

              <div className="form-group">
                <label htmlFor="authEmail">
                  <i className="fas fa-envelope" /> Email Address *
                </label>
                <input
                  type="email"
                  id="authEmail"
                  placeholder="you@example.com"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              {mode !== 'reset' && (
                <div className="form-group">
                  <label htmlFor="authPassword">
                    <i className="fas fa-lock" /> Password *
                  </label>
                  <div className="input-with-actions">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      id="authPassword"
                      placeholder={mode === 'signup' ? 'Create password (min 6 chars)' : 'Enter your password'}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      id="toggleAuthPasswordBtn"
                      className="btn-inline-icon"
                      title="Show/Hide Password"
                      aria-label="Toggle password visibility"
                      onClick={() => setShowPassword((prev) => !prev)}
                    >
                      <i className={`fas ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`} />
                    </button>
                  </div>
                </div>
              )}

              {mode === 'signup' && (
                <div className="form-group">
                  <label htmlFor="authConfirmPassword">
                    <i className="fas fa-check-double" /> Confirm Password *
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    id="authConfirmPassword"
                    placeholder="Re-enter your password"
                    autoComplete="new-password"
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                </div>
              )}

              <div className="auth-utility-row">
                {mode === 'signin' && (
                  <button
                    type="button"
                    id="forgotPasswordBtn"
                    className="auth-link-btn"
                    onClick={() => switchMode('reset')}
                  >
                    Forgot password?
                  </button>
                )}
                {mode === 'reset' && (
                  <button
                    type="button"
                    id="backToSignInBtn"
                    className="auth-link-btn"
                    onClick={() => switchMode('signin')}
                  >
                    <i className="fas fa-arrow-left" /> Back to Sign In
                  </button>
                )}
              </div>

              <div className="form-actions">
                <button type="submit" id="authSubmitBtn" className="btn btn-primary" disabled={submitting}>
                  {submitting ? (
                    <>
                      <i className="fas fa-spinner fa-spin" /> Please wait...
                    </>
                  ) : mode === 'signup' ? (
                    <>
                      <i className="fas fa-user-plus" /> Create Account
                    </>
                  ) : mode === 'reset' ? (
                    <>
                      <i className="fas fa-paper-plane" /> Send Reset Link
                    </>
                  ) : (
                    <>
                      <i className="fas fa-sign-in-alt" /> Sign In
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </main>
    </Layout>
  );
}
