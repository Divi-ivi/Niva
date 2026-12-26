import { PRICE_BANDS } from '../../utils/constants';

export function QuickFilterPills({
  urgentToday = false,
  onToggleUrgentToday,
  priceBand = PRICE_BANDS.ALL,
  onTogglePriceBand,
  noExperienceOnly = false,
  onToggleNoExperienceOnly,
  wrap = false,
  role = 'group',
  ariaLabel = 'Quick filters',
}) {
  const items = [
    {
      key: 'urgent_today',
      label: 'Urgent / Today',
      active: Boolean(urgentToday),
      onClick: () => onToggleUrgentToday?.(),
    },
    {
      key: PRICE_BANDS.UNDER_500,
      label: 'Under ₹500',
      active: priceBand === PRICE_BANDS.UNDER_500,
      onClick: () => onTogglePriceBand?.(PRICE_BANDS.UNDER_500),
    },
    {
      key: PRICE_BANDS.PLUS_500,
      label: '₹500+',
      active: priceBand === PRICE_BANDS.PLUS_500,
      onClick: () => onTogglePriceBand?.(PRICE_BANDS.PLUS_500),
    },
    {
      key: 'no_experience',
      label: 'No experience needed',
      active: Boolean(noExperienceOnly),
      onClick: () => onToggleNoExperienceOnly?.(),
    },
  ];

  return (
    <div
      className={wrap ? 'filter-drawer__chips' : 'filter-bar__pills'}
      role={role}
      aria-label={ariaLabel}
    >
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          aria-pressed={item.active}
          className={`niva-chip ${item.active ? 'niva-chip--active' : ''}`}
          onClick={item.onClick}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
