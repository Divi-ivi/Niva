import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  BROWSE_WORK_MODE_OPTIONS,
  CATEGORIES,
  CITIES,
  INDIA_STATES_CITIES,
  PRICE_BANDS,
  SORT_OPTIONS,
  STATES,
} from '../../utils/constants';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { QuickFilterPills } from './QuickFilterPills';

export function FilterDrawer({
  isOpen,
  onClose,
  filters,
  isMinorWorker = false,
  onApply,
  onReset,
}) {
  const [draft, setDraft] = useState(filters);

  useEffect(() => {
    setDraft(filters);
  }, [filters, isOpen]);

  if (!isOpen) return null;

  const cityOptions =
    draft.state && draft.state !== 'All'
      ? INDIA_STATES_CITIES[draft.state] || []
      : CITIES.filter((c) => c !== 'Other');

  const hasLocationFilter =
    (draft.state && draft.state !== 'All') ||
    (draft.city && draft.city !== 'All');

  function handleApply(e) {
    e.preventDefault();
    onApply(draft);
    onClose();
  }

  return (
    <div className="drawer-backdrop" role="dialog" aria-modal="true" aria-label="Filter gigs">
      <form className="drawer-panel stack-md" onSubmit={handleApply}>
        <div className="row-between">
          <h2>Filter gigs</h2>
          <button
            type="button"
            className="niva-btn niva-btn--ghost niva-btn--sm"
            onClick={onClose}
            aria-label="Close filters"
          >
            <X size={20} strokeWidth={2} />
          </button>
        </div>

        <Input
          id="filter-category"
          as="select"
          label="Category"
          value={draft.category || 'All'}
          onChange={(e) => setDraft({ ...draft, category: e.target.value })}
        >
          <option value="All">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Input>

        <div className="niva-field">
          <span className="niva-label">Quick Filters</span>
          <QuickFilterPills
            urgentToday={Boolean(draft.urgentToday)}
            onToggleUrgentToday={() =>
              setDraft((prev) => ({
                ...prev,
                urgentToday: !prev.urgentToday,
              }))
            }
            priceBand={draft.priceBand || PRICE_BANDS.ALL}
            onTogglePriceBand={(band) =>
              setDraft((prev) => ({
                ...prev,
                priceBand: prev.priceBand === band ? PRICE_BANDS.ALL : band,
              }))
            }
            noExperienceOnly={Boolean(draft.noExperienceOnly)}
            onToggleNoExperienceOnly={() =>
              setDraft((prev) => ({
                ...prev,
                noExperienceOnly: !prev.noExperienceOnly,
              }))
            }
            wrap
            ariaLabel="Quick filters inside drawer"
          />
        </div>

        <div className="niva-field">
          <span className="niva-label">Work mode</span>
          <div className="segmented" role="group" aria-label="Filter by work mode">
            {BROWSE_WORK_MODE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={draft.workMode === opt.value}
                className={`segmented__btn ${
                  draft.workMode === opt.value ? 'segmented__btn--active' : ''
                }`}
                onClick={() =>
                  setDraft({
                    ...draft,
                    workMode: opt.value,
                    onlineOnly: opt.value === 'online',
                    ...(opt.value === 'online' ? { state: 'All', city: 'All' } : {}),
                  })
                }
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {draft.workMode !== 'online' && (
          <div className="stack-sm">
            <Input
              id="filter-state"
              as="select"
              label="State"
              value={draft.state || 'All'}
              onChange={(e) =>
                setDraft({ ...draft, state: e.target.value, city: 'All' })
              }
            >
              <option value="All">All States</option>
              {STATES.filter((s) => s !== 'Other').map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Input>

            <Input
              id="filter-city"
              as="select"
              label="City"
              value={draft.city || 'All'}
              onChange={(e) => setDraft({ ...draft, city: e.target.value })}
            >
              <option value="All">All Cities</option>
              {cityOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Input>

            {hasLocationFilter && (
              <div>
                <button
                  type="button"
                  className="niva-btn niva-btn--ghost niva-btn--sm"
                  onClick={() => setDraft({ ...draft, state: 'All', city: 'All' })}
                >
                  Clear location
                </button>
              </div>
            )}
          </div>
        )}

        <Input
          id="filter-sort"
          as="select"
          label="Sort by"
          value={draft.sortBy || 'newest'}
          onChange={(e) => setDraft({ ...draft, sortBy: e.target.value })}
        >
          {SORT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </Input>

        <Input
          id="filter-min-pay"
          type="number"
          min="0"
          step="50"
          label="Minimum pay (₹)"
          placeholder="e.g. 300"
          value={draft.minPay}
          onChange={(e) => setDraft({ ...draft, minPay: e.target.value })}
        />

        {isMinorWorker ? (
          <div className="safety-callout text-small">
            Minor safety active: gigs are automatically filtered to match your age tier.
          </div>
        ) : (
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={Boolean(draft.minorFriendlyOnly)}
              onChange={(e) =>
                setDraft({ ...draft, minorFriendlyOnly: e.target.checked })
              }
            />
            <span>Show only minor-eligible gigs (excludes 18+ only)</span>
          </label>
        )}

        <div className="row-wrap">
          <Button
            variant="soft"
            onClick={() => {
              onReset();
              onClose();
            }}
          >
            Reset
          </Button>
          <Button type="submit" variant="primary" style={{ flex: 1 }}>
            Apply Filters
          </Button>
        </div>
      </form>
    </div>
  );
}
