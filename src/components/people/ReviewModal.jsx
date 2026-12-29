import { X } from 'lucide-react';
import { useState } from 'react';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { normalizeQuickTags, submitReview } from '../../services/reviewService';
import { Avatar } from './Avatar';
import { RatingStars } from './RatingStars';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';

export function ReviewComposer({
  task,
  reviewee = null,
  reviewerProfile,
  isTaskPoster = false,
  onSubmitted,
  onCancel = null,
}) {
  const [rating, setRating] = useState(5);
  const [tagInput, setTagInput] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const finalTags = tagInput.trim() ? normalizeQuickTags(tagInput) : [];
      const reviewDoc = await submitReview({
        taskId: task.id,
        reviewerProfile,
        rating,
        tags: finalTags,
        comment,
      });
      onSubmitted?.(reviewDoc);
    } catch (err) {
      setError(err.message || 'Could not submit review.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="stack-md" onSubmit={handleSubmit}>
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
        id="review-quick-tags"
        label="Quick tags (optional, comma-separated)"
        placeholder="e.g., On time, polite, fair pay"
        value={tagInput}
        onChange={(e) => setTagInput(e.target.value)}
      />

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

      <div className="row-wrap">
        {onCancel && (
          <Button variant="soft" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" variant="primary" style={{ flex: 1 }} loading={submitting}>
          Submit review
        </Button>
      </div>
    </form>
  );
}

export function ReviewModal({
  isOpen,
  onClose,
  task,
  reviewee = null,
  reviewerProfile,
  isTaskPoster = false,
  onSubmitted,
}) {
  const { handleBackdropClick, handleContentClick } = useModalBehavior({
    isOpen: Boolean(isOpen && task),
    onClose,
  });

  if (!isOpen || !task) return null;

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Leave a review"
      onClick={handleBackdropClick}
    >
      <div className="drawer-panel stack-md" onClick={handleContentClick}>
        <div className="row-between">
          <div className="stack-sm" style={{ gap: '2px' }}>
            <h2>Leave a review</h2>
            <span className="text-small text-muted">Gig: {task.title}</span>
          </div>
          <button
            type="button"
            className="niva-btn niva-btn--ghost niva-btn--sm"
            onClick={onClose}
            aria-label="Close review modal"
          >
            <X size={20} strokeWidth={2} />
          </button>
        </div>

        <ReviewComposer
          task={task}
          reviewee={reviewee}
          reviewerProfile={reviewerProfile}
          isTaskPoster={isTaskPoster}
          onCancel={onClose}
          onSubmitted={(rev) => {
            onSubmitted?.(rev);
            onClose();
          }}
        />
      </div>
    </div>
  );
}
