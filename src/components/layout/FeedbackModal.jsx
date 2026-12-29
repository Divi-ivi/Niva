import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { FEEDBACK_TYPES, submitFeedback } from '../../services/feedbackService';
import { RatingStars } from '../people/RatingStars';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';

const MESSAGE_PLACEHOLDERS = {
  bug: 'Describe what went wrong...',
  idea: 'Share an idea to improve Niva...',
  comment: 'Tell us what you think about Niva...',
};

export function FeedbackModal({ isOpen, onClose, onSubmitted }) {
  const { user } = useAuth();
  const [type, setType] = useState('bug');
  const [rating, setRating] = useState(null);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const messageRef = useRef(null);
  const submitLockRef = useRef(false);

  useEffect(() => {
    if (isOpen) {
      setType('bug');
      setRating(null);
      setMessage('');
      setError('');
      submitLockRef.current = false;
    }
  }, [isOpen]);

  const { handleBackdropClick, handleContentClick } = useModalBehavior({
    isOpen,
    onClose,
    initialFocusRef: messageRef,
    busy: submitting,
  });

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting || submitLockRef.current) return;
    submitLockRef.current = true;
    setError('');
    setSubmitting(true);
    try {
      await submitFeedback({
        message,
        type,
        rating,
        userId: user?.uid || null,
        pageUrl: typeof window !== 'undefined' ? window.location.href : '',
      });
      onSubmitted?.();
      onClose();
    } catch (err) {
      setError(err.message || 'Could not send feedback.');
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Send feedback"
      onClick={handleBackdropClick}
    >
      <form
        className="drawer-panel stack-md"
        onSubmit={handleSubmit}
        onClick={handleContentClick}
      >
        <div className="row-between">
          <h2>Feedback</h2>
          <button
            type="button"
            className="niva-btn niva-btn--ghost niva-btn--sm"
            onClick={onClose}
            aria-label="Close feedback modal"
          >
            <X size={20} strokeWidth={2} />
          </button>
        </div>

        <div className="niva-field">
          <span className="niva-label">Type</span>
          <div className="toggle-group" role="group" aria-label="Feedback type">
            {FEEDBACK_TYPES.map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={type === opt.value}
                className={`toggle-btn toggle-btn--compact ${
                  type === opt.value ? 'toggle-btn--active' : ''
                }`}
                onClick={() => setType(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="niva-field">
          <div className="row-between">
            <span className="niva-label">Rate Niva (optional)</span>
            {rating !== null && (
              <button
                type="button"
                className="footer-link-btn text-small"
                onClick={() => setRating(null)}
              >
                Clear
              </button>
            )}
          </div>
          <RatingStars
            interactive
            allowClear
            compact
            value={rating || 0}
            onChange={(val) => setRating(val)}
          />
        </div>

        <Input
          id="feedback-message"
          as="textarea"
          label="Message"
          inputRef={messageRef}
          placeholder={MESSAGE_PLACEHOLDERS[type] || MESSAGE_PLACEHOLDERS.bug}
          maxLength={1000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />

        {error && (
          <div className="notice notice--error" role="alert">
            {error}
          </div>
        )}

        <div className="row-wrap" style={{ justifyContent: 'flex-end' }}>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? 'Sending...' : 'Send'}
          </Button>
        </div>
      </form>
    </div>
  );
}
