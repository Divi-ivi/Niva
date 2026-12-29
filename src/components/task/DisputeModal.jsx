import { AlertTriangle, Paperclip, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { compressImageFile } from '../../services/attachmentService';
import { createDispute } from '../../services/disputeService';
import {
  DISPUTE_REASONS_POSTER,
  DISPUTE_REASONS_WORKER,
} from '../../utils/constants';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';

export function DisputeModal({
  isOpen,
  onClose,
  application,
  task = null,
  viewerRole = 'worker', // 'worker' | 'poster'
  currentUid,
  onSubmitted,
}) {
  const reasons =
    viewerRole === 'poster' ? DISPUTE_REASONS_POSTER : DISPUTE_REASONS_WORKER;

  const [reason, setReason] = useState(reasons[0]);
  const [note, setNote] = useState('');
  const [screenshot, setScreenshot] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    setReason(reasons[0]);
    setNote('');
    setScreenshot(null);
    setError('');
  }, [isOpen, viewerRole]);

  const { handleBackdropClick, handleContentClick } = useModalBehavior({
    isOpen: Boolean(isOpen && application),
    onClose,
    busy: submitting,
  });

  if (!isOpen || !application) return null;

  const reportedAgainstUid =
    viewerRole === 'poster'
      ? application.workerId
      : application.posterId || task?.posterId;

  async function handleFileSelect(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const compressedDataUrl = await compressImageFile(file);
      setScreenshot({
        file,
        compressedDataUrl,
        name: file.name || 'evidence.jpg',
      });
    } catch (err) {
      setScreenshot(null);
      setError(err.message || 'Please choose a valid image file.');
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const created = await createDispute({
        applicationId: application.id,
        gigId: application.taskId || task?.id,
        reportedByUid: currentUid,
        reportedAgainstUid,
        role: viewerRole,
        reason,
        note,
        screenshotFile: screenshot?.file || null,
        compressedScreenshotDataUrl: screenshot?.compressedDataUrl || '',
      });
      onSubmitted?.(created);
      onClose?.();
    } catch (err) {
      setError(err.message || 'Could not submit issue report.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Report an issue"
      onClick={handleBackdropClick}
    >
      <form
        className="drawer-panel stack-md"
        onSubmit={handleSubmit}
        onClick={handleContentClick}
      >
        <div className="row-between">
          <h2>Report an issue</h2>
          <button
            type="button"
            className="niva-btn niva-btn--ghost niva-btn--sm"
            onClick={onClose}
            aria-label="Close issue report form"
          >
            <X size={20} strokeWidth={2} />
          </button>
        </div>

        <div className="notice notice--terracotta" role="note">
          <AlertTriangle size={18} strokeWidth={2} color="#7D2E2E" />
          <span className="text-small">
            Disputes are logged with your gig details and reviewed to keep both
            workers and posters protected.
          </span>
        </div>

        <Input
          id={`dispute-reason-${application.id}`}
          as="select"
          label="Issue reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        >
          {reasons.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </Input>

        <Input
          id={`dispute-note-${application.id}`}
          as="textarea"
          label="Note (optional)"
          placeholder="Add details such as agreed advance, payment amount, or chat summary…"
          maxLength={600}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        <div className="niva-field">
          <span className="niva-label">Screenshot evidence (optional)</span>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            aria-label="Upload dispute screenshot"
            style={{ display: 'none' }}
            onChange={handleFileSelect}
          />
          {screenshot ? (
            <div className="chat-drawer__preview" style={{ borderRadius: '10px', border: '1px solid var(--surface-clay)' }}>
              <img
                src={screenshot.compressedDataUrl}
                alt={screenshot.name}
                className="chat-drawer__preview-img"
              />
              <span className="text-small text-muted chat-drawer__preview-name">
                {screenshot.name}
              </span>
              <button
                type="button"
                className="chat-drawer__preview-remove"
                aria-label="Remove screenshot"
                onClick={() => setScreenshot(null)}
              >
                <X size={16} strokeWidth={2} />
              </button>
            </div>
          ) : (
            <div>
              <button
                type="button"
                className="niva-btn niva-btn--outline niva-btn--sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <Paperclip size={16} strokeWidth={2} />
                <span>Attach screenshot</span>
              </button>
            </div>
          )}
        </div>

        {error && (
          <div className="notice notice--error" role="alert">
            {error}
          </div>
        )}

        <div className="row-wrap">
          <Button type="button" variant="soft" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="danger"
            loading={submitting}
            style={{ flex: 1 }}
          >
            Submit issue report
          </Button>
        </div>
      </form>
    </div>
  );
}
