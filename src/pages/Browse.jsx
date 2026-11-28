import { ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { PageShell } from '../components/layout/PageShell';
import { FilterBar } from '../components/task/FilterBar';
import { FilterDrawer } from '../components/task/FilterDrawer';
import { TaskCard } from '../components/task/TaskCard';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { useAuth } from '../context/AuthContext';
import { useTasks } from '../hooks/useTasks';

const DEFAULT_FILTERS = {
  search: '',
  category: 'All',
  workMode: 'all',
  city: 'All',
  minPay: '',
  minorFriendlyOnly: false,
};

export function Browse() {
  const { profile } = useAuth();
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const { tasks, loading, error } = useTasks({
    mode: 'browse',
    profile,
    filters,
  });

  const activeFilterCount = [
    filters.category !== 'All',
    filters.workMode !== 'all',
    filters.city !== 'All',
    Boolean(filters.minPay),
    Boolean(filters.minorFriendlyOnly && !profile?.isMinor),
  ].filter(Boolean).length;

  function resetFilters() {
    setFilters(DEFAULT_FILTERS);
  }

  return (
    <PageShell>
      <div className="stack-lg">
        <div className="stack-sm" style={{ gap: '4px' }}>
          <h1>Browse gigs</h1>
          <p className="text-muted">
            Short-term online and neighborhood tasks that fit your day.
          </p>
        </div>

        {profile?.isMinor && (
          <div className="safety-callout row-wrap" role="status">
            <ShieldAlert size={20} strokeWidth={2} color="#7D2E2E" />
            <span className="text-small">
              <strong>Minor-friendly view:</strong> Because you are under 18, only gigs
              flagged safe for minors are shown.
            </span>
          </div>
        )}

        <FilterBar
          search={filters.search}
          onSearchChange={(search) => setFilters((prev) => ({ ...prev, search }))}
          selectedCategory={filters.category}
          onCategoryChange={(category) =>
            setFilters((prev) => ({ ...prev, category }))
          }
          onOpenDrawer={() => setDrawerOpen(true)}
          activeFilterCount={activeFilterCount}
        />

        {error && <div className="notice notice--error">{error}</div>}

        {loading ? (
          <p className="text-muted">Finding available gigs…</p>
        ) : tasks.length === 0 ? (
          <EmptyState
            title="No gigs match your filters"
            message="No gigs match your filters - try widening them."
            action={
              <Button variant="outline" onClick={resetFilters}>
                Reset filters
              </Button>
            }
          />
        ) : (
          <div className="grid-cards">
            {tasks.map((task) => (
              <TaskCard key={task.id} task={task} />
            ))}
          </div>
        )}
      </div>

      <FilterDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        filters={filters}
        isMinorWorker={Boolean(profile?.isMinor)}
        onApply={(next) => setFilters((prev) => ({ ...prev, ...next }))}
        onReset={resetFilters}
      />
    </PageShell>
  );
}
