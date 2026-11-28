import { Star } from 'lucide-react';

export function RatingStars({
  value = 0,
  count = 0,
  showCount = true,
  interactive = false,
  onChange,
}) {
  if (interactive) {
    return (
      <div className="rating-input" role="radiogroup" aria-label="Select rating">
        {[1, 2, 3, 4, 5].map((star) => {
          const active = star <= value;
          return (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={value === star}
              aria-label={`${star} star${star > 1 ? 's' : ''}`}
              className={`rating-star-btn ${active ? 'rating-star-btn--active' : ''}`}
              onClick={() => onChange && onChange(star)}
            >
              <Star
                size={20}
                strokeWidth={2}
                fill={active ? '#C8963E' : 'none'}
                color={active ? '#9A6D1B' : '#635E57'}
              />
            </button>
          );
        })}
      </div>
    );
  }

  if (!count) {
    return (
      <span className="rating-inline text-muted">
        <Star size={16} strokeWidth={2} color="#635E57" aria-hidden="true" />
        <span>New</span>
      </span>
    );
  }

  return (
    <span className="rating-inline" aria-label={`Rated ${Number(value).toFixed(1)} out of 5 from ${count} reviews`}>
      <Star
        size={16}
        strokeWidth={2}
        fill="#C8963E"
        color="#9A6D1B"
        aria-hidden="true"
      />
      <strong>{Number(value).toFixed(1)}</strong>
      {showCount && <span className="text-muted">({count})</span>}
    </span>
  );
}
