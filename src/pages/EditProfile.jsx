import { ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { StickyCta } from '../components/layout/StickyCta';
import { PhotoUpload } from '../components/people/PhotoUpload';
import { VerifiedBadge } from '../components/safety/VerifiedBadge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { SkillChips } from '../components/ui/SkillChips';
import { useAuth } from '../context/AuthContext';
import {
  getPrivateUpiId,
  savePrivateUpiId,
  updateUserProfile,
  uploadAvatar,
} from '../services/userService';
import { CITIES, MAX_BIO_LENGTH, WORK_MODES } from '../utils/constants';
import { validateProfileForm } from '../utils/validators';

export function EditProfile() {
  const { user, profile, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [bio, setBio] = useState('');
  const [workMode, setWorkMode] = useState('both');
  const [skills, setSkills] = useState([]);
  const [photoURL, setPhotoURL] = useState('');
  const [upiId, setUpiId] = useState('');

  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    if (profile) {
      setName(profile.name || '');
      setCity(profile.city || '');
      setBio(profile.bio || '');
      setWorkMode(profile.workMode || 'both');
      setSkills(Array.isArray(profile.skills) ? profile.skills : []);
      setPhotoURL(profile.photoURL || '');
    }
    if (user?.uid) {
      getPrivateUpiId(user.uid)
        .then((saved) => {
          if (active) setUpiId(saved);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [profile, user?.uid]);

  async function handlePhotoSelect(file) {
    setUploading(true);
    setErrorMsg('');
    try {
      const url = await uploadAvatar(user.uid, file);
      setPhotoURL(url);
      await refreshProfile();
      setStatusMsg('Profile photo updated.');
    } catch (err) {
      setErrorMsg(err.message || 'Could not upload photo.');
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setStatusMsg('');
    setErrorMsg('');

    const check = validateProfileForm({ name, bio, upiId });
    setErrors(check.errors);
    if (!check.valid) return;

    setSaving(true);
    try {
      await updateUserProfile(user.uid, {
        name,
        city,
        bio,
        workMode,
        skills,
      });
      await savePrivateUpiId(user.uid, upiId);
      await refreshProfile();
      navigate(`/profile/${user.uid}`);
    } catch (err) {
      setErrorMsg(err.message || 'Could not save profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageShell hasStickyCta>
      <div className="page-narrow">
        <Card large>
          <form id="edit-profile-form" className="stack-md" onSubmit={handleSubmit}>
            <div className="row-between">
              <h1>Edit profile</h1>
              <Link to={`/profile/${user?.uid}`} className="text-small">
                View profile
              </Link>
            </div>

            <div className="row-wrap" style={{ gap: '16px' }}>
              <PhotoUpload
                src={photoURL}
                name={name}
                uploading={uploading}
                onSelectFile={handlePhotoSelect}
              />
              <div className="stack-sm" style={{ gap: '4px' }}>
                <strong>Profile photo</strong>
                <span className="text-muted">
                  Tap the camera icon to upload a warm, clear photo.
                </span>
              </div>
            </div>

            <Input
              id="edit-name"
              label="Display name"
              value={name}
              error={errors.name}
              onChange={(e) => setName(e.target.value)}
            />

            <Input
              id="edit-city"
              as="select"
              label="City"
              value={city}
              onChange={(e) => setCity(e.target.value)}
            >
              <option value="">Select your city</option>
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Input>

            <Input
              id="edit-bio"
              as="textarea"
              label="Short bio"
              rightLabel={`${bio.length}/${MAX_BIO_LENGTH}`}
              placeholder="Tell others a bit about your experience or availability…"
              maxLength={MAX_BIO_LENGTH}
              value={bio}
              error={errors.bio}
              onChange={(e) => setBio(e.target.value.slice(0, MAX_BIO_LENGTH))}
            />

            <div className="niva-field">
              <span className="niva-label">Preferred mode</span>
              <div className="segmented">
                {WORK_MODES.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    className={`segmented__btn ${
                      workMode === m.value ? 'segmented__btn--active' : ''
                    }`}
                    onClick={() => setWorkMode(m.value)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="niva-field">
              <span className="niva-label">Skills</span>
              <SkillChips value={skills} onChange={setSkills} />
            </div>

            <Input
              id="edit-upi-id"
              label="UPI ID (optional, private)"
              placeholder="e.g. name@upi or phone@ybl"
              hint="Used so posters can pay you directly via UPI. Revealed only to posters who accept your application."
              value={upiId}
              error={errors.upiId}
              onChange={(e) => setUpiId(e.target.value)}
            />

            <div className="notice notice--info row-between" style={{ flexWrap: 'wrap' }}>
              <div className="row-wrap">
                <ShieldCheck size={20} strokeWidth={2} color="#4F7A65" />
                {profile?.phoneVerified ? (
                  <VerifiedBadge showDemoHint />
                ) : (
                  <span className="text-small">Account not verified yet</span>
                )}
              </div>
              <Link to="/verify-phone" className="niva-btn niva-btn--outline niva-btn--sm">
                {profile?.phoneVerified ? 'Re-verify email' : 'Verify email'}
              </Link>
            </div>

            {statusMsg && <div className="notice notice--success">{statusMsg}</div>}
            {errorMsg && <div className="notice notice--error">{errorMsg}</div>}

            <StickyCta withBottomNav>
              <Button
                type="submit"
                form="edit-profile-form"
                variant="primary"
                fullWidth
                loading={saving}
              >
                Save profile
              </Button>
            </StickyCta>
          </form>
        </Card>
      </div>
    </PageShell>
  );
}
