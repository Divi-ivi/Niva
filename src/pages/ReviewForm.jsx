import { ArrowLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { Avatar } from '../components/people/Avatar';
import { RatingStars } from '../components/people/RatingStars';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { useAuth } from '../context/AuthContext';
import {
  getReviewByTaskAndReviewer,
  submitReview,
} from '../services/reviewService';
import { getTaskById } from '../services/taskService';
import { getUserProfile } from '../services/userService';
import { TASK_STATUSES } from '../utils/constants';

export function ReviewForm() {
  const { taskId } = useParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const [task, setTask] = useState(null);
  const [reviewee, setReviewee] = useState(null);
  const [existing, setExisting] = useState(null);
  const [loading, setLoading] = useState(true);

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const t = await getTaskById(taskId, profile);
        if (!active) return;
        setTask(t);

        if (t && !t.blocked && !t.restrictedMinor) {
          const targetUid =
            user.uid === t.posterId ? t.acceptedWorkerId : t.posterId;
          const [targetDoc, prevRev] = await Promise.all([
            targetUid ? getUserProfile(targetUid) : Promise.resolve(null),
            getReviewByTaskAndReviewer(taskId, user.uid),
          ]);
          if (!active) return;
          setReviewee(targetDoc);
          setExisting(prevRev);
        }
      } catch (err) {
        if (active) setError(err.message || 'Could not load review page.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [taskId, profile, user]);

  const isTaskPoster = Boolean(task && user && task.posterId === user.uid);
  const backPath = isTaskPoster ? '/my-tasks' : '/my-applications';

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await submitReview({
        taskId,
        reviewerProfile: profile,
        rating,
        comment,
      });
      navigate(backPath);
    } catch (err) {
      setError(err.message || 'Could not submit review.');
    } finally {
      setSubmitting(false);
    }
  }

  const eligible =
    task &&
    task.status === TASK_STATUSES.COMPLETED &&
    (user?.uid === task.posterId || user?.uid === task.acceptedWorkerId);

  return (
    <PageShell>
      <div className="page-center-card stack-md">
        <div>
          <Link to={backPath} className="niva-btn niva-btn--ghost niva-btn--sm">
            <ArrowLeft size={20} strokeWidth={2} />
            <span>Back</span>
          </Link>
        </div>

        {loading ? (
          <Card large>
            <p className="text-muted">Loading review form…</p>
          </Card>
        ) : !eligible ? (
          <Card large className="stack-md">
            <h2>Review unavailable</h2>
            <p className="text-muted">
              Reviews are only allowed once a gig is marked completed, and only between
              the poster and the accepted worker.
            </p>
            <Link to={backPath} className="niva-btn niva-btn--outline">
              Return
            </Link>
          </Card>
        ) : existing ? (
          <Card large className="stack-md">
            <h2>Review already submitted</h2>
            <p className="text-muted">
              You rated {reviewee?.name || 'this member'} for “{task.title}”.
            </p>
            <RatingStars value={existing.rating} count={1} />
            {existing.comment && <p>“{existing.comment}”</p>}
            <Link to={backPath} className="niva-btn niva-btn--primary">
              Done
            </Link>
          </Card>
        ) : (
          <Card large>
            <form className="stack-md" onSubmit={handleSubmit}>
              <h1>How was it?</h1>
              <p className="text-muted">Gig: {task.title}</p>

              {reviewee && (
                <div
                  className="row-wrap"
                  style={{
                    background: 'var(--bg-oat)',
                    padding: '12px',
                    borderRadius: 'var(--r-inner)',
                  }}
                >
                  <Avatar src={reviewee.photoURL} name={reviewee.name} size={40} />
                  <div className="stack-sm" style={{ gap: '2px' }}>
                    <strong>{reviewee.name}</strong>
                    <span className="text-muted">
                      {isTaskPoster ? 'Worker on this gig' : 'Poster on this gig'}
                    </span>
                  </div>
                </div>
              )}

              <div className="niva-field">
                <span className="niva-label">Tap a star rating</span>
                <RatingStars interactive value={rating} onChange={setRating} />
              </div>

              <Input
                id="review-comment"
                as="textarea"
                label="Comment (optional)"
                placeholder="Share what went well—communication, punctuality, quality…"
                maxLength={500}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />

              {error && <div className="notice notice--error">{error}</div>}

              <Button type="submit" variant="primary" fullWidth loading={submitting}>
                Submit
              </Button>
            </form>
          </Card>
        )}
      </div>
    </PageShell>
  );
}
