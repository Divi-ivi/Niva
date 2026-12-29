import { Paperclip, ShieldAlert, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { submitAppeal } from '../../services/appealService';
import { compressImageFile } from '../../services/attachmentService';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';

export function AppealModal({
  isOpen,
  onClose,
  profile,
  onSubmitted,
}) {
  const [appealNote, setAppealNote] = useState('');
  const [proof, setProof] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef(null);
  const noteInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    setAppealNote('');
    setProof(null);
    setError('');
  }, [isOpen]);

  const { handleBackdropClick, handleContentClick } = useModalBehavior({
    isOpen: Boolean(isOpen && profile),
    onClose,
    initialFocusRef: noteInputRef,
    busy: submitting,
  });

  if (!isOpen || !profile) return null;

  async function handleFileSelect(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const compressedDataUrl = await compressImageFile(file);
      setProof({
        file,
        compressedDataUrl,
        name: file.name || 'proof.jpg',
      });
    } catch (err) {
      setProof(null);
      setError(err.message || 'Please pick a valid image file.');
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await submitAppeal({
        userProfile: profile,
        appealNote,
        proofFile: proof?.file || null,
        compressedProofDataUrl: proof?.compressedDataUrl || '',
      });
      await onSubmitted?.(res);
      onClose?.();
    } catch (err) {
      setError(err.message || 'Could not submit your appeal.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Submit Appeal"
      onClick={handleBackdropClick}
    >
      <form
        className="drawer-panel stack-md"
        onSubmit={handleSubmit}
        onClick={handleContentClick}
      >
        <div className="row-between">
          <h2>Submit Appeal</h2>
          <button
            type="button"
            className="niva-btn niva-btn--ghost niva-btn--sm"
            onClick={onClose}
            aria-label="Close appeal form"
          >
            <X size={20} strokeWidth={2} />
          </button>
        </div>

        <div className="notice notice--terracotta" role="note">
          <ShieldAlert size={18} strokeWidth={2} color="#7D2E2E" />
          <span className="text-small">
            Share a clear explanation and optional screenshot (payment receipt, chat
            context, or completion proof) so our admin can review your account.
          </span>
        </div>

        <Input
          id="appeal-note"
          as="textarea"
          label="Short explanation"
          inputRef={noteInputRef}
          required
          placeholder="Explain what happened or how the issue was resolved…"
          maxLength={800}
          value={appealNote}
          onChange={(e) => setAppealNote(e.target.value)}
        />

        <div className="niva-field">
          <span className="niva-label">Proof image (optional)</span>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            aria-label="Upload appeal proof image"
            style={{ display: 'none' }}
            onChange={handleFileSelect}
          />
          {proof ? (
            <div
              className="chat-drawer__preview"
              style={{
                borderRadius: '10px',
                border: '1px solid var(--surface-clay)',
              }}
            >
              <img
                src={proof.compressedDataUrl}
                alt={proof.name}
                className="chat-drawer__preview-img"
              />
              <span className="text-small text-muted chat-drawer__preview-name">
                {proof.name}
              </span>
              <button
                type="button"
                className="chat-drawer__preview-remove"
                aria-label="Remove proof image"
                onClick={() => setProof(null)}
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
                <span>Attach proof image</span>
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
            variant="primary"
            loading={submitting}
            style={{ flex: 1 }}
          >
            Submit appeal
          </Button>
        </div>
      </form>
    </div>
  );
}
