import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  QrCode,
  ShieldAlert,
  Smartphone,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { PAYMENT_STATUSES } from '../../utils/constants';
import { formatPaymentModeLabel } from '../../utils/format';
import { buildUpiDeepLink } from '../../utils/validators';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { DisputeModal } from './DisputeModal';

export function DirectUpiPaymentBox({
  viewerRole = 'poster', // 'poster' | 'worker'
  task,
  application,
  busy = false,
  onMarkWorkDone,
  onMarkPaid,
  onConfirmReceived,
  onSaveUpi,
  onDisputeCreated = null,
}) {
  const { user } = useAuth();
  const [copied, setCopied] = useState(false);
  const [editingUpi, setEditingUpi] = useState(false);
  const [upiInput, setUpiInput] = useState(application?.workerUpiId || '');
  const [upiError, setUpiError] = useState('');
  const [savingUpi, setSavingUpi] = useState(false);
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [localDispute, setLocalDispute] = useState(null);
  const [showQr, setShowQr] = useState(false);

  useEffect(() => {
    setLocalDispute(null);
    setShowQr(false);
  }, [application?.id]);

  const {
    handleBackdropClick: handleQrBackdropClick,
    handleContentClick: handleQrContentClick,
  } = useModalBehavior({
    isOpen: showQr,
    onClose: () => setShowQr(false),
  });

  if (
    !application ||
    !['accepted', 'completed'].includes(application.status)
  ) {
    return null;
  }

  const hasDispute = Boolean(
    localDispute || application.hasDispute || application.dispute
  );
  const isAdvanceOrHighPay =
    task?.paymentMode === 'advance_50' ||
    task?.paymentMode === '50_advance' ||
    Number(task?.advancePercent || 0) > 0 ||
    Number(task?.pay || 0) >= 500;

  const paymentStatus =
    application.paymentStatus ||
    (task?.paymentStatus && task.paymentStatus !== PAYMENT_STATUSES.UNPAID
      ? task.paymentStatus
      : PAYMENT_STATUSES.UNPAID);
  const isConfirmedPaid =
    paymentStatus === PAYMENT_STATUSES.CONFIRMED_RECEIVED ||
    paymentStatus === PAYMENT_STATUSES.SIMULATED_PAID;
  const isPaidByPoster = paymentStatus === PAYMENT_STATUSES.PAID_BY_POSTER;
  const paymentModeLabel = formatPaymentModeLabel(
    task?.paymentMode,
    task?.advancePercent
  );
  const amount = Number(task?.pay || 0);
  const hasCustomAdvance =
    task?.paymentMode === 'upi' && Number(task?.advancePercent || 0) > 0;
  const isLegacyAdvance =
    task?.paymentMode === 'advance_50' || task?.paymentMode === '50_advance';
  const advancePct = hasCustomAdvance
    ? Number(task.advancePercent)
    : isLegacyAdvance
    ? 50
    : 0;
  const payableAmount =
    advancePct > 0
      ? Math.max(1, Math.round((amount * advancePct) / 100))
      : amount;
  const workerUpiId = application.workerUpiId || '';
  const workerName = application.workerName || 'Helper';
  const qrUpiUri = workerUpiId
    ? `upi://pay?pa=${encodeURIComponent(workerUpiId)}&pn=${encodeURIComponent(
        workerName
      )}&am=${payableAmount}&cu=INR`
    : '';

  async function handleCopyUpi() {
    if (!workerUpiId) return;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(workerUpiId);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  async function handleUpiSaveSubmit(e) {
    e.preventDefault();
    if (!onSaveUpi) return;
    setUpiError('');
    setSavingUpi(true);
    try {
      await onSaveUpi(upiInput);
      setEditingUpi(false);
    } catch (err) {
      setUpiError(err.message || 'Could not save UPI ID.');
    } finally {
      setSavingUpi(false);
    }
  }

  const upiHref = buildUpiDeepLink({
    upiId: workerUpiId,
    workerName,
    amount,
    gigTitle: task?.title || 'Niva gig',
  });

  const safetyHintNode = !isConfirmedPaid ? (
    <div
      className={`payment-safety-tip ${
        isAdvanceOrHighPay ? 'payment-safety-tip--highlight' : ''
      }`}
    >
      <ShieldAlert size={15} strokeWidth={2} color="#7D2E2E" />
      <span>
        Tip: Share a quick progress photo in chat before sending a 50% advance,
        and confirm full payment before final handoff.
      </span>
    </div>
  ) : null;

  const disputeFooterNode = (
    <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px', paddingTop: '4px' }}>
      {hasDispute ? (
        <Badge variant="dispute">Issue reported — under review</Badge>
      ) : (
        <span />
      )}
      <button
        type="button"
        className="dispute-trigger-btn"
        onClick={() => setDisputeOpen(true)}
      >
        <AlertTriangle size={14} strokeWidth={2} />
        <span>Report an issue</span>
      </button>
    </div>
  );

  const modalNode = (
    <DisputeModal
      isOpen={disputeOpen}
      onClose={() => setDisputeOpen(false)}
      application={application}
      task={task}
      viewerRole={viewerRole}
      currentUid={user?.uid}
      onSubmitted={(created) => {
        setLocalDispute(created);
        onDisputeCreated?.(created);
      }}
    />
  );

  if (viewerRole === 'poster') {
    return (
      <div className="direct-upi-box stack-sm">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: '6px' }}>
          <span className="niva-label" style={{ margin: 0 }}>
            Direct payment · {paymentModeLabel}
          </span>
          {isConfirmedPaid ? (
            <Badge variant="confirmed">Paid ✓</Badge>
          ) : isPaidByPoster ? (
            <Badge variant="paid_by_poster">Paid by poster</Badge>
          ) : (
            <Badge variant="unpaid">Unpaid</Badge>
          )}
        </div>

        {application.workerMarkedDone && !isConfirmedPaid && (
          <div className="notice notice--info text-small">
            <CheckCircle2 size={16} strokeWidth={2} color="#4F6D4B" />
            <span>{workerName} marked this work completed.</span>
          </div>
        )}

        {isConfirmedPaid ? (
          <p className="text-small" style={{ color: '#223B1F', fontWeight: 500 }}>
            Payment confirmed received by {workerName}.
          </p>
        ) : isPaidByPoster ? (
          <p className="text-small text-muted">
            You marked this gig as paid. Waiting for {workerName} to confirm receipt.
          </p>
        ) : (
          <div className="stack-sm">
            {workerUpiId ? (
              <div className="stack-sm" style={{ gap: '6px' }}>
                <span className="text-small text-muted">
                  Worker UPI ID: <strong>{workerUpiId}</strong>
                </span>
                <div className="row-wrap">
                  <a
                    href={upiHref}
                    className="niva-btn niva-btn--primary niva-btn--sm"
                  >
                    <Smartphone size={16} strokeWidth={2} />
                    <span>Pay ₹{amount} via UPI</span>
                  </a>
                  <Button variant="soft" size="sm" onClick={handleCopyUpi}>
                    {copied ? <Check size={16} strokeWidth={2} /> : <Copy size={16} strokeWidth={2} />}
                    <span>{copied ? 'Copied!' : 'Copy UPI ID'}</span>
                  </Button>
                  <Button
                    variant="soft"
                    size="sm"
                    aria-expanded={showQr}
                    onClick={() => setShowQr((prev) => !prev)}
                  >
                    <QrCode size={16} strokeWidth={2} />
                    <span>Show UPI QR</span>
                  </Button>
                </div>
                {showQr && (
                  <div
                    className="drawer-backdrop"
                    role="dialog"
                    aria-modal="true"
                    aria-label="UPI QR payment code"
                    onClick={handleQrBackdropClick}
                  >
                    <div
                      className="drawer-panel stack-md"
                      onClick={handleQrContentClick}
                    >
                      <div className="row-between">
                        <h3>Scan UPI QR</h3>
                        <button
                          type="button"
                          className="niva-btn niva-btn--ghost niva-btn--sm"
                          aria-label="Hide UPI QR"
                          onClick={() => setShowQr(false)}
                        >
                          <X size={20} strokeWidth={2} />
                        </button>
                      </div>
                      <div className="upi-qr-card">
                        <div className="upi-qr-card__frame">
                          <QRCodeSVG
                            value={qrUpiUri}
                            size={180}
                            bgColor="#FFFFFF"
                            fgColor="#1E1E1C"
                            level="M"
                          />
                        </div>
                        <div className="upi-qr-card__info">
                          <strong>{workerName}</strong>
                          <span className="upi-qr-card__amount">
                            ₹{payableAmount.toLocaleString('en-IN')}
                            {advancePct > 0
                              ? ` (${advancePct}% advance of ₹${amount.toLocaleString(
                                  'en-IN'
                                )})`
                              : ''}
                          </span>
                          <span className="text-small text-muted">
                            {workerUpiId}
                          </span>
                          <Button variant="soft" size="sm" onClick={handleCopyUpi}>
                            {copied ? (
                              <Check size={16} strokeWidth={2} />
                            ) : (
                              <Copy size={16} strokeWidth={2} />
                            )}
                            <span>{copied ? 'Copied!' : 'Copy UPI ID'}</span>
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-small text-muted">
                {workerName} hasn&apos;t added a UPI ID yet—ask them to add it or pay in Cash.
              </p>
            )}

            <div className="row-wrap">
              <Button
                variant="soft"
                size="sm"
                loading={busy}
                onClick={onMarkPaid}
              >
                <CheckCircle2 size={16} strokeWidth={2} />
                <span>Mark as Paid</span>
              </Button>
            </div>
          </div>
        )}

        {safetyHintNode}
        {disputeFooterNode}
        {modalNode}
      </div>
    );
  }

  return (
    <div className="direct-upi-box stack-sm">
      <div className="row-between" style={{ flexWrap: 'wrap', gap: '6px' }}>
        <span className="niva-label" style={{ margin: 0 }}>
          Work &amp; payment · {paymentModeLabel}
        </span>
        {isConfirmedPaid ? (
          <Badge variant="confirmed">Paid ✓</Badge>
        ) : isPaidByPoster ? (
          <Badge variant="paid_by_poster">Paid by poster</Badge>
        ) : (
          <Badge variant="unpaid">Unpaid</Badge>
        )}
      </div>

      {/* Step A: Worker marks work completed */}
      {!application.workerMarkedDone &&
      !isConfirmedPaid &&
      task?.status !== 'completed' ? (
        <div className="row-wrap">
          <Button
            variant="primary"
            size="sm"
            loading={busy}
            onClick={onMarkWorkDone}
          >
            <CheckCircle2 size={16} strokeWidth={2} />
            <span>I&apos;ve completed the work</span>
          </Button>
        </div>
      ) : (
        application.workerMarkedDone &&
        !isConfirmedPaid && (
          <span className="text-small" style={{ color: '#2B4529', fontWeight: 500 }}>
            ✓ You marked this work completed — poster has been notified.
          </span>
        )
      )}

      {/* Step B: Worker UPI ID (private — revealed only to poster once accepted) */}
      {!isConfirmedPaid && onSaveUpi && (
        <div className="stack-sm" style={{ gap: '6px' }}>
          {!workerUpiId || editingUpi ? (
            <form className="stack-sm" onSubmit={handleUpiSaveSubmit}>
              <Input
                id={`worker-upi-${application.id}`}
                label={workerUpiId ? 'Update your UPI ID (private)' : 'Add your UPI ID to receive direct UPI pay (optional)'}
                placeholder="e.g. name@upi or phone@ybl"
                value={upiInput}
                error={upiError}
                onChange={(e) => setUpiInput(e.target.value)}
              />
              <div className="row-wrap">
                <Button type="submit" variant="soft" size="sm" loading={savingUpi}>
                  Save UPI ID
                </Button>
                {editingUpi && (
                  <button
                    type="button"
                    className="niva-btn niva-btn--ghost niva-btn--sm"
                    onClick={() => {
                      setEditingUpi(false);
                      setUpiError('');
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          ) : (
            <div className="row-between" style={{ flexWrap: 'wrap', gap: '6px' }}>
              <span className="text-small text-muted">
                Your payout UPI ID: <strong>{workerUpiId}</strong>
              </span>
              <button
                type="button"
                className="niva-btn niva-btn--ghost niva-btn--sm"
                onClick={() => {
                  setUpiInput(workerUpiId);
                  setEditingUpi(true);
                }}
              >
                Update UPI ID
              </button>
            </div>
          )}
        </div>
      )}

      {/* Step C: Two-way payment confirmation */}
      {isPaidByPoster && (
        <div className="stack-sm" style={{ gap: '8px' }}>
          <p className="text-small">
            The poster marked this gig as paid. Confirm once you receive ₹{amount}.
          </p>
          <div className="row-wrap">
            <Button
              variant="primary"
              size="sm"
              loading={busy}
              onClick={onConfirmReceived}
            >
              <CheckCircle2 size={16} strokeWidth={2} />
              <span>Confirm Payment Received</span>
            </Button>
          </div>
        </div>
      )}

      {safetyHintNode}
      {disputeFooterNode}
      {modalNode}
    </div>
  );
}
