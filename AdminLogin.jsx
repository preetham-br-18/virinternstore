import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, LogOut, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  auth,
  googleProvider,
  AUTHORIZED_ADMIN_UID,
  signInWithPopup,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from './firebaseClient';
import { verifyAdminWithBackend } from './storeService';

export default function AdminLogin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [unauthorizedState, setUnauthorizedState] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (!user) {
        setUnauthorizedState(false);
        setCheckingAuth(false);
        return;
      }
      try {
        const result = await verifyAdminWithBackend(user);
        if (result.authorized && user.uid === AUTHORIZED_ADMIN_UID) {
          navigate('/admin/dashboard', { replace: true });
          return;
        }
        setUnauthorizedState(true);
        setErrorMsg('Unauthorized Admin');
      } catch {
        setUnauthorizedState(true);
        setErrorMsg('Unauthorized Admin');
      } finally {
        setCheckingAuth(false);
      }
    });
    return unsub;
  }, [navigate]);

  const handleEmailLogin = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setUnauthorizedState(false);
    setSubmitting(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const result = await verifyAdminWithBackend(cred.user);
      if (result.authorized && cred.user.uid === AUTHORIZED_ADMIN_UID) {
        navigate('/admin/dashboard', { replace: true });
      } else {
        setUnauthorizedState(true);
        setErrorMsg('Unauthorized Admin');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in.';
      if (msg.includes('auth/operation-not-allowed')) {
        setErrorMsg(
          'Email/Password sign-in is not enabled in Firebase Authentication Console yet, or use Google Sign-In.'
        );
      } else if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
        setErrorMsg('Invalid email or password.');
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    setUnauthorizedState(false);
    setSubmitting(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const result = await verifyAdminWithBackend(cred.user);
      if (result.authorized && cred.user.uid === AUTHORIZED_ADMIN_UID) {
        navigate('/admin/dashboard', { replace: true });
      } else {
        setUnauthorizedState(true);
        setErrorMsg('Unauthorized Admin');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setUnauthorizedState(false);
    setErrorMsg('');
  };

  return (
    <main className="admin-auth-page">
      <div className="container admin-auth-wrap">
        <div className="admin-auth-card">
          <div className="eyebrow dark-eyebrow">
            <span className="eyebrow-dot" /> RESTRICTED ACCESS
          </div>
          <h1>VirIntern Store Admin</h1>
          <p className="admin-auth-sub">
            Sign in with your authorized Firebase administrator credentials. Customers do not need an account to browse or buy from the store.
          </p>

          {checkingAuth ? (
            <div className="admin-notice">Verifying session...</div>
          ) : unauthorizedState && currentUser ? (
            <div className="admin-denied-box" role="alert">
              <div className="admin-denied-head">
                <ShieldAlert size={20} />
                <strong>Unauthorized Admin</strong>
              </div>
              <p>
                Signed in as <b>{currentUser.email || currentUser.uid}</b> (UID:{' '}
                <code>{currentUser.uid}</code>). This Firebase account is not authorized to access the VirIntern Store Admin Dashboard.
              </p>
              <button
                type="button"
                className="button button-dark"
                onClick={handleSignOut}
              >
                <LogOut size={16} /> Sign out and try another account
              </button>
            </div>
          ) : (
            <>
              {errorMsg && (
                <div className="admin-error-banner" role="alert">
                  <ShieldAlert size={16} />
                  <span>{errorMsg}</span>
                </div>
              )}

              <form onSubmit={handleEmailLogin} className="admin-login-form">
                <label className="admin-field">
                  <span>Admin Email</span>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@virintern.com"
                  />
                </label>

                <label className="admin-field">
                  <span>Password</span>
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                  />
                </label>

                <button
                  type="submit"
                  className="button button-dark admin-full-btn"
                  disabled={submitting}
                >
                  <Lock size={16} /> {submitting ? 'Verifying...' : 'Sign in as Admin'}
                </button>
              </form>

              <div className="admin-divider">
                <span>OR</span>
              </div>

              <button
                type="button"
                className="button admin-google-btn admin-full-btn"
                onClick={handleGoogleLogin}
                disabled={submitting}
              >
                <ShieldCheck size={16} /> Sign in with Google
              </button>
            </>
          )}

          <div className="admin-auth-footer">
            <Link to="/" className="admin-back-store">
              ← Return to VirIntern Store
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
