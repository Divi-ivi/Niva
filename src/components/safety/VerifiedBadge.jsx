import { Info, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '../ui/Badge';

export function VerifiedBadge({ showDemoHint = false }) {
  return (
    <Badge
      variant="verified"
      title="Phone verified using demo placeholder (does not imply government ID check)"
      aria-label="Phone verified (demo placeholder)"
    >
      <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />
      <span>{showDemoHint ? 'Verified (demo phone)' : 'Verified'}</span>
    </Badge>
  );
}

export function UnverifiedBadge({ stopLinkNavigation = false }) {
  const [open, setOpen] = useState(false);

  function handleToggle(e) {
    if (stopLinkNavigation) {
      e.preventDefault();
      e.stopPropagation();
    }
    setOpen((prev) => !prev);
  }

  function handlePopoverClick(e) {
    if (stopLinkNavigation) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  return (
    <span className="unverified-wrap">
      <Badge variant="unverified">
        <ShieldAlert size={15} strokeWidth={2} aria-hidden="true" />
        <span>Unverified</span>
      </Badge>

      <button
        type="button"
        className="unverified-info-btn"
        aria-label="Potential risk info for unverified profile"
        aria-expanded={open}
        onClick={handleToggle}
      >
        <Info size={15} strokeWidth={2.2} aria-hidden="true" />
      </button>

      {open && (
        <div
          className="unverified-popover"
          role="dialog"
          aria-label="Unverified profile potential risks"
          onClick={handlePopoverClick}
        >
          <strong style={{ color: '#7D2E2E' }}>Potential risks (Unverified):</strong>
          <p className="text-small" style={{ marginTop: '4px' }}>
            Phone contact is not verified yet. This carries higher risk of no-shows or
            unconfirmed identity. Check ratings, never share personal IDs/bank info, and
            prefer online or daytime public gigs.
          </p>
        </div>
      )}
    </span>
  );
}

export function ProfileTrustBadge({
  verified = false,
  showDemoHint = false,
  stopLinkNavigation = false,
}) {
  if (verified) {
    return <VerifiedBadge showDemoHint={showDemoHint} />;
  }
  return <UnverifiedBadge stopLinkNavigation={stopLinkNavigation} />;
}
