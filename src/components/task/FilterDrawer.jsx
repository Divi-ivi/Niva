import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CATEGORIES, CITIES } from '../../utils/constants';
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

  useEffect(() => {
    setDraft(filters);
  }, [filters, isOpen]);

  if (!isOpen) return null;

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
          value={draft.category}
          onChange={(e) => setDraft({ ...draft, category: e.target.value })}
        >
          <option value="All">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Input>

        <div className="niva-field">
          <span className="niva-label">Work mode</span>
          <div className="segmented">
            {[
              { value: 'all', label: 'All' },
              { value: 'online', label: 'Online' },
              { value: 'offline', label: 'In city' },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`segmented__btn ${
                  draft.workMode === opt.value ? 'segmented__btn--active' : ''
                }`}
                onClick={() => setDraft({ ...draft, workMode: opt.value })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {draft.workMode !== 'online' && (
          <Input
            id="filter-city"
            as="select"
            label="City (for offline gigs)"
            value={draft.city}
            onChange={(e) => setDraft({ ...draft, city: e.target.value })}
          >
            <option value="All">Any city</option>
            {CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Input>
        )}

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
            Reset all
          </Button>
          <Button type="submit" variant="primary" style={{ flex: 1 }}>
            Apply filters
          </Button>
        </div>
      </form>
    </div>
  );
}
