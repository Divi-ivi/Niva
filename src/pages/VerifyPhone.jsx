import { MailCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { VerifiedBadge } from '../components/safety/VerifiedBadge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useAuth } from '../context/AuthContext';
import {
  confirmDemoEmailVerification,
  resendCurrentUserVerificationEmail,
} from '../services/authService';

export function VerifyPhone() {
  const { user, profile, isDemoMode, reloadVerification, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTarget = location.state?.from || '/tasks';
  const justSignedUp = Boolean(location.state?.justSignedUp);

  const [cooldown, setCooldown] = useState(justSignedUp ? 60 : 0);
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(
    justSignedUp
      ? 'We sent a verification link to your email address. Click the link in your inbox (check Spam/Junk too), then return here.'
      : ''
  );

  const isEmailVerified = Boolean(user?.emailVerified);
  const targetEmail = user?.email || profile?.email || '';

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  async function handleCheckVerified() {
    setError('');
    setNotice('');
    setChecking(true);
    try {
      const result = await reloadVerification();
      if (result?.verified) {
        navigate(redirectTarget, { replace: true });
        return;
      }
      setError(
        'Your email is not verified yet. Open the verification link in your inbox, then click "I\'ve verified my email" again.'
      );
    } catch (err) {
      setError(err.message || 'Could not refresh email verification status.');
    } finally {
      setChecking(false);
    }
  }

  async function handleResend() {
    setError('');
    setNotice('');
    setResending(true);
    try {
      const res = await resendCurrentUserVerificationEmail();
      if (res?.alreadyVerified) {
        await reloadVerification();
        navigate(redirectTarget, { replace: true });
        return;
      }
      setCooldown(60);
      setNotice(
        `Verification link re-sent to ${targetEmail}. Check your inbox and Spam/Junk folder.`
      );
    } catch (err) {
      setError(err.message || 'Could not resend verification email.');
      if (String(err.message || '').toLowerCase().includes('wait')) {
        setCooldown(60);
      }
    } finally {
      setResending(false);
    }
  }

  async function handleChangeEmailOrSignOut() {
    setError('');
    setSigningOut(true);
    try {
      await logout();
      navigate('/signup', { replace: true });
    } catch (err) {
      setError(err.message || 'Could not sign out.');
    } finally {
      setSigningOut(false);
    }
  }

  async function handleDemoConfirm() {
    if (!isDemoMode || !user?.uid) return;
    setError('');
    await confirmDemoEmailVerification(user.uid);
    setNotice('Demo inbox link confirmed. Click "I\'ve verified my email" to continue.');
  }

  return (
    <PageShell hideBottomNav={!isEmailVerified}>
      <div className="page-center-card">
        <Card large className="stack-md">
          <div className="row-wrap">
            <MailCheck size={20} strokeWidth={2} color="#4F6D4B" />
            <h1>
              {isEmailVerified
                ? 'Email verified'
                : 'Check your inbox to verify your email'}
            </h1>
          </div>

          {isEmailVerified ? (
            <div className="stack-md">
              <div className="notice notice--success">
                <div className="stack-sm" style={{ gap: '8px' }}>
                  <div className="row-wrap">
                    <strong>Email confirmed</strong>
                    <VerifiedBadge showDemoHint />
                  </div>
                  {targetEmail && (
                    <span className="text-small">Verified email: {targetEmail}</span>
                  )}
                </div>
              </div>
              <div className="row-wrap">
                <Link to="/tasks" className="niva-btn niva-btn--primary">
                  Browse gigs
                </Link>
                <Link
                  to={`/profile/${user?.uid}`}
                  className="niva-btn niva-btn--outline"
                >
                  Back to profile
                </Link>
              </div>
            </div>
          ) : (
            <div className="stack-md">
              <div className="notice notice--info text-small">
                <div>
                  Verify{' '}
                  <strong>{targetEmail || 'your email address'}</strong> to unlock
                  browsing, posting, and applying to gigs on Niva.
                </div>
              </div>

              {notice && (
                <div className="notice notice--success" role="status">
                  {notice}
                </div>
              )}

              {error && (
                <div className="notice notice--error" role="alert">
                  {error}
                </div>
              )}

              <Button
                variant="primary"
                fullWidth
                loading={checking}
                disabled={resending || signingOut}
                onClick={handleCheckVerified}
              >
                I&apos;ve verified my email
              </Button>

              <div className="row-between" style={{ flexWrap: 'wrap' }}>
                <Button
                  variant="soft"
                  size="sm"
                  disabled={cooldown > 0 || resending || checking || signingOut}
                  loading={resending}
                  onClick={handleResend}
                >
                  {cooldown > 0
                    ? `Resend verification email (${cooldown}s)`
                    : 'Resend verification email'}
                </Button>

                <button
                  type="button"
                  className="niva-btn niva-btn--ghost niva-btn--sm"
                  disabled={checking || resending || signingOut}
                  onClick={handleChangeEmailOrSignOut}
                >
                  Change email / Sign out
                </button>
              </div>

              {isDemoMode && (
                <div className="notice notice--info stack-sm" style={{ flexDirection: 'column' }}>
                  <span className="text-small">
                    Local preview mode (Firebase env vars not set):
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleDemoConfirm}
                  >
                    Simulate inbox link click (demo mode)
                  </Button>
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
    </PageShell>
  );
}
