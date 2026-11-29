import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { useAuth } from '../context/AuthContext';
import { loginUser } from '../services/authService';
import { ROLES } from '../utils/constants';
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
      const loadedProfile = await refreshProfile(loggedIn?.uid);
      if (redirectFrom) {
        navigate(redirectFrom, { replace: true });
      } else {
        navigate(loadedProfile?.role === ROLES.POSTER ? '/my-tasks' : '/tasks', {
          replace: true,
        });
      }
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

  return (
    <PageShell hideBottomNav>
      <div className="page-center-card">
        <Card large>
          <form className="stack-md" onSubmit={handleSubmit} noValidate>
            <div className="stack-sm" style={{ gap: '4px' }}>
              <h1>Welcome back</h1>
              <p className="text-muted">Log in to manage your gigs and profile.</p>
            </div>

            <Input
              id="login-email"
              type="email"
              label="Email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />

            <Input
              id="login-password"
              type="password"
              label="Password"
              placeholder="Your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            {error && (
              <div className="notice notice--error" role="alert">
                {error}
              </div>
            )}

            <Button type="submit" variant="primary" fullWidth loading={loading}>
              Log in
            </Button>

            <p className="text-small" style={{ textAlign: 'center' }}>
              New to Niva?{' '}
              <Link to="/signup" style={{ fontWeight: 600 }}>
                Create an account
              </Link>
            </p>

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
                    Meera (Poster)
                  </Button>
                  <Button
                    size="sm"
                    variant="soft"
                    onClick={() => doLogin('vikram@niva.demo', 'demo123')}
                  >
                    Vikram (Unverified Poster)
                  </Button>
                  <Button
                    size="sm"
                    variant="soft"
                    onClick={() => doLogin('ananya@niva.demo', 'demo123')}
                  >
                    Ananya (Worker)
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
          </form>
        </Card>
      </div>
    </PageShell>
  );
}
