import { Bookmark, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { RISK_LEVELS } from '../../utils/constants';
import {
  formatDate,
  formatLocationLabel,
  formatModeLabel,
  formatPay,
  formatRiskLabel,
} from '../../utils/format';
import {
  getTaskRiskLevel,
  getTaskWorkMode,
  requiresLocationForWorkMode,
} from '../../utils/validators';
import { Avatar } from '../people/Avatar';
import { RatingStars } from '../people/RatingStars';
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
  const showLocation = requiresLocationForWorkMode(workMode);
  const locationText = showLocation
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

  function handleBookmarkClick(e) {
    e.preventDefault();
    e.stopPropagation();
    onToggleSave?.(task.id);
  }

  return (
    <Link to={`/tasks/${task.id}`} className="niva-card task-card">
      {/* Row 1: category + mode + risk left; pay + bookmark button top-right */}
      <div className="task-card__row1">
        <div className="row-wrap" style={{ gap: '6px' }}>
          <Chip isStatic>{task.category}</Chip>
          <Badge variant={modeVariant}>{formatModeLabel(workMode)}</Badge>
          <Badge variant={riskVariant}>{formatRiskLabel(risk)}</Badge>
        </div>

        <div className="task-card__actions">
          <span className="task-card__pay">{formatPay(task.pay, task.payType)}</span>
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

      {/* Row 2: title (max 2 lines) + location (if offline/either) + date line */}
      <div className="stack-sm" style={{ gap: '4px' }}>
        <h3 className="task-card__title">{task.title}</h3>
        {locationText && (
          <span className="task-card__location">
            <MapPin size={14} strokeWidth={2} aria-hidden="true" />
            <span>{locationText}</span>
          </span>
        )}
        <span className="text-muted">Gig date: {formatDate(task.date)}</span>
      </div>

      {/* Row 3: 24px avatar, name, star rating, Verified / Unverified + i badge */}
      <div className="task-card__row3">
        <Avatar src={task.posterPhotoURL} name={task.posterName} size={24} />
        <span className="text-small" style={{ fontWeight: 500 }}>
          {task.posterName}
        </span>
        <RatingStars
          value={task.posterRating}
          count={task.posterRatingCount || (task.posterRating > 0 ? 1 : 0)}
        />
        <ProfileTrustBadge
          verified={Boolean(task.posterVerified)}
          stopLinkNavigation
        />
      </div>
    </Link>
  );
}
