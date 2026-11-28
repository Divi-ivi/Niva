import { Search, SlidersHorizontal } from 'lucide-react';
import { CATEGORIES } from '../../utils/constants';
import { Button } from '../ui/Button';
import { Chip } from '../ui/Chip';

export function FilterBar({
  search,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  onOpenDrawer,
  activeFilterCount = 0,
}) {
  const categoryOptions = ['All', ...CATEGORIES];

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
            placeholder="Search gigs, skills, or city…"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Search gigs"
          />
        </div>

        <Button
          variant="soft"
          size="sm"
          onClick={onOpenDrawer}
          aria-label="Open filters"
        >
          <SlidersHorizontal size={20} strokeWidth={2} />
          <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
        </Button>
      </div>

      <div className="filter-bar__pills" role="tablist" aria-label="Filter by category">
        {categoryOptions.map((cat) => (
          <Chip
            key={cat}
            active={selectedCategory === cat}
            onClick={() => onCategoryChange(cat)}
            role="tab"
            aria-selected={selectedCategory === cat}
          >
            {cat}
          </Chip>
        ))}
      </div>
    </div>
  );
}
