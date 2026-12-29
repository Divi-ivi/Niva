import { MessageSquare } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DirectUpiPaymentBox } from '../task/DirectUpiPaymentBox';
import { AttachmentList } from '../ui/AttachmentField';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Chip } from '../ui/Chip';
import { ProfileTrustBadge } from '../safety/VerifiedBadge';
import { Avatar } from './Avatar';
import { RatingStars } from './RatingStars';

export function ApplicantCard({
  application,
  task = null,
  taskStatus,
  accepting = false,
  paymentBusy = false,
  hasUnreadChat = false,
  unreadChatCount = 0,
  onAccept,
  onMarkPaid,
  onOpenChat = null,
  onDisputeCreated = null,
}) {
  const isAccepted = ['accepted', 'completed'].includes(application.status);
  const canChat = isAccepted;
  const workerAvailability =
    application.workerAvailability === 'hidden'
      ? 'hidden'
      : application.workerAvailability === 'unavailable' ||
        application.workerAvailability === 'busy'
      ? 'unavailable'
      : 'available';
  const workerCompletedCount = Number(
    application.workerCompletedGigs ?? application.workerRatingCount ?? 0
  );
  const isMuted =
    (taskStatus !== 'open' && !isAccepted) || application.status === 'rejected';

  return (
    <Card muted={isMuted} className="stack-md">
      <div className="row-between" style={{ alignItems: 'flex-start' }}>
        <div className="row-wrap" style={{ gap: '12px' }}>
          <Avatar
            src={application.workerPhotoURL}
            name={application.workerName}
            size={44}
          />
          <div className="stack-sm" style={{ gap: '4px' }}>
            <div className="row-wrap">
              <strong>{application.workerName}</strong>
              <ProfileTrustBadge verified={Boolean(application.workerVerified)} />
              {workerAvailability !== 'hidden' && (
                <span
                  className={`availability-indicator availability-indicator--${workerAvailability}`}
                >
                  <span
                    className="availability-indicator__dot"
                    aria-hidden="true"
                  />
                  <span>
                    {workerAvailability === 'unavailable'
                      ? 'Unavailable'
                      : 'Available'}
                  </span>
                </span>
              )}
            </div>
            <div className="row-wrap" style={{ gap: '8px' }}>
              <RatingStars
                value={application.workerRating}
                count={application.workerRatingCount || (application.workerRating > 0 ? 1 : 0)}
              />
              <span className="reliability-stat">
                {workerCompletedCount}{' '}
                {workerCompletedCount === 1 ? 'completed gig' : 'completed gigs'}
              </span>
            </div>
          </div>
        </div>

        <div className="row-wrap" style={{ gap: '6px' }}>
          {application.hasDispute && (
            <Badge variant="dispute">Issue reported — under review</Badge>
          )}
          {isAccepted ? (
            <Badge variant="accepted">Accepted</Badge>
          ) : application.status === 'rejected' ? (
            <Badge variant="rejected">Not chosen</Badge>
          ) : (
            <Badge variant="pending">Pending</Badge>
          )}
        </div>
      </div>

      {application.workerPrivacy?.showSkills !== false &&
        application.workerSkills?.length > 0 && (
          <div className="row-wrap">
            {application.workerSkills.map((skill) => (
              <Chip key={skill} isStatic>
                {skill}
              </Chip>
            ))}
          </div>
        )}

      <p
        style={{
          background: 'var(--bg-oat)',
          padding: '12px',
          borderRadius: 'var(--r-inner)',
        }}
      >
        “{application.message}”
      </p>

      {application.referenceGig && (
        <div className="ref-gig-box stack-sm" style={{ gap: '6px' }}>
          <div className="row-between" style={{ flexWrap: 'wrap', gap: '6px' }}>
            <span className="niva-label" style={{ margin: 0 }}>
              Attached similar gig
            </span>
            <Chip isStatic>{application.referenceGig.category}</Chip>
          </div>
          <strong>{application.referenceGig.title}</strong>
          <div className="row-wrap" style={{ gap: '8px' }}>
            {application.referenceGig.posterRating > 0 && (
              <RatingStars
                value={application.referenceGig.posterRating}
                count={1}
                showCount={false}
              />
            )}
            {application.referenceGig.posterTags?.map((tag) => (
              <Chip key={tag} isStatic>
                {tag}
              </Chip>
            ))}
          </div>
        </div>
      )}

      {application.attachments?.length > 0 && (
        <AttachmentList attachments={application.attachments} />
      )}

      {isAccepted && (
        <DirectUpiPaymentBox
          viewerRole="poster"
          task={task}
          application={application}
          busy={paymentBusy}
          onMarkPaid={() => onMarkPaid?.(application)}
          onDisputeCreated={onDisputeCreated}
        />
      )}

      <div className="row-wrap">
        <Link
          to={`/profile/${application.workerId}`}
          className="niva-btn niva-btn--outline niva-btn--sm"
        >
          View profile
        </Link>

        {canChat && onOpenChat && (
          <Button
            variant="soft"
            size="sm"
            onClick={() => onOpenChat(application)}
          >
            <MessageSquare size={16} strokeWidth={2} />
            <span>Chat</span>
            {(unreadChatCount > 0 || hasUnreadChat) && (
              <span
                className="chat-btn__unread-badge chat-btn__unread-dot"
                title={
                  unreadChatCount > 0
                    ? `${unreadChatCount} unread`
                    : 'Unread message'
                }
                aria-hidden="true"
              >
                {unreadChatCount > 0 ? unreadChatCount : 1}
              </span>
            )}
          </Button>
        )}

        {taskStatus === 'open' && application.status === 'pending' && (
          <Button
            variant="primary"
            size="sm"
            loading={accepting}
            onClick={() => onAccept(application)}
          >
            Accept
          </Button>
        )}
      </div>
    </Card>
  );
}
