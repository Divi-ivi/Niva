import { ShieldAlert, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigationType } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { RestrictedAppealBanner } from '../components/safety/RestrictedAppealBanner';
import { FilterBar } from '../components/task/FilterBar';
import { FilterDrawer } from '../components/task/FilterDrawer';
import { TaskCard } from '../components/task/TaskCard';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { useAuth } from '../context/AuthContext';
import { useTasks } from '../hooks/useTasks';
import { hasActiveAlertFilters, saveGigAlert } from '../services/alertService';
import { AGE_TIERS } from '../utils/constants';
import { getUserAgeTier } from '../utils/validators';

const BROWSE_FILTERS_KEY = 'niva_browse_filters_v2';
export const ONBOARDING_DISMISSED_KEY = 'niva_onboarding_dismissed';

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

function isOnboardingDismissed() {
  try {
    return localStorage.getItem(ONBOARDING_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

function BrowseSkeletonGrid() {
  return (
    <div className="grid-cards" aria-busy="true" aria-label="Loading gigs">
      {[1, 2, 3, 4, 5, 6].map((idx) => (
        <div key={idx} className="niva-card task-card skeleton-card">
          <div className="task-card__row1">
            <span className="skeleton-block skeleton-pill" style={{ width: '84px' }} />
            <span className="skeleton-block skeleton-bar" style={{ width: '58px' }} />
          </div>
          <div className="stack-sm" style={{ gap: '8px' }}>
            <span className="skeleton-block skeleton-bar" style={{ width: '88%', height: '18px' }} />
            <span className="skeleton-block skeleton-bar" style={{ width: '56%' }} />
            <div className="row-wrap" style={{ gap: '6px' }}>
              <span className="skeleton-block skeleton-pill" style={{ width: '64px' }} />
              <span className="skeleton-block skeleton-pill" style={{ width: '48px' }} />
            </div>
          </div>
          <div className="task-card__footer">
            <div className="row-wrap" style={{ gap: '8px' }}>
              <span className="skeleton-block skeleton-circle" style={{ width: '22px', height: '22px' }} />
              <span className="skeleton-block skeleton-bar" style={{ width: '92px' }} />
            </div>
            <div className="row-wrap" style={{ gap: '6px' }}>
              <span className="skeleton-block skeleton-circle" style={{ width: '24px', height: '24px' }} />
              <span className="skeleton-block skeleton-circle" style={{ width: '24px', height: '24px' }} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function Browse() {
  const { user, profile, savedGigIds, toggleSaveGig } = useAuth();
  const location = useLocation();
  const navigationType = useNavigationType();
  const hasRestoredScrollRef = useRef(false);
  const [filters, setFilters] = useState(loadInitialFilters);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [onboardingDismissed, setOnboardingDismissed] = useState(isOnboardingDismissed);
  const [savingAlert, setSavingAlert] = useState(false);
  const [alertToast, setAlertToast] = useState('');
  const [alertAuthPrompt, setAlertAuthPrompt] = useState(false);

  useEffect(() => {
    try {
      sessionStorage.setItem(BROWSE_FILTERS_KEY, JSON.stringify(filters));
    } catch {
      // ignore session storage errors
    }
  }, [filters]);

  useEffect(() => {
    if (!alertToast) return undefined;
    const timer = setTimeout(() => setAlertToast(''), 3500);
    return () => clearTimeout(timer);
  }, [alertToast]);

  const { tasks, loading, error } = useTasks({
    mode: 'browse',
    profile,
    filters,
  });

  useEffect(() => {
    if (loading || hasRestoredScrollRef.current) return;
    const shouldRestore =
      navigationType === 'POP' || Boolean(location.state?.restoreBrowseScroll);
    if (!shouldRestore) return;
    hasRestoredScrollRef.current = true;
    try {
      const savedY = sessionStorage.getItem('niva_browse_scroll_y');
      if (savedY !== null && !Number.isNaN(Number(savedY))) {
        window.scrollTo?.(0, Number(savedY));
      }
    } catch {
      // ignore storage errors
    }
  }, [loading, navigationType, location.state]);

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

  const showNotifyMe = hasActiveAlertFilters(filters);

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

  function dismissOnboarding() {
    try {
      localStorage.setItem(ONBOARDING_DISMISSED_KEY, '1');
    } catch {
      // ignore storage errors
    }
    setOnboardingDismissed(true);
  }

  async function handleSaveAlert(targetFilters = filters) {
    setAlertAuthPrompt(false);
    if (!user?.uid) {
      setAlertAuthPrompt(true);
      return;
    }
    setSavingAlert(true);
    try {
      await saveGigAlert({ userId: user.uid, filters: targetFilters });
      setAlertToast("Alert saved! We'll notify you for matching gigs.");
    } catch (err) {
      setAlertToast(err.message || 'Could not save gig alert.');
    } finally {
      setSavingAlert(false);
    }
  }

  const isOfflineOrLocationFiltered =
    !filters.onlineOnly &&
    (filters.workMode === 'offline' ||
      filters.state !== 'All' ||
      filters.city !== 'All');

  return (
    <PageShell>
      <div className="stack-lg">
        <h1>Browse gigs</h1>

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

        {!onboardingDismissed && (
          <div
            className="onboarding-strip"
            role="region"
            aria-label="How Niva works"
          >
            <div className="onboarding-strip__steps text-small">
              <span>1. Pick a flexible gig</span>
              <span aria-hidden="true" className="text-muted">→</span>
              <span>2. Chat &amp; agree on UPI or cash</span>
              <span aria-hidden="true" className="text-muted">→</span>
              <span>3. Get paid directly</span>
            </div>
            <button
              type="button"
              className="onboarding-strip__close"
              onClick={dismissOnboarding}
              aria-label="Dismiss onboarding strip"
              title="Dismiss"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        )}

        <FilterBar
          search={filters.search}
          onSearchChange={(search) => setFilters((prev) => ({ ...prev, search }))}
          onlineOnly={filters.onlineOnly}
          onToggleOnlineOnly={handleToggleOnlineOnly}
          onOpenDrawer={() => setDrawerOpen(true)}
          activeDrawerCount={activeDrawerCount}
          showNotifyMe={showNotifyMe}
          onNotifyMe={() => handleSaveAlert(filters)}
          savingAlert={savingAlert}
        />

        {alertAuthPrompt && (
          <div className="notice notice--info row-between" role="status">
            <span className="text-small">Please log in to save gig alerts.</span>
            <Link to="/login" className="niva-btn niva-btn--primary niva-btn--sm">
              Log in
            </Link>
          </div>
        )}

        {error && <div className="notice notice--error">{error}</div>}

        {loading ? (
          <BrowseSkeletonGrid />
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

      {alertToast && (
        <div className="feedback-toast feedback-toast--above-nav" role="status">
          {alertToast}
        </div>
      )}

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
        onNotifyMe={(draftFilters) => handleSaveAlert(draftFilters)}
        savingAlert={savingAlert}
      />
    </PageShell>
  );
}
