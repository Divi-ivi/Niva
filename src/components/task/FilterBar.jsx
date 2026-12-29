import { Bell, Search, SlidersHorizontal } from 'lucide-react';
import { Button } from '../ui/Button';

export function FilterBar({
  search,
  onSearchChange,
  onlineOnly = false,
  onToggleOnlineOnly,
  onOpenDrawer,
  activeDrawerCount = 0,
  showNotifyMe = false,
  onNotifyMe = null,
  savingAlert = false,
}) {
  return (
    <div className="filter-bar">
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

          {showNotifyMe && onNotifyMe && (
            <Button
              variant="outline"
              size="sm"
              loading={savingAlert}
              onClick={() => onNotifyMe()}
              title="Save alert for these filters"
            >
              <Bell size={16} strokeWidth={2} />
              <span>Notify me</span>
            </Button>
          )}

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
    </div>
  );
}
