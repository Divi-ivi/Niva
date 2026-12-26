import { Search, SlidersHorizontal } from 'lucide-react';
import { PRICE_BANDS } from '../../utils/constants';
import { Button } from '../ui/Button';
import { QuickFilterPills } from './QuickFilterPills';

export function FilterBar({
  search,
  onSearchChange,
  onlineOnly = false,
  onToggleOnlineOnly,
  urgentToday = false,
  onToggleUrgentToday,
  priceBand = PRICE_BANDS.ALL,
  onTogglePriceBand,
  noExperienceOnly = false,
  onToggleNoExperienceOnly,
  resultCount = 0,
  loading = false,
  onOpenDrawer,
  activeDrawerCount = 0,
}) {
  return (
    <div className="filter-bar">
      {/* Row 1: Single compact top row — Search + 3D "Online only" switch + Filters button */}
      <div className="filter-bar__search-row">
        <div className="filter-bar__search-wrap">
          <Search
            size={20}
            strokeWidth={2}
            className="filter-bar__search-icon"
            aria-hidden="true"
          />
          <input
            type="search"
            className="niva-input filter-bar__search-input"
            placeholder="Search gigs, skills, city, or area…"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Search gigs"
          />
        </div>

        <div className="filter-bar__right-controls">
          <button
            type="button"
            role="switch"
            aria-checked={onlineOnly}
            aria-label="Online only"
            className="niva-switch"
            onClick={() => onToggleOnlineOnly?.()}
          >
            <span className="niva-switch__label">Online only</span>
            <span
              className={`niva-switch__track ${
                onlineOnly ? 'niva-switch__track--on' : ''
              }`}
              aria-hidden="true"
            >
              <span className="niva-switch__thumb" />
            </span>
          </button>

          <Button
            variant={activeDrawerCount > 0 ? 'primary' : 'soft'}
            size="sm"
            onClick={onOpenDrawer}
            aria-label="Open filters"
          >
            <SlidersHorizontal size={18} strokeWidth={2} />
            <span>
              Filters{activeDrawerCount > 0 ? ` (${activeDrawerCount})` : ''}
            </span>
          </Button>
        </div>
      </div>

      {/* Row 2: Clean minimal quick-filter chips + count (Categories & Sort moved into Filters drawer) */}
      <div className="filter-bar__quick-row">
        <QuickFilterPills
          urgentToday={urgentToday}
          onToggleUrgentToday={onToggleUrgentToday}
          priceBand={priceBand}
          onTogglePriceBand={onTogglePriceBand}
          noExperienceOnly={noExperienceOnly}
          onToggleNoExperienceOnly={onToggleNoExperienceOnly}
          role="toolbar"
          ariaLabel="Quick filters"
        />

        <span className="text-small text-muted filter-bar__count">
          {loading
            ? 'Updating gigs…'
            : `${resultCount} ${resultCount === 1 ? 'gig' : 'gigs'}`}
        </span>
      </div>
    </div>
  );
}
