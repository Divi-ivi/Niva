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

  const paidGigsCount = Number(
    task.posterPaidGigs ??
      task.posterCompletedGigs ??
      task.posterRatingCount ??
      0
  );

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
      setTimeout(() => setShareCopied(false), 2000);
    }
  }

  function saveBrowseScrollIfActive() {
    if (
      typeof window !== 'undefined' &&
      window.location?.pathname === '/tasks'
    ) {
      try {
        sessionStorage.setItem(
          'niva_browse_scroll_y',
          String(window.scrollY || 0)
        );
      } catch {
        // ignore storage errors
      }
    }
  }

  return (
    <div className="niva-card task-card">
      {/* Row 1: category left, pay right */}
      <div className="task-card__row1">
        <div className="task-card__cat-wrap">
          <Chip isStatic>{task.category}</Chip>
        </div>
        <span className="task-card__pay">{formatPay(task.pay, task.payType)}</span>
      </div>

      {/* Body: title, compact meta line, and compact status pills */}
      <Link
        to={`/tasks/${task.id}`}
        className="task-card__body-link"
        onClick={saveBrowseScrollIfActive}
      >
        <h3 className="task-card__title">{task.title}</h3>
        <div className="task-card__meta-line">
          {locationText && (
            <>
              <MapPin size={13} strokeWidth={2} aria-hidden="true" />
              <span>{locationText}</span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span>{formatDate(task.date)}</span>
          {paidGigsCount >= 1 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="reliability-stat">
                {paidGigsCount} {paidGigsCount === 1 ? 'paid gig' : 'paid gigs'}
              </span>
            </>
          )}
        </div>
        <div className="row-wrap task-card__badges">
          <Badge variant={modeVariant}>{formatModeLabel(workMode)}</Badge>
          {hasPhysicalHandoff && <Badge variant="handoff">{handoffLabel}</Badge>}
          {expired && <Badge variant="expired">Expired</Badge>}
          <Badge variant={riskVariant}>{formatRiskLabel(risk)}</Badge>
        </div>
      </Link>

      {shareCopied && (
        <div
          className="feedback-toast feedback-toast--above-nav"
          role="status"
          onClick={(e) => e.stopPropagation()}
        >
          Link copied!
        </div>
      )}

      {/* Bottom single row: poster info (truncated) + icon-only trust left, 4 icons right */}
      <div className="task-card__footer">
        <div className="task-card__poster">
          <Avatar src={task.posterPhotoURL} name={task.posterName} size={22} />
          <span className="task-card__poster-name" title={task.posterName}>
            {task.posterName}
          </span>
          <RatingStars
            value={task.posterRating}
            count={task.posterRatingCount || (task.posterRating > 0 ? 1 : 0)}
          />
          <ProfileTrustBadge
            verified={Boolean(task.posterVerified)}
            iconOnly
          />
        </div>

        <div className="task-card__actions">
          <button
            type="button"
            className="task-card__icon-btn"
            aria-label="Share gig"
            title="Share gig"
            onClick={handleShareClick}
          >
            <Share2 size={15} strokeWidth={2} color="#635E57" />
          </button>
          <a
            href={getWhatsAppShareUrl(task)}
            target="_blank"
            rel="noopener noreferrer"
            className="task-card__icon-btn"
            aria-label="Share to WhatsApp"
            title="Share to WhatsApp"
            onClick={(e) => e.stopPropagation()}
          >
            <MessageCircle size={15} strokeWidth={2} color="#4F6D4B" />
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
              className={`task-card__icon-btn ${
                isSaved ? 'task-card__icon-btn--saved' : ''
              }`}
              aria-label={isSaved ? 'Remove saved gig' : 'Save gig'}
              aria-pressed={isSaved}
              title={isSaved ? 'Remove saved gig' : 'Save gig'}
              onClick={handleBookmarkClick}
            >
              <Bookmark
                size={15}
                strokeWidth={2}
                fill={isSaved ? '#4F6D4B' : 'none'}
                color={isSaved ? '#4F6D4B' : '#635E57'}
              />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
