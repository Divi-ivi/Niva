import { Ban, Flag, MoreVertical, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { blockUser, createReport } from '../../services/safetyService';
import { REPORT_REASONS } from '../../utils/constants';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';

export function ReportBlockMenu({
  targetUserId,
  targetName = 'this user',
  taskId = null,
  compactReportOnly = false,
  onBlocked,
}) {
  const { user, refreshProfile } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mode, setMode] = useState(null); // 'report' | 'block' | null
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const detailsRef = useRef(null);
  const submitLockRef = useRef(false);

  const {
    handleBackdropClick: handleReportBackdropClick,
    handleContentClick: handleReportContentClick,
  } = useModalBehavior({
    isOpen: mode === 'report',
    onClose: () => setMode(null),
    initialFocusRef: detailsRef,
    busy: submitting,
  });

  const {
    handleBackdropClick: handleBlockBackdropClick,
    handleContentClick: handleBlockContentClick,
  } = useModalBehavior({
    isOpen: mode === 'block',
    onClose: () => setMode(null),
    busy: submitting,
  });

  if (!user || !targetUserId || user.uid === targetUserId) return null;

  async function handleSubmitReport(e) {
    e.preventDefault();
    if (submitting || submitLockRef.current) return;
    submitLockRef.current = true;
    setSubmitting(true);
    setError('');
    try {
      await createReport({
        reporterId: user.uid,
        reportedUserId: targetUserId,
        taskId,
        reason,
        details,
      });
      setMode(null);
      setDetails('');
      setFeedback('Report submitted. Thank you for helping keep Niva safe.');
    } catch (err) {
      setError(err.message || 'Could not submit report.');
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  }

  async function handleConfirmBlock() {
    if (submitting || submitLockRef.current) return;
    submitLockRef.current = true;
    setSubmitting(true);
    setError('');
    try {
      await blockUser(user.uid, targetUserId);
      await refreshProfile();
      setMode(null);
      setMenuOpen(false);
      if (onBlocked) onBlocked();
    } catch (err) {
      setError(err.message || 'Could not block user.');
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className={compactReportOnly ? 'report-menu__inline' : 'stack-sm'}>
      {compactReportOnly ? (
        <button
          type="button"
          className="task-card__icon-btn task-card__icon-btn--report"
          aria-label="Report gig"
          title="Report gig"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setFeedback('');
            setMode('report');
          }}
        >
          <Flag size={16} strokeWidth={2} color="#635E57" />
        </button>
      ) : (
        <div className="report-menu">
          <button
            type="button"
            className="niva-btn niva-btn--ghost niva-btn--sm"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label="Report or block options"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <MoreVertical size={20} strokeWidth={2} />
            <span className="text-small">Report</span>
          </button>

          {menuOpen && (
            <div className="report-menu__dropdown" role="menu">
              <button
                type="button"
                role="menuitem"
                className="report-menu__item"
                onClick={() => {
                  setMenuOpen(false);
                  setFeedback('');
                  setMode('report');
                }}
              >
                <Flag size={20} strokeWidth={2} />
                <span>Report {taskId ? 'gig' : targetName}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="report-menu__item"
                onClick={() => {
                  setMenuOpen(false);
                  setFeedback('');
                  setMode('block');
                }}
              >
                <Ban size={20} strokeWidth={2} />
                <span>Block {targetName}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {feedback && (
        <div className="notice notice--success" role="status">
          {feedback}
        </div>
      )}

      {mode === 'report' && (
        <div
          className="drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={taskId ? 'Report gig' : 'Report user'}
          onClick={(e) => {
            e.stopPropagation();
            handleReportBackdropClick(e);
          }}
        >
          <form
            className="drawer-panel stack-md"
            onSubmit={handleSubmitReport}
            onClick={handleReportContentClick}
          >
            <div className="row-between">
              <h3>{taskId ? 'Report gig' : `Report ${targetName}`}</h3>
              <button
                type="button"
                className="niva-btn niva-btn--ghost niva-btn--sm"
                onClick={() => setMode(null)}
                aria-label="Close report form"
              >
                <X size={20} strokeWidth={2} />
              </button>
            </div>

            <div className="safety-callout text-small">
              Reports are reviewed manually to protect the Niva community.
            </div>

            <Input
              id="report-reason"
              as="select"
              label="Reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            >
              {REPORT_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </Input>

            <Input
              id="report-details"
              as="textarea"
              label="What happened? (optional)"
              inputRef={detailsRef}
              placeholder="Share brief context so our team can review."
              value={details}
              maxLength={500}
              onChange={(e) => setDetails(e.target.value)}
            />

            {error && <div className="notice notice--error">{error}</div>}

            <div className="row-wrap">
              <Button variant="soft" onClick={() => setMode(null)} disabled={submitting}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="danger"
                aria-busy={submitting}
                disabled={submitting}
              >
                {submitting ? 'Submitting...' : 'Submit report'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {mode === 'block' && (
        <div
          className="drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Block user"
          onClick={(e) => {
            e.stopPropagation();
            handleBlockBackdropClick(e);
          }}
        >
          <div className="drawer-panel stack-md" onClick={handleBlockContentClick}>
            <div className="row-between">
              <h3>Block {targetName}?</h3>
              <button
                type="button"
                className="niva-btn niva-btn--ghost niva-btn--sm"
                onClick={() => setMode(null)}
                aria-label="Close block confirmation"
              >
                <X size={20} strokeWidth={2} />
              </button>
            </div>

            <div className="safety-callout text-small">
              Blocking hides {targetName} and their gigs/applications from your view
              immediately. You will also be hidden from their lists.
            </div>

            {error && <div className="notice notice--error">{error}</div>}

            <div className="row-wrap">
              <Button variant="soft" onClick={() => setMode(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                loading={submitting}
                onClick={handleConfirmBlock}
              >
                Confirm block
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
