export function EmptyState({ title, message = '', action = null }) {
  return (
    <div className="niva-card empty-state">
      <svg
        width="64"
        height="54"
        viewBox="0 0 76 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect
          x="10"
          y="14"
          width="56"
          height="38"
          rx="10"
          stroke="#4F6D4B"
          strokeWidth="2"
          strokeDasharray="4 4"
        />
        <path
          d="M24 30H52M24 38H42"
          stroke="#635E57"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="54" cy="18" r="7" fill="#D6C9B8" stroke="#4F6D4B" strokeWidth="2" />
      </svg>
      {title && <h3>{title}</h3>}
      {message && (
        <p className="text-muted" style={{ maxWidth: '340px' }}>
          {message}
        </p>
      )}
      {action}
    </div>
  );
}
