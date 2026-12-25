import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { StickyCta } from '../components/layout/StickyCta';
import { GuardianConsentBox } from '../components/safety/GuardianConsentBox';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { useAuth } from '../context/AuthContext';
import { signupUser } from '../services/authService';
import { ROLES } from '../utils/constants';
import {
  isMinorFromDob,
  validateDob,
  validateEmail,
  validateGuardianConsent,
  validatePassword,
} from '../utils/validators';

export function Signup() {
  const [searchParams] = useSearchParams();
  const postAfterSignup = searchParams.get('role') === 'poster';

  const navigate = useNavigate();
  const { refreshProfile } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [dob, setDob] = useState('');
  const [consent, setConsent] = useState({
    approves: false,
    linksContact: false,
    guardianName: '',
    guardianPhone: '',
  });

  const [errors, setErrors] = useState({});
  const [consentErrors, setConsentErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [accountExistsError, setAccountExistsError] = useState(false);
  const [loading, setLoading] = useState(false);

  const isMinor = useMemo(() => isMinorFromDob(dob), [dob]);
  const minorConsentComplete = useMemo(() => {
    if (!isMinor) return true;
    return validateGuardianConsent(consent).valid;
  }, [isMinor, consent]);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError('');
    setAccountExistsError(false);

    const nextErrors = {};
    if (!name || name.trim().length < 2) {
      nextErrors.name = 'Enter your full name (at least 2 characters).';
    }
    const emailErr = validateEmail(email);
    if (emailErr) nextErrors.email = emailErr;
    const passErr = validatePassword(password);
    if (passErr) nextErrors.password = passErr;
    const dobErr = validateDob(dob);
    if (dobErr) nextErrors.dob = dobErr;

    let nextConsentErrors = {};
    if (isMinor) {
      const check = validateGuardianConsent(consent);
      nextConsentErrors = check.errors;
    }

    setErrors(nextErrors);
    setConsentErrors(nextConsentErrors);

    if (
      Object.keys(nextErrors).length > 0 ||
      Object.keys(nextConsentErrors).length > 0
    ) {
      return;
    }

    setLoading(true);
    try {
      const createdUser = await signupUser({
        role: ROLES.MEMBER,
        name,
        email,
        password,
        dob,
        parentalConsent: isMinor ? consent : null,
      });
      await refreshProfile(createdUser?.uid);
      navigate('/verify-email', {
        replace: true,
        state: {
          justSignedUp: true,
          from: postAfterSignup ? '/tasks/new' : '/tasks',
        },
      });
    } catch (err) {
      setSubmitError(err.message || 'Could not create account.');
      setAccountExistsError(Boolean(err.accountExists));
    } finally {
      setLoading(false);
    }
  }

  return (
    <PageShell hasStickyCta hideBottomNav>
      <div className="page-center-card">
        <Card large>
          <form id="signup-form" className="stack-md" onSubmit={handleSubmit} noValidate>
            <div className="stack-sm" style={{ gap: '4px' }}>
              <h1>Join niva</h1>
              <p className="text-muted">
                One account lets you both post gigs and apply for work.
              </p>
            </div>

            <Input
              id="signup-name"
              label="Full name"
              placeholder="e.g. Ananya Verma"
              value={name}
              disabled={loading}
              error={errors.name}
              onChange={(e) => setName(e.target.value)}
            />

            <Input
              id="signup-email"
              type="email"
              label="Email"
              placeholder="you@example.com"
              value={email}
              disabled={loading}
              error={errors.email}
              onChange={(e) => setEmail(e.target.value)}
            />

            <Input
              id="signup-password"
              type="password"
              label="Password"
              placeholder="At least 6 characters"
              value={password}
              disabled={loading}
              error={errors.password}
              onChange={(e) => setPassword(e.target.value)}
            />

            <Input
              id="signup-dob"
              type="date"
              label="Date of birth"
              hint="Used to verify age and enable minor-friendly protection if under 18."
              value={dob}
              disabled={loading}
              error={errors.dob}
              onChange={(e) => setDob(e.target.value)}
            />

            {isMinor && (
              <GuardianConsentBox
                value={consent}
                errors={consentErrors}
                onChange={setConsent}
              />
            )}

            {submitError && (
              <div className="notice notice--error" role="alert">
                <span>
                  {submitError}{' '}
                  {accountExistsError && (
                    <Link to="/login" style={{ fontWeight: 600 }}>
                      Go to Log in
                    </Link>
                  )}
                </span>
              </div>
            )}

            <StickyCta>
              <Button
                type="submit"
                form="signup-form"
                variant="primary"
                fullWidth
                loading={loading}
                disabled={isMinor && !minorConsentComplete}
              >
                Create account
              </Button>
            </StickyCta>

            <p className="text-small" style={{ textAlign: 'center' }}>
              Already have an account?{' '}
              <Link to="/login" style={{ fontWeight: 600 }}>
                Log in
              </Link>
            </p>
          </form>
        </Card>
      </div>
    </PageShell>
  );
}
