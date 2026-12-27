import { Clock, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  getAppealWindowInfo,
  syncExpiredAppealStatus,
} from '../../services/appealService';
import { Button } from '../ui/Button';
import { AppealModal } from './AppealModal';

export function RestrictedAppealBanner() {
  const { user, profile, refreshProfile } = useAuth();
  const [modalOpen, setModalOpen] = useState(false);

  const info = getAppealWindowInfo(profile);

  useEffect(() => {
    if (!profile?.uid || !profile?.restricted || !info) return;
    if (
      info.remainingMs <= 0 &&
      !['submitted', 'approved', 'rejected', 'expired'].includes(
        profile.appealStatus
      )
    ) {
      syncExpiredAppealStatus(profile)
        .then(() => refreshProfile(profile.uid))
        .catch(() => {});
    }
  }, [profile, info, refreshProfile]);

  if (!profile?.restricted || !info) return null;

  const isSubmitted = info.appealStatus === 'submitted';
  const isRejected = info.appealStatus === 'rejected';
  const isExpired = info.isExpired;

  return (
    <>
      <div className="appeal-banner stack-sm" role="alert">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
          <div className="row-wrap" style={{ gap: '8px' }}>
            <ShieldAlert size={20} strokeWidth={2} color="#7D2E2E" />
            <strong>
              {isSubmitted
                ? 'Proof submitted — under admin review'
                : isRejected
                ? 'Appeal rejected — account suspended'
                : isExpired
                ? 'Appeal window expired — account suspended'
                : 'Account temporarily paused — submit proof to restore'}
            </strong>
          </div>

          {!isSubmitted && !isRejected && !isExpired && (
            <span className="niva-badge niva-badge--overdue">
              <Clock size={13} strokeWidth={2} />
              <span>
                {info.daysLeft} {info.daysLeft === 1 ? 'day' : 'days'} left to
                submit proof
              </span>
            </span>
          )}
        </div>

        <p className="text-small">
          {isSubmitted
            ? 'Your explanation and proof have been logged. Posting and applying remain paused while an admin reviews your appeal.'
            : isRejected
            ? 'Your appeal was reviewed and denied. Posting new gigs and applying remain suspended.'
            : isExpired
            ? 'The 15-day appeal window ended without a submission. Posting and applying remain suspended.'
            : 'Multiple open disputes or fake-account reports triggered an automatic temporary pause. Submit proof within 15 days to restore posting and applying.'}
        </p>

        {!isSubmitted && !isRejected && !isExpired && (
          <div>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setModalOpen(true)}
            >
              Submit Proof / Appeal
            </Button>
          </div>
        )}
      </div>

      <AppealModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        profile={profile}
        onSubmitted={async () => {
          if (user?.uid) {
            await refreshProfile(user.uid);
          }
        }}
      />
    </>
  );
}
