import { Bookmark, MapPin, MessageCircle, Share2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { RISK_LEVELS } from '../../utils/constants';
import {
  formatDate,
  formatHandoffBadgeLabel,
  formatLocationLabel,
  formatModeLabel,
  formatPay,
  formatRiskLabel,
} from '../../utils/format';
import { getWhatsAppShareUrl, shareGigLink } from '../../utils/share';
import {
  getTaskRiskLevel,
  getTaskWorkMode,
  isTaskExpired,
  taskNeedsLocation,
} from '../../utils/validators';
import { Avatar } from '../people/Avatar';
import { RatingStars } from '../people/RatingStars';
import { ReportBlockMenu } from '../safety/ReportBlockMenu';
import { ProfileTrustBadge } from '../safety/VerifiedBadge';
import { Badge } from '../ui/Badge';
import { Chip } from '../ui/Chip';

export function TaskCard({
  task,
  isSaved = false,
  onToggleSave = null,
}) {
  const risk = getTaskRiskLevel(task);
  const workMode = getTaskWorkMode(task);
  const expired = task.status === 'open' && isTaskExpired(task);
  const hasPhysicalHandoff = Boolean(task.hasPhysicalHandoff);
  const showLocation = taskNeedsLocation(task);
  const handoffLabel = hasPhysicalHandoff
    ? formatHandoffBadgeLabel(task.handoffType)
    : '';
  const locationText =
    hasPhysicalHandoff && workMode === 'online'
      ? `Online / From Home · ${handoffLabel}${task.city ? ` · ${task.city}` : ''}`
      : showLocation
      ? formatLocationLabel(task.city, task.state)
      : '';

  const modeVariant =
    workMode === 'online'
      ? 'online'
      : workMode === 'either'
      ? 'either'
      : 'city';

  const riskVariant =
    risk === RISK_LEVELS.NON_HARM
      ? 'minor'
      : risk === RISK_LEVELS.POSSIBLY_HARMFUL
      ? 'pending'
      : 'city';

  const [shareCopied, setShareCopied] = useState(false);

  function handleBookmarkClick(e) {
    e.preventDefault();
    e.stopPropagation();
    onToggleSave?.(task.id);
  }

  async function handleShareClick(e) {
    e.preventDefault();
    e.stopPropagation();
    const res = await shareGigLink(task);
    if (res?.status === 'copied') {
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2500);
    }
  }

  return (
    <div className="niva-card task-card">
      {/* Row 1: category + mode + risk left; pay + report + bookmark top-right */}
      <div className="task-card__row1">
        <div className="row-wrap" style={{ gap: '6px' }}>
          <Chip isStatic>{task.category}</Chip>
          <Badge variant={modeVariant}>{formatModeLabel(workMode)}</Badge>
          {hasPhysicalHandoff && <Badge variant="handoff">{handoffLabel}</Badge>}
          {expired && <Badge variant="expired">Expired</Badge>}
          <Badge variant={riskVariant}>{formatRiskLabel(risk)}</Badge>
        </div>

        <div className="task-card__actions">
          <span className="task-card__pay">{formatPay(task.pay, task.payType)}</span>
          <button
            type="button"
            className="task-card__bookmark"
            aria-label="Share gig"
            title="Share gig"
            onClick={handleShareClick}
          >
            <Share2 size={16} strokeWidth={2} color="#635E57" />
          </button>
          <a
            href={getWhatsAppShareUrl(task)}
            target="_blank"
            rel="noopener noreferrer"
            className="task-card__bookmark"
            aria-label="Share to WhatsApp"
            title="Share to WhatsApp"
            onClick={(e) => e.stopPropagation()}
          >
            <MessageCircle size={16} strokeWidth={2} color="#4F6D4B" />
          </a>
          <ReportBlockMenu
            targetUserId={task.posterId}
            targetName={task.posterName}
            taskId={task.id}
            compactReportOnly
          />
          {onToggleSave && (
            <button
              type="button"
              className={`task-card__bookmark ${
                isSaved ? 'task-card__bookmark--saved' : ''
              }`}
              aria-label={isSaved ? 'Remove saved gig' : 'Save gig'}
              aria-pressed={isSaved}
              onClick={handleBookmarkClick}
            >
              <Bookmark
                size={18}
                strokeWidth={2}
                fill={isSaved ? '#4F6D4B' : 'none'}
                color={isSaved ? '#4F6D4B' : '#635E57'}
              />
            </button>
          )}
        </div>
      </div>

      {shareCopied && (
        <span className="share-copied-toast" role="status">
          Link copied
        </span>
      )}

      {/* Row 2: link covers title, location, and date cleanly without wrapping action buttons */}
      <Link to={`/tasks/${task.id}`} className="stack-sm task-card__body-link">
        <h3 className="task-card__title">{task.title}</h3>
        {locationText && (
          <div className="stack-sm" style={{ gap: '2px' }}>
            <span className="task-card__location">
              <MapPin size={14} strokeWidth={2} aria-hidden="true" />
              <span>{locationText}</span>
            </span>
            <span className="text-muted" style={{ fontSize: '12px' }}>
              Exact address revealed after acceptance.
            </span>
          </div>
        )}
        <span className="text-muted">Gig date: {formatDate(task.date)}</span>
      </Link>

      {/* Row 3: 24px avatar, name, star rating, paid gigs count, Verified / Unverified + i badge */}
      <div className="task-card__row3">
        <Avatar src={task.posterPhotoURL} name={task.posterName} size={24} />
        <span className="text-small" style={{ fontWeight: 500 }}>
          {task.posterName}
        </span>
        <RatingStars
          value={task.posterRating}
          count={task.posterRatingCount || (task.posterRating > 0 ? 1 : 0)}
        />
        <span className="reliability-stat">
          {Number(
            task.posterPaidGigs ??
              task.posterCompletedGigs ??
              task.posterRatingCount ??
              0
          )}{' '}
          {Number(
            task.posterPaidGigs ??
              task.posterCompletedGigs ??
              task.posterRatingCount ??
              0
          ) === 1
            ? 'paid gig'
            : 'paid gigs'}
        </span>
        <ProfileTrustBadge
          verified={Boolean(task.posterVerified)}
          stopLinkNavigation
        />
      </div>
    </div>
  );
}
