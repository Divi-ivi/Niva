import { FileText, Paperclip, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { MAX_ATTACHMENTS } from '../../utils/constants';
import { formatFileSize } from '../../utils/format';
import { validateAttachmentFile } from '../../utils/validators';
import { isFirebaseConfigured } from '../../firebase';

export function AttachmentField({
  files = [],
  onChange,
  label = 'Attach photos or files (optional)',
  id = 'attachment-upload',
}) {
  const inputRef = useRef(null);
  const [fileError, setFileError] = useState('');

  function handleSelect(e) {
    setFileError('');
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    if (picked.length === 0) return;

    if (files.length + picked.length > MAX_ATTACHMENTS) {
      setFileError(`You can attach up to ${MAX_ATTACHMENTS} files.`);
      return;
    }

    for (const f of picked) {
      const err = validateAttachmentFile(f, !isFirebaseConfigured);
      if (err) {
        setFileError(err);
        return;
      }
    }

    onChange([...files, ...picked]);
  }

  function handleRemove(index) {
    setFileError('');
    onChange(files.filter((_, i) => i !== index));
  }

  return (
    <div className="niva-field">
      <div className="niva-field__header">
        <label className="niva-label" htmlFor={id}>
          {label}
        </label>
        <span className="text-muted">
          {files.length}/{MAX_ATTACHMENTS} optional
        </span>
      </div>

      <input
        id={id}
        ref={inputRef}
        type="file"
        multiple
        className="sr-only"
        onChange={handleSelect}
      />

      <div className="row-wrap">
        <button
          type="button"
          className="niva-btn niva-btn--soft niva-btn--sm"
          onClick={() => inputRef.current?.click()}
          disabled={files.length >= MAX_ATTACHMENTS}
        >
          <Paperclip size={18} strokeWidth={2} />
          <span>Add file or photo</span>
        </button>
        <span className="text-muted">
          Optional — never attach ID cards, home addresses, or bank details.
        </span>
      </div>

      {fileError && (
        <span className="niva-error-msg" role="alert">
          {fileError}
        </span>
      )}

      {files.length > 0 && (
        <div className="attachment-list">
          {files.map((file, idx) => (
            <div key={`${file.name}-${idx}`} className="attachment-pill">
              <FileText size={16} strokeWidth={2} aria-hidden="true" />
              <span className="attachment-pill__name">{file.name}</span>
              <span className="text-muted">{formatFileSize(file.size)}</span>
              <button
                type="button"
                className="attachment-pill__remove"
                aria-label={`Remove ${file.name}`}
                onClick={() => handleRemove(idx)}
              >
                <X size={14} strokeWidth={2} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AttachmentList({ attachments = [] }) {
  if (!Array.isArray(attachments) || attachments.length === 0) return null;

  return (
    <div className="attachment-list" aria-label="Attached files">
      {attachments.map((att, idx) => {
        const isImage = att.type?.startsWith('image/');
        return (
          <a
            key={`${att.name}-${idx}`}
            href={att.url || '#'}
            download={att.name}
            target={att.url ? '_blank' : undefined}
            rel="noopener noreferrer"
            className="attachment-pill"
          >
            {isImage && att.url ? (
              <img
                src={att.url}
                alt={att.name}
                className="attachment-pill__thumb"
              />
            ) : (
              <FileText size={18} strokeWidth={2} aria-hidden="true" />
            )}
            <span className="attachment-pill__name">{att.name}</span>
            {att.size > 0 && (
              <span className="text-muted">{formatFileSize(att.size)}</span>
            )}
          </a>
        );
      })}
    </div>
  );
}
