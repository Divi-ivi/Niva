export function Input({
  id,
  label,
  error = '',
  hint = '',
  rightLabel = '',
  as = 'input',
  className = '',
  inputRef = null,
  children,
  ...props
}) {
  const Tag = as;
  const fieldClass =
    as === 'textarea'
      ? 'niva-textarea'
      : as === 'select'
      ? 'niva-select'
      : 'niva-input';

  return (
    <div className="niva-field">
      {(label || rightLabel) && (
        <div className="niva-field__header">
          {label && (
            <label className="niva-label" htmlFor={id}>
              {label}
            </label>
          )}
          {rightLabel && <span className="text-muted">{rightLabel}</span>}
        </div>
      )}

      <Tag
        ref={inputRef}
        id={id}
        className={`${fieldClass} ${error ? 'niva-input--error' : ''} ${className}`.trim()}
        aria-invalid={error ? 'true' : undefined}
        {...props}
      >
        {children}
      </Tag>

      {error ? (
        <span className="niva-error-msg" role="alert">
          {error}
        </span>
      ) : hint ? (
        <span className="text-muted">{hint}</span>
      ) : null}
    </div>
  );
}
