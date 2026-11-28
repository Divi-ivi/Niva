import { Link } from 'react-router-dom';

export function Logo({ to = '/', className = '' }) {
  return (
    <Link to={to} className={`niva-logo ${className}`.trim()} aria-label="niva home">
      <svg
        width="28"
        height="24"
        viewBox="0 0 28 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M3.5 18.5C6.2 8.5 21.8 8.5 24.5 18.5"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <circle cx="14" cy="6.5" r="2.3" fill="currentColor" />
      </svg>
      <span>niva</span>
    </Link>
  );
}
