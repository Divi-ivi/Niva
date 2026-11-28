import { Phone } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { VerifiedBadge } from '../components/safety/VerifiedBadge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { useAuth } from '../context/AuthContext';
import { verifyPhoneDemo } from '../services/userService';
import { validateOtp, validatePhone } from '../utils/validators';

export function VerifyPhone() {
  const { user, profile, refreshProfile } = useAuth();
  const [phone, setPhone] = useState(profile?.phone || '');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [verifiedNow, setVerifiedNow] = useState(Boolean(profile?.phoneVerified));

  function handleSendOtp() {
    setError('');
    const phoneErr = validatePhone(phone);
    if (phoneErr) {
      setError(phoneErr);
      return;
    }
    setOtpSent(true);
  }

  async function handleVerify(e) {
    e.preventDefault();
    setError('');

    const phoneErr = validatePhone(phone);
    if (phoneErr) {
      setError(phoneErr);
      return;
    }
    const otpErr = validateOtp(otp);
    if (otpErr) {
      setError(otpErr);
      return;
    }

    setLoading(true);
    try {
      await verifyPhoneDemo(user.uid, phone, otp);
      await refreshProfile();
      setVerifiedNow(true);
    } catch (err) {
      setError(err.message || 'Verification failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <PageShell>
      <div className="page-center-card">
        <Card large className="stack-md">
          <div className="row-wrap">
            <Phone size={20} strokeWidth={2} color="#4F6D4B" />
            <h1>Verify phone</h1>
          </div>

          <div className="notice notice--info text-small">
            <div>
              <strong>Demo: any 6 digits work.</strong> Phone verification is a demo
              placeholder for this MVP; the Verified badge does not imply government ID
              or background checks.
            </div>
          </div>

          {verifiedNow ? (
            <div className="stack-md">
              <div className="notice notice--success">
                <div className="stack-sm" style={{ gap: '8px' }}>
                  <div className="row-wrap">
                    <strong>Phone verified</strong>
                    <VerifiedBadge showDemoHint />
                  </div>
                  <span className="text-small">
                    Number saved: {profile?.phone || phone}
                  </span>
                </div>
              </div>
              <Link
                to={`/profile/${user?.uid}`}
                className="niva-btn niva-btn--primary niva-btn--full"
              >
                Back to profile
              </Link>
            </div>
          ) : (
            <form className="stack-md" onSubmit={handleVerify} noValidate>
              <Input
                id="verify-phone-input"
                type="tel"
                label="Phone number"
                placeholder="e.g. 9876543210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />

              <Button variant="soft" onClick={handleSendOtp}>
                {otpSent ? 'Resend OTP (demo)' : 'Send OTP'}
              </Button>

              {otpSent && (
                <div className="stack-md">
                  <Input
                    id="verify-otp-input"
                    label="6-digit OTP"
                    hint="Demo: any 6 digits work (e.g. 123456)."
                    placeholder="••••••"
                    maxLength={6}
                    inputMode="numeric"
                    className="otp-input"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  />

                  <Button type="submit" variant="primary" fullWidth loading={loading}>
                    Verify
                  </Button>
                </div>
              )}

              {error && (
                <div className="notice notice--error" role="alert">
                  {error}
                </div>
              )}
            </form>
          )}
        </Card>
      </div>
    </PageShell>
  );
}
