import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  BROWSE_WORK_MODE_OPTIONS,
  CATEGORIES,
  CITIES,
  EXPERIENCE_FILTER_OPTIONS,
  INDIA_STATES_CITIES,
  MIN_PAY_OPTIONS,
  SORT_OPTIONS,
  STATES,
  URGENCY_OPTIONS,
} from '../../utils/constants';
import { formatDate } from '../../utils/format';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';

export function FilterDrawer({
  isOpen,
  onClose,
  filters,
  isMinorWorker = false,
  onApply,
  onReset,
}) {
  const [draft, setDraft] = useState(filters);
  const [dateInput, setDateInput] = useState('');

  useEffect(() => {
    setDraft(filters);
    setDateInput('');
  }, [filters, isOpen]);

  if (!isOpen) return null;

  const selectedCategories = Array.isArray(draft.selectedCategories)
    ? draft.selectedCategories
    : [];
  const selectedDates = Array.isArray(draft.selectedDates)
    ? draft.selectedDates
    : [];

  const cityOptions =
    draft.state && draft.state !== 'All'
      ? INDIA_STATES_CITIES[draft.state] || []
      : CITIES.filter((c) => c !== 'Other');

  const hasLocationFilter =
    (draft.state && draft.state !== 'All') ||
    (draft.city && draft.city !== 'All');

  function toggleCategory(cat) {
    setDraft((prev) => {
      const current = Array.isArray(prev.selectedCategories)
        ? prev.selectedCategories
        : [];
      const next = current.includes(cat)
        ? current.filter((item) => item !== cat)
        : [...current, cat];
      return { ...prev, selectedCategories: next };
    });
  }

  function handleDatePick(e) {
    const picked = e.target.value;
    if (!picked) return;
    setDraft((prev) => {
      const current = Array.isArray(prev.selectedDates)
        ? prev.selectedDates
        : [];
      if (current.includes(picked)) return prev;
      return { ...prev, selectedDates: [...current, picked] };
    });
    setDateInput('');
  }

  function removeDate(dateStr) {
    setDraft((prev) => ({
      ...prev,
      selectedDates: (prev.selectedDates || []).filter((d) => d !== dateStr),
    }));
  }

  function handleApply(e) {
    e.preventDefault();
    onApply(draft);
    onClose();
  }

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Filter gigs"
    >
      <form className="drawer-panel filter-drawer" onSubmit={handleApply}>
        <div className="row-between filter-drawer__header">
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

        <div className="filter-drawer__body">
          {/* 1. Multi-select Categories */}
          <div className="niva-field filter-drawer__section">
            <div className="row-between">
              <span className="niva-label">Categories</span>
              <span className="text-small text-muted">
                {selectedCategories.length > 0
                  ? `${selectedCategories.length} selected`
                  : 'All categories'}
              </span>
            </div>
            <div
              className="filter-drawer__chips"
              role="group"
              aria-label="Filter by categories"
            >
              {CATEGORIES.map((cat) => {
                const active = selectedCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={active}
                    className={`niva-chip ${active ? 'niva-chip--active' : ''}`}
                    onClick={() => toggleCategory(cat)}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Dates (Multi-date + Weekend only side-by-side) */}
          <div className="niva-field filter-drawer__section">
            <label className="niva-label" htmlFor="filter-date-picker">
              Dates
            </label>
            <div className="filter-drawer__date-row">
              <input
                id="filter-date-picker"
                type="date"
                aria-label="Select specific dates"
                className="niva-input filter-drawer__date-input"
                value={dateInput}
                onChange={handleDatePick}
              />
              <button
                type="button"
                aria-pressed={Boolean(draft.weekendOnly)}
                className={`niva-chip filter-drawer__weekend-chip ${
                  draft.weekendOnly ? 'niva-chip--active' : ''
                }`}
                onClick={() =>
                  setDraft((prev) => ({ ...prev, weekendOnly: !prev.weekendOnly }))
                }
              >
                Weekend only
              </button>
            </div>
            {selectedDates.length > 0 && (
              <div
                className="filter-drawer__chips"
                role="group"
                aria-label="Selected dates"
              >
                {selectedDates.map((d) => (
                  <button
                    key={d}
                    type="button"
                    className="niva-chip niva-chip--active filter-drawer__chip-remove"
                    aria-label={`Remove date ${d}`}
                    onClick={() => removeDate(d)}
                  >
                    <span>{formatDate(d)}</span>
                    <X size={14} strokeWidth={2.5} aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 3. Minimum Pay pills */}
          <div className="niva-field filter-drawer__section">
            <span className="niva-label">Minimum pay</span>
            <div
              className="filter-drawer__chips"
              role="group"
              aria-label="Filter by minimum pay"
            >
              {MIN_PAY_OPTIONS.map((opt) => {
                const active = Number(draft.minPay) === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    className={`niva-chip ${active ? 'niva-chip--active' : ''}`}
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        minPay: Number(prev.minPay) === opt.value ? null : opt.value,
                      }))
                    }
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Timing */}
          <div className="niva-field filter-drawer__section">
            <span className="niva-label">Timing</span>
            <div
              className="filter-drawer__chips"
              role="group"
              aria-label="Filter by timing"
            >
              {URGENCY_OPTIONS.map((opt) => {
                const active = draft.urgency === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    className={`niva-chip ${active ? 'niva-chip--active' : ''}`}
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        urgency: prev.urgency === opt.value ? '' : opt.value,
                      }))
                    }
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5. Experience */}
          <div className="niva-field filter-drawer__section">
            <span className="niva-label">Experience</span>
            <div
              className="filter-drawer__chips"
              role="group"
              aria-label="Filter by experience"
            >
              {EXPERIENCE_FILTER_OPTIONS.map((opt) => {
                const active = draft.experienceFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    className={`niva-chip ${active ? 'niva-chip--active' : ''}`}
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        experienceFilter:
                          prev.experienceFilter === opt.value ? '' : opt.value,
                      }))
                    }
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 6. Work mode + dependent State / City */}
          <div className="niva-field filter-drawer__section">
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
            <div className="stack-sm filter-drawer__section">
              <div className="filter-drawer__location-grid">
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
              </div>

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

          {/* 7. Sort by */}
          <div className="filter-drawer__section">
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
          </div>

          {/* 8. Physical handoff & Minor safety toggles */}
          <div className="filter-drawer__toggles filter-drawer__section">
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={Boolean(draft.pickupDeliveryOnly)}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    pickupDeliveryOnly: e.target.checked,
                  }))
                }
              />
              <span>Physical handoff</span>
            </label>

            {isMinorWorker ? (
              <div className="safety-callout text-small">
                Minor safety active: filtered to your age tier.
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
                <span>Minor-eligible only</span>
              </label>
            )}
          </div>
        </div>

        {/* 9. Reset + Apply Filters (Sticky Footer) */}
        <div className="filter-drawer__footer">
          <Button
            variant="soft"
            className="filter-drawer__reset-btn"
            onClick={() => {
              onReset();
              setDateInput('');
              onClose();
            }}
          >
            Reset
          </Button>
          <Button
            type="submit"
            variant="primary"
            className="filter-drawer__apply-btn"
            style={{ flex: 1 }}
          >
            Apply Filters
          </Button>
        </div>
      </form>
    </div>
  );
}
