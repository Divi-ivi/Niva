import { Link } from 'react-router-dom';
import { RISK_LEVELS } from '../../utils/constants';
import {
  formatDate,
  formatModeLabel,
  formatPay,
  formatRiskLabel,
} from '../../utils/format';
import { getTaskRiskLevel } from '../../utils/validators';
import { Avatar } from '../people/Avatar';
import { RatingStars } from '../people/RatingStars';
import { ProfileTrustBadge } from '../safety/VerifiedBadge';
import { Badge } from '../ui/Badge';
import { Chip } from '../ui/Chip';

export function TaskCard({ task }) {
  const risk = getTaskRiskLevel(task);
  const riskVariant =
    risk === RISK_LEVELS.NON_HARM
      ? 'minor'
      : risk === RISK_LEVELS.POSSIBLY_HARMFUL
      ? 'pending'
      : 'city';

  return (
    <Link to={`/tasks/${task.id}`} className="niva-card task-card">
      {/* Row 1: category chip + mode badge + safety tier left, pay in bold sage right */}
      <div className="task-card__row1">
        <div className="row-wrap" style={{ gap: '6px' }}>
          <Chip isStatic>{task.category}</Chip>
          <Badge variant={task.mode === 'online' ? 'online' : 'city'}>
            {formatModeLabel(task.mode, task.city)}
          </Badge>
          <Badge variant={riskVariant}>{formatRiskLabel(risk)}</Badge>
        </div>
        <span className="task-card__pay">{formatPay(task.pay, task.payType)}</span>
      </div>

      {/* Row 2: title (max 2 lines) + date line (muted) */}
      <div className="stack-sm" style={{ gap: '4px' }}>
        <h3 className="task-card__title">{task.title}</h3>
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
