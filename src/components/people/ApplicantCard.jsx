import { Link } from 'react-router-dom';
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
  taskStatus,
  accepting = false,
  onAccept,
}) {
  const isAccepted = application.status === 'accepted';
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
            </div>
            <RatingStars
              value={application.workerRating}
              count={application.workerRatingCount || (application.workerRating > 0 ? 1 : 0)}
            />
          </div>
        </div>

        {isAccepted ? (
          <Badge variant="accepted">Accepted</Badge>
        ) : application.status === 'rejected' ? (
          <Badge variant="rejected">Not chosen</Badge>
        ) : (
          <Badge variant="pending">Pending</Badge>
        )}
      </div>

      {application.workerSkills?.length > 0 && (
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

      {application.attachments?.length > 0 && (
        <AttachmentList attachments={application.attachments} />
      )}

      <div className="row-wrap">
        <Link
          to={`/profile/${application.workerId}`}
          className="niva-btn niva-btn--outline niva-btn--sm"
        >
          View profile
        </Link>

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
