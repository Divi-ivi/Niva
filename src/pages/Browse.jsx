import { ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { RestrictedAppealBanner } from '../components/safety/RestrictedAppealBanner';
import { FilterBar } from '../components/task/FilterBar';
import { FilterDrawer } from '../components/task/FilterDrawer';
import { TaskCard } from '../components/task/TaskCard';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { useAuth } from '../context/AuthContext';
import { useTasks } from '../hooks/useTasks';
import { AGE_TIERS } from '../utils/constants';
import { getUserAgeTier } from '../utils/validators';

const BROWSE_FILTERS_KEY = 'niva_browse_filters_v2';

const DEFAULT_FILTERS = {
  search: '',
  selectedCategories: [],
  selectedDates: [],
  weekendOnly: false,
  workMode: 'all',
  onlineOnly: false,
  state: 'All',
  city: 'All',
  minPay: null,
  urgency: '',
  experienceFilter: '',
  pickupDeliveryOnly: false,
  minorFriendlyOnly: false,
  sortBy: 'newest',
};

function loadInitialFilters() {
  try {
    const raw = sessionStorage.getItem(BROWSE_FILTERS_KEY);
    if (!raw) return DEFAULT_FILTERS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_FILTERS,
      ...parsed,
      selectedCategories: Array.isArray(parsed.selectedCategories)
        ? parsed.selectedCategories
        : [],
      selectedDates: Array.isArray(parsed.selectedDates)
        ? parsed.selectedDates
        : [],
      weekendOnly: Boolean(parsed.weekendOnly),
      minPay: parsed.minPay ? Number(parsed.minPay) : null,
      urgency: parsed.urgency || '',
      experienceFilter: parsed.experienceFilter || '',
      pickupDeliveryOnly: Boolean(parsed.pickupDeliveryOnly),
    };
  } catch {
    return DEFAULT_FILTERS;
  }
}

export function Browse() {
  const { profile, savedGigIds, toggleSaveGig } = useAuth();
  const [filters, setFilters] = useState(loadInitialFilters);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    try {
      sessionStorage.setItem(BROWSE_FILTERS_KEY, JSON.stringify(filters));
    } catch {
      // ignore session storage errors
    }
  }, [filters]);

  const { tasks, loading, error } = useTasks({
    mode: 'browse',
    profile,
    filters,
  });

  const ageTier = getUserAgeTier(profile);
  const isMinor =
    ageTier === AGE_TIERS.YOUNG_MINOR || ageTier === AGE_TIERS.OLDER_MINOR;

  const activeDrawerCount =
    (filters.selectedCategories?.length || 0) +
    (filters.selectedDates?.length || 0) +
    (filters.weekendOnly ? 1 : 0) +
    (filters.minPay ? 1 : 0) +
    (filters.urgency ? 1 : 0) +
    (filters.experienceFilter ? 1 : 0) +
    (filters.pickupDeliveryOnly ? 1 : 0) +
    (filters.workMode !== 'all' ? 1 : 0) +
    (filters.state !== 'All' ? 1 : 0) +
    (filters.city !== 'All' ? 1 : 0) +
    (filters.sortBy !== 'newest' ? 1 : 0) +
    (filters.minorFriendlyOnly && !isMinor ? 1 : 0);

  function resetFilters() {
    setFilters(DEFAULT_FILTERS);
  }

  function switchToOnlineGigs() {
    setFilters((prev) => ({
      ...prev,
      onlineOnly: true,
      workMode: 'online',
      state: 'All',
      city: 'All',
    }));
  }

  function handleToggleOnlineOnly() {
    setFilters((prev) => {
      const nextOnlineOnly = !prev.onlineOnly;
      return {
        ...prev,
        onlineOnly: nextOnlineOnly,
        workMode: nextOnlineOnly
          ? 'online'
          : prev.workMode === 'online'
          ? 'all'
          : prev.workMode,
      };
    });
  }

  const isOfflineOrLocationFiltered =
    !filters.onlineOnly &&
    (filters.workMode === 'offline' ||
      filters.state !== 'All' ||
      filters.city !== 'All');

  return (
    <PageShell>
      <div className="stack-lg">
        <div className="stack-sm" style={{ gap: '4px' }}>
          <h1>Browse gigs</h1>
          <p className="text-muted">
            Short-term online and neighborhood tasks that fit your day.
          </p>
        </div>

        <RestrictedAppealBanner />

        {ageTier === AGE_TIERS.YOUNG_MINOR && (
          <div className="safety-callout row-wrap" role="status">
            <ShieldAlert size={20} strokeWidth={2} color="#7D2E2E" />
            <span className="text-small">
              <strong>Ages 12–14 safety view:</strong> Only non-harm gigs are shown
              (cooking, baking, electrical, and possibly harmful tasks are blocked).
              Guardian guidance is still needed on every gig.
            </span>
          </div>
        )}

        {ageTier === AGE_TIERS.OLDER_MINOR && (
          <div className="safety-callout row-wrap" role="status">
            <ShieldAlert size={20} strokeWidth={2} color="#7D2E2E" />
            <span className="text-small">
              <strong>Ages 15–17 safety view:</strong> Non-harm gigs are open to you,
              and possibly harmful gigs include guardian guidance. Cooking, baking, and
              electrical gigs are 18+ only.
            </span>
          </div>
        )}

        <FilterBar
          search={filters.search}
          onSearchChange={(search) => setFilters((prev) => ({ ...prev, search }))}
          onlineOnly={filters.onlineOnly}
          onToggleOnlineOnly={handleToggleOnlineOnly}
          onOpenDrawer={() => setDrawerOpen(true)}
          activeDrawerCount={activeDrawerCount}
        />

        {error && <div className="notice notice--error">{error}</div>}

        {loading ? (
          <p className="text-muted">Finding available gigs…</p>
        ) : (
          <>
            <p className="text-small text-muted" style={{ marginTop: '-8px' }}>
              {tasks.length} {tasks.length === 1 ? 'gig' : 'gigs'} available
            </p>

            {tasks.length === 0 ? (
              <EmptyState
                title={
                  isOfflineOrLocationFiltered
                    ? 'No matching offline gigs right now'
                    : 'No gigs match your filters'
                }
                message={
                  isOfflineOrLocationFiltered
                    ? 'No matching offline gigs right now — switch to online gigs or post one yourself.'
                    : 'Try adjusting your search or reset your active filters.'
                }
                action={
                  <div className="row-wrap" style={{ justifyContent: 'center' }}>
                    {isOfflineOrLocationFiltered ? (
                      <>
                        <Button variant="primary" onClick={switchToOnlineGigs}>
                          Switch to Online gigs
                        </Button>
                        <Link to="/tasks/new" className="niva-btn niva-btn--outline">
                          Post a gig
                        </Link>
                        <button
                          type="button"
                          className="niva-btn niva-btn--ghost"
                          onClick={resetFilters}
                        >
                          Clear filters
                        </button>
                      </>
                    ) : (
                      <>
                        <Button variant="primary" onClick={resetFilters}>
                          Reset filters
                        </Button>
                        <Link to="/tasks/new" className="niva-btn niva-btn--outline">
                          Post a gig
                        </Link>
                      </>
                    )}
                  </div>
                }
              />
            ) : (
              <div className="grid-cards">
                {tasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    isSaved={savedGigIds.includes(task.id)}
                    onToggleSave={toggleSaveGig}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <FilterDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        filters={filters}
        isMinorWorker={isMinor}
        onApply={(next) =>
          setFilters((prev) => ({
            ...prev,
            ...next,
            onlineOnly: next.workMode === 'online',
          }))
        }
        onReset={resetFilters}
      />
    </PageShell>
  );
}
