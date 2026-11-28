import { getInitials } from '../../utils/format';

export function Avatar({ src = '', name = '', size = 40 }) {
  const fontSize = Math.max(12, Math.round(size * 0.38));

  return (
    <span
      className="avatar"
      style={{ width: size, height: size, fontSize }}
      aria-label={name ? `${name}'s avatar` : 'User avatar'}
    >
      {src ? (
        <img src={src} alt={name || 'Profile photo'} />
      ) : (
        <span>{getInitials(name)}</span>
      )}
    </span>
  );
}
