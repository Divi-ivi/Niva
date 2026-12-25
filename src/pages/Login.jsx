import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { useAuth } from '../context/AuthContext';
import { loginUser, sendPasswordReset } from '../services/authService';
import { validateEmail } from '../utils/validators';

export function Login() {
  const { isDemoMode, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectFrom = location.state?.from;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [resetMode, setResetMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetNotice, setResetNotice] = useState('');
  const [resetting, setResetting] = useState(false);

  async function doLogin(targetEmail, targetPassword) {
    setError('');
    const emailErr = validateEmail(targetEmail);
    if (emailErr) {
      setError(emailErr);
      return;
    }
    if (!targetPassword) {
      setError('Password is required.');
      return;
    }

    setLoading(true);
    try {
      const loggedIn = await loginUser({ email: targetEmail, password: targetPassword });
      await refreshProfile(loggedIn?.uid);
      if (!loggedIn?.emailVerified) {
        navigate('/verify-email', {
          replace: true,
          state: { from: redirectFrom || '/tasks' },
        });
        return;
      }
      navigate(redirectFrom || '/tasks', { replace: true });
    } catch (err) {
      setError(err.message || 'Invalid email or password.');
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    doLogin(email, password);
  }

  async function handleResetSubmit(e) {
    e.preventDefault();
    setResetError('');
    setResetNotice('');

    const emailErr = validateEmail(resetEmail);
    if (emailErr) {
      setResetError(emailErr);
      return;
    }

    setResetting(true);
    try {
      const res = await sendPasswordReset(resetEmail);
      setResetNotice(
        `Password reset link sent to ${res.email}. Check your inbox and Spam/Junk folder.`
      );
    } catch (err) {
      setResetError(err.message || 'Could not send password reset email.');
    } finally {
      setResetting(false);
    }
  }

  return (
    <PageShell hideBottomNav>
      <div className="page-center-card">
        <Card large className="stack-md">
          {resetMode ? (
            <>
              <div className="stack-sm" style={{ gap: '4px' }}>
                <h1>Reset your password</h1>
                <p className="text-muted">
                  Enter your account email and Firebase will send you a password reset link.
                </p>
              </div>

              <form className="stack-md" onSubmit={handleResetSubmit} noValidate>
                <Input
                  id="reset-email"
                  type="email"
                  label="Email"
                  placeholder="you@example.com"
                  value={resetEmail}
                  disabled={resetting}
                  onChange={(e) => setResetEmail(e.target.value)}
                />

                {resetNotice && (
                  <div className="notice notice--success" role="status">
                    {resetNotice}
                  </div>
                )}

                {resetError && (
                  <div className="notice notice--error" role="alert">
                    {resetError}
                  </div>
                )}

                <Button type="submit" variant="primary" fullWidth loading={resetting}>
                  Send reset link
                </Button>

                <button
                  type="button"
                  className="niva-btn niva-btn--ghost niva-btn--full"
                  disabled={resetting}
                  onClick={() => {
                    setResetMode(false);
                    setResetError('');
                    setResetNotice('');
                  }}
                >
                  Back to log in
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="stack-sm" style={{ gap: '4px' }}>
                <h1>Welcome back</h1>
                <p className="text-muted">
                  Log in to post gigs, apply, and manage your profile.
                </p>
              </div>

              <form className="stack-md" onSubmit={handleSubmit} noValidate>
                <Input
                  id="login-email"
                  type="email"
                  label="Email"
                  placeholder="you@example.com"
                  value={email}
                  disabled={loading}
                  onChange={(e) => setEmail(e.target.value)}
                />

                <Input
                  id="login-password"
                  type="password"
                  label="Password"
                  placeholder="Your password"
                  value={password}
                  disabled={loading}
                  onChange={(e) => setPassword(e.target.value)}
                />

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '-6px' }}>
                  <button
                    type="button"
                    className="niva-btn niva-btn--ghost niva-btn--sm"
                    disabled={loading}
                    onClick={() => {
                      setResetEmail(email);
                      setResetError('');
                      setResetNotice('');
                      setResetMode(true);
                    }}
                  >
                    Forgot password?
                  </button>
                </div>

                {error && (
                  <div className="notice notice--error" role="alert">
                    {error}
                  </div>
                )}

                <Button type="submit" variant="primary" fullWidth loading={loading}>
                  Log in
                </Button>
              </form>

              <p className="text-small" style={{ textAlign: 'center' }}>
                New to Niva?{' '}
                <Link to="/signup" style={{ fontWeight: 600 }}>
                  Create an account
                </Link>
              </p>
            </>
          )}

          {isDemoMode && (
            <div
              className="notice notice--info stack-sm"
              style={{ flexDirection: 'column', gap: '10px' }}
            >
              <span className="text-small" style={{ fontWeight: 600 }}>
                Demo accounts (local preview mode — password: <code>demo123</code>)
              </span>
              <div className="row-wrap">
                <Button
                  size="sm"
                  variant="soft"
                  onClick={() => doLogin('meera@niva.demo', 'demo123')}
                >
                  Meera (Verified)
                </Button>
                <Button
                  size="sm"
                  variant="soft"
                  onClick={() => doLogin('vikram@niva.demo', 'demo123')}
                >
                  Vikram (Unverified)
                </Button>
                <Button
                  size="sm"
                  variant="soft"
                  onClick={() => doLogin('ananya@niva.demo', 'demo123')}
                >
                  Ananya (18+)
                </Button>
                <Button
                  size="sm"
                  variant="soft"
                  onClick={() => doLogin('aarav@niva.demo', 'demo123')}
                >
                  Aarav (15–17)
                </Button>
                <Button
                  size="sm"
                  variant="soft"
                  onClick={() => doLogin('diya@niva.demo', 'demo123')}
                >
                  Diya (12–14 · Unverified)
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </PageShell>
  );
}
