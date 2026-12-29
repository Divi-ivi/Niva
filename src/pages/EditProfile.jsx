import { ShieldAlert } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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
  DEFAULT_AVAILABILITY,
  getPrivateUpiId,
  getProfileAvailability,
  savePrivateUpiId,
  updateUserProfile,
  uploadAvatar,
} from '../services/userService';
import {
  AVAILABILITY_OPTIONS,
  CITIES,
  MAX_BIO_LENGTH,
  MAX_SKILLS,
  WORK_MODES,
} from '../utils/constants';
import { validateProfileForm } from '../utils/validators';

export function EditProfile() {
  const { user, profile, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [bio, setBio] = useState('');
  const [workMode, setWorkMode] = useState('both');
  const [availability, setAvailability] = useState(DEFAULT_AVAILABILITY);
  const [skills, setSkills] = useState([]);
  const [photoURL, setPhotoURL] = useState('');
  const [upiId, setUpiId] = useState('');

  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const submitLockRef = useRef(false);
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
      setAvailability(getProfileAvailability(profile));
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
    if (saving || submitLockRef.current) return;
    setStatusMsg('');
    setErrorMsg('');

    const check = validateProfileForm({ name, bio, upiId });
    setErrors(check.errors);
    if (!check.valid) return;

    submitLockRef.current = true;
    setSaving(true);
    try {
      await updateUserProfile(user.uid, {
        name,
        city,
        bio,
        workMode,
        availability,
        skills,
      });
      await savePrivateUpiId(user.uid, upiId);
      await refreshProfile();
      navigate(`/profile/${user.uid}`);
    } catch (err) {
      setErrorMsg(err.message || 'Could not save profile.');
    } finally {
      submitLockRef.current = false;
      setSaving(false);
    }
  }

  return (
    <PageShell hasStickyCta>
      <div className="edit-profile-wrap">
        <Card large>
          <form
            id="edit-profile-form"
            className="stack-lg edit-profile-form"
            onSubmit={handleSubmit}
          >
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

            <div className="form-grid-2">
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
            </div>

            <Input
              id="edit-bio"
              as="textarea"
              rows={3}
              className="edit-profile-bio"
              label="Short bio"
              rightLabel={`${bio.length}/${MAX_BIO_LENGTH}`}
              placeholder="Tell others a bit about your experience or availability…"
              maxLength={MAX_BIO_LENGTH}
              value={bio}
              error={errors.bio}
              onChange={(e) => setBio(e.target.value.slice(0, MAX_BIO_LENGTH))}
            />

            <div className="niva-field">
              <span className="niva-label">Availability</span>
              <div className="segmented segmented--compact">
                {AVAILABILITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={availability === opt.value}
                    className={`segmented__btn ${
                      availability === opt.value ? 'segmented__btn--active' : ''
                    }`}
                    onClick={() => setAvailability(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="niva-field">
              <span className="niva-label">Preferred mode</span>
              <div className="segmented segmented--compact">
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
              <div className="niva-field__header">
                <span className="niva-label">Skills</span>
                <span className="text-small text-muted">
                  {skills.length}/{MAX_SKILLS} selected
                  {skills.length >= MAX_SKILLS ? ' · Up to 5 skills' : ''}
                </span>
              </div>
              <SkillChips value={skills} onChange={setSkills} hideCounter />
            </div>

            <Input
              id="edit-upi-id"
              label="UPI ID (optional, private)"
              placeholder="e.g. name@upi or phone@ybl"
              hint="Revealed only to posters who accept your application."
              value={upiId}
              error={errors.upiId}
              onChange={(e) => setUpiId(e.target.value)}
            />

            <div className="notice notice--info row-between verify-status-row">
              <div className="row-wrap" style={{ gap: '8px' }}>
                {profile?.phoneVerified ? (
                  <VerifiedBadge showDemoHint />
                ) : (
                  <>
                    <ShieldAlert size={18} strokeWidth={2} color="#9A6D1B" />
                    <span className="text-small">Account not verified yet</span>
                  </>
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
                aria-busy={saving}
                disabled={saving}
              >
                {saving ? 'Saving...' : 'Save profile'}
              </Button>
            </StickyCta>
          </form>
        </Card>
      </div>
    </PageShell>
  );
}
