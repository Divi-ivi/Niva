import { ShieldAlert } from 'lucide-react';
import { Input } from '../ui/Input';

export function GuardianConsentBox({
  value,
  errors = {},
  onChange,
}) {
  const {
    approves = false,
    linksContact = false,
    guardianName = '',
    guardianPhone = '',
  } = value;

  function updateField(field, val) {
    onChange({
      ...value,
      [field]: val,
    });
  }

  return (
    <div className="guardian-box" role="region" aria-label="Guardian consent required">
      <div className="row-wrap" style={{ alignItems: 'flex-start' }}>
        <ShieldAlert
          size={20}
          strokeWidth={2}
          color="#7D2E2E"
          style={{ marginTop: '2px', flexShrink: 0 }}
          aria-hidden="true"
        />
        <div className="stack-sm" style={{ gap: '4px', flex: 1 }}>
          <h3>Guardian Consent Required (Under 18)</h3>
          <p className="text-small">
            Because you are under 18, a parent or legal guardian must approve your
            account. Ages 12–14 can only do non-harm gigs with guardian guidance (never
            cooking, baking, or electrical work); ages 15–17 receive extra guidance for
            possibly harmful work.
          </p>
        </div>
      </div>

      <label className="checkbox-row">
        <input
          type="checkbox"
          checked={approves}
          onChange={(e) => updateField('approves', e.target.checked)}
        />
        <span>My parent or guardian approves my use of Niva for short-term gigs.</span>
      </label>
      {errors.approves && (
        <span className="niva-error-msg" role="alert">
          {errors.approves}
        </span>
      )}

      <label className="checkbox-row">
        <input
          type="checkbox"
          checked={linksContact}
          onChange={(e) => updateField('linksContact', e.target.checked)}
        />
        <span>I have permission to link my guardian’s contact details for safety.</span>
      </label>
      {errors.linksContact && (
        <span className="niva-error-msg" role="alert">
          {errors.linksContact}
        </span>
      )}

      <Input
        id="guardian-name"
        label="Guardian full name"
        placeholder="e.g. Priya Sharma"
        value={guardianName}
        error={errors.guardianName}
        onChange={(e) => updateField('guardianName', e.target.value)}
      />

      <Input
        id="guardian-phone"
        label="Guardian phone number"
        type="tel"
        placeholder="e.g. 9811122334"
        value={guardianPhone}
        error={errors.guardianPhone}
        onChange={(e) => updateField('guardianPhone', e.target.value)}
      />
    </div>
  );
}
