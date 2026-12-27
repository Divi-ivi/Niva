import { Check } from 'lucide-react';
import { formatDate } from '../../utils/format';

export function GigProgressTracker({
  status = 'applied',
  appliedAt = '',
  acceptedAt = '',
  completedAt = '',
}) {
  const normalized = String(status || '').toLowerCase();
  const isCompleted = normalized === 'completed';
  const isAccepted = isCompleted || normalized === 'accepted' || normalized === 'assigned';
  const isApplied =
    isAccepted ||
    normalized === 'pending' ||
    normalized === 'applied' ||
    normalized === 'has_applicants';

  const isClosedWithoutAccept =
    normalized === 'rejected' || normalized === 'withdrawn';

  const steps = [
    {
      key: 'applied',
      label: 'Applied',
      done: isApplied || isClosedWithoutAccept,
      timestamp: appliedAt,
    },
    {
      key: 'accepted',
      label: 'Accepted',
      done: isAccepted,
      timestamp: acceptedAt,
    },
    {
      key: 'completed',
      label: 'Completed',
      done: isCompleted,
      timestamp: completedAt,
    },
  ];

  return (
    <div className="gig-tracker" aria-label="Gig progress">
      <div className="gig-tracker__steps">
        {steps.map((step, index) => {
          const prevDone = index > 0 && steps[index - 1].done && step.done;
          return (
            <div key={step.key} className="gig-tracker__item">
              {index > 0 && (
                <div
                  className={`gig-tracker__connector ${
                    prevDone ? 'gig-tracker__connector--active' : ''
                  }`}
                  aria-hidden="true"
                />
              )}
              <div className="gig-tracker__step">
                <span
                  className={`gig-tracker__dot ${
                    step.done ? 'gig-tracker__dot--active' : ''
                  }`}
                  aria-current={
                    step.done &&
                    (index === steps.length - 1 || !steps[index + 1]?.done)
                      ? 'step'
                      : undefined
                  }
                >
                  {step.done ? (
                    <Check size={12} strokeWidth={3} aria-hidden="true" />
                  ) : (
                    index + 1
                  )}
                </span>
                <span
                  className={`gig-tracker__label ${
                    step.done ? 'gig-tracker__label--active' : ''
                  }`}
                >
                  {step.label}
                </span>
                {step.done && step.timestamp && (
                  <span className="gig-tracker__time">
                    {formatDate(step.timestamp)}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
