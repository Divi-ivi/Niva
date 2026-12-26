import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { StickyCta } from '../components/layout/StickyCta';
import { AttachmentField } from '../components/ui/AttachmentField';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { useAuth } from '../context/AuthContext';
import { createTask } from '../services/taskService';
import {
  CATEGORIES,
  CATEGORY_DEFAULT_RISK,
  INDIA_STATES_CITIES,
  PAY_TYPES,
  RISK_LEVELS,
  STATES,
  TASK_MODES,
} from '../utils/constants';
import { formatRiskLabel } from '../utils/format';
import {
  deriveTaskRisk,
  inferStateFromCity,
  isDateDueToday,
  requiresLocationForWorkMode,
  validateTaskForm,
} from '../utils/validators';

export function PostTask() {
  const { profile } = useAuth();
  const navigate = useNavigate();

  const initialCity = profile?.city || '';
  const initialState = inferStateFromCity(initialCity);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [date, setDate] = useState('');
  const [workMode, setWorkMode] = useState('online');
  const [state, setState] = useState(initialState);
  const [city, setCity] = useState(initialCity);
  const [customCity, setCustomCity] = useState('');
  const [workLocation, setWorkLocation] = useState('');
  const [pay, setPay] = useState('');
  const [payType, setPayType] = useState('fixed');
  const [hasCookingBakingOrElectrical, setHasCookingBakingOrElectrical] = useState(false);
  const [hasPhysicalOrPossiblyHarmful, setHasPhysicalOrPossiblyHarmful] = useState(false);
  const [urgent, setUrgent] = useState(false);
  const [noExperienceNeeded, setNoExperienceNeeded] = useState(false);
  const [attachmentFiles, setAttachmentFiles] = useState([]);

  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);

  const needsLocation = requiresLocationForWorkMode(workMode);
  const availableCities = state ? INDIA_STATES_CITIES[state] || [] : [];
  const isCustomCityMode = state === 'Other' || city === 'Other';
  const resolvedCity = isCustomCityMode ? customCity.trim() : city;

  function handleCategoryChange(nextCat) {
    setCategory(nextCat);
    const defaultRisk = CATEGORY_DEFAULT_RISK[nextCat] || RISK_LEVELS.NON_HARM;
    setHasCookingBakingOrElectrical(defaultRisk === RISK_LEVELS.HARMFUL);
    setHasPhysicalOrPossiblyHarmful(defaultRisk === RISK_LEVELS.POSSIBLY_HARMFUL);
  }

  function handleWorkModeChange(nextMode) {
    setWorkMode(nextMode);
    if (!requiresLocationForWorkMode(nextMode)) {
      setState('');
      setCity('');
      setCustomCity('');
      setWorkLocation('');
      setErrors((prev) => {
        const next = { ...prev };
        delete next.state;
        delete next.city;
        delete next.workLocation;
        return next;
      });
    }
  }

  function handleStateChange(nextState) {
    setState(nextState);
    setCity('');
    setCustomCity('');
    setErrors((prev) => {
      const next = { ...prev };
      delete next.state;
      delete next.city;
      return next;
    });
  }

  const derivedRisk = deriveTaskRisk({
    hasCookingBakingOrElectrical,
    hasPhysicalOrPossiblyHarmful,
  });

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError('');

    const payload = {
      title,
      description,
      category,
      date,
      workMode,
      mode: workMode === 'online' ? 'online' : 'offline',
      state: needsLocation ? state : '',
      city: needsLocation ? resolvedCity : '',
      workLocation: needsLocation ? workLocation : '',
      pay,
      payType,
      riskLevel: derivedRisk,
      urgent,
      dueToday: urgent || isDateDueToday(date),
      noExperienceNeeded,
      hasCookingBakingOrElectrical,
      hasPhysicalOrPossiblyHarmful,
      attachmentFiles,
    };

    const check = validateTaskForm(payload);
    setErrors(check.errors);
    if (!check.valid) return;

    setLoading(true);
    try {
      await createTask(profile, payload);
      navigate('/my-tasks');
    } catch (err) {
      setSubmitError(err.message || 'Could not post gig.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <PageShell hasStickyCta>
      <div className="page-narrow stack-md">
        <div className="stack-sm" style={{ gap: '4px' }}>
          <h1>Post a gig</h1>
          <p className="text-muted">
            Describe the task clearly so the right helper can apply.
          </p>
        </div>

        <form id="post-task-form" className="stack-md" onSubmit={handleSubmit} noValidate>
          {/* Section 1: What */}
          <Card large className="stack-md">
            <h2>What</h2>
            <Input
              id="task-title"
              label="Gig title"
              placeholder="e.g. Design 3 Canva menu cards for weekend pop-up"
              maxLength={90}
              value={title}
              error={errors.title}
              onChange={(e) => setTitle(e.target.value)}
            />

            <Input
              id="task-desc"
              as="textarea"
              label="Description"
              placeholder="Share what needs to be done, tools required, and expected timing…"
              maxLength={800}
              value={description}
              error={errors.description}
              onChange={(e) => setDescription(e.target.value)}
            />

            <Input
              id="task-category"
              as="select"
              label="Category"
              value={category}
              error={errors.category}
              onChange={(e) => handleCategoryChange(e.target.value)}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Input>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={noExperienceNeeded}
                onChange={(e) => setNoExperienceNeeded(e.target.checked)}
              />
              <span>
                <strong>No experience needed</strong> (optional) —
                Beginner-friendly gig with no prior experience required.
              </span>
            </label>

            <AttachmentField
              id="task-attachments"
              label="Attach reference photos or files (optional)"
              files={attachmentFiles}
              onChange={setAttachmentFiles}
            />
          </Card>

          {/* Section 2: When and where */}
          <Card large className="stack-md">
            <h2>When and where</h2>
            <Input
              id="task-date"
              type="date"
              label="Preferred gig date"
              value={date}
              error={errors.date}
              onChange={(e) => setDate(e.target.value)}
            />

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={urgent}
                onChange={(e) => setUrgent(e.target.checked)}
              />
              <span>
                <strong>Urgent / needed today</strong> (optional) — Show under
                Urgent / Today quick filters.
              </span>
            </label>

            <div className="niva-field">
              <span className="niva-label">Work mode</span>
              <div className="segmented" role="group" aria-label="Work mode">
                {TASK_MODES.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    aria-pressed={workMode === m.value}
                    className={`segmented__btn ${
                      workMode === m.value ? 'segmented__btn--active' : ''
                    }`}
                    onClick={() => handleWorkModeChange(m.value)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <span className="text-muted">
                {workMode === 'either'
                  ? 'Either: Can be done over a call or in person (add your location for helpers who prefer in-person).'
                  : workMode === 'offline'
                  ? 'Offline: Helpers meet in person at the location area you specify.'
                  : 'Online: Done remotely from home—no physical location needed.'}
              </span>
            </div>

            {needsLocation && (
              <div className="stack-md">
                <Input
                  id="task-state"
                  as="select"
                  label="State"
                  required
                  value={state}
                  error={errors.state}
                  onChange={(e) => handleStateChange(e.target.value)}
                >
                  <option value="">Select state</option>
                  {STATES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </Input>

                {state !== 'Other' && (
                  <Input
                    id="task-city"
                    as="select"
                    label="City"
                    required
                    disabled={!state}
                    value={city}
                    error={!isCustomCityMode ? errors.city : ''}
                    onChange={(e) => setCity(e.target.value)}
                  >
                    <option value="">
                      {state ? 'Select city' : 'Choose a state first'}
                    </option>
                    {availableCities.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    {state && <option value="Other">Other city</option>}
                  </Input>
                )}

                {isCustomCityMode && (
                  <Input
                    id="task-custom-city"
                    label={state === 'Other' ? 'City' : 'Enter city name'}
                    required
                    placeholder="e.g. Udaipur"
                    value={customCity}
                    error={errors.city}
                    onChange={(e) => setCustomCity(e.target.value)}
                  />
                )}

                <Input
                  id="task-work-location"
                  label="Work location (area / landmark)"
                  required
                  placeholder="e.g. Talwandi, near City Mall"
                  hint="Share neighborhood or landmark details only—keep exact street addresses private until you accept a helper."
                  maxLength={120}
                  value={workLocation}
                  error={errors.workLocation}
                  onChange={(e) => setWorkLocation(e.target.value)}
                />
              </div>
            )}
          </Card>

          {/* Section 3: Pay */}
          <Card large className="stack-md">
            <h2>Pay</h2>
            <Input
              id="task-pay"
              type="number"
              min="50"
              step="50"
              label="Amount (INR ₹)"
              placeholder="e.g. 500"
              value={pay}
              error={errors.pay}
              onChange={(e) => setPay(e.target.value)}
            />

            <div className="niva-field">
              <span className="niva-label">Pay type</span>
              <div className="segmented">
                {PAY_TYPES.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    className={`segmented__btn ${
                      payType === p.value ? 'segmented__btn--active' : ''
                    }`}
                    onClick={() => setPayType(p.value)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-muted">
              Pay is displayed for clarity and marked as paid (simulated) in this MVP.
            </p>
          </Card>

          {/* Section 4: Safety */}
          <Card large className="stack-sm">
            <div className="row-between" style={{ flexWrap: 'wrap' }}>
              <h2>Safety</h2>
              <Badge
                variant={
                  derivedRisk === RISK_LEVELS.NON_HARM
                    ? 'minor'
                    : derivedRisk === RISK_LEVELS.POSSIBLY_HARMFUL
                    ? 'pending'
                    : 'city'
                }
              >
                {formatRiskLabel(derivedRisk)}
              </Badge>
            </div>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={hasCookingBakingOrElectrical}
                onChange={(e) => setHasCookingBakingOrElectrical(e.target.checked)}
              />
              <span>
                <strong>Involves cooking, baking/heat, or electrical tools</strong> —
                Strictly 18+ only (blocked for ages 12–14 and 15–17).
              </span>
            </label>

            {!hasCookingBakingOrElectrical && (
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={hasPhysicalOrPossiblyHarmful}
                  onChange={(e) => setHasPhysicalOrPossiblyHarmful(e.target.checked)}
                />
                <span>
                  <strong>Possibly harmful / physical effort</strong> — E.g., outdoor
                  errands, cleaning, or wall painting (15–17 with guidance; blocked for
                  ages 12–14).
                </span>
              </label>
            )}

            <p className="text-muted">
              Ages 12–14 only see non-harm gigs and always receive guardian guidance.
            </p>
          </Card>

          {submitError && (
            <div className="notice notice--error" role="alert">
              {submitError}
            </div>
          )}

          <StickyCta withBottomNav>
            <Button
              type="submit"
              form="post-task-form"
              variant="primary"
              fullWidth
              loading={loading}
            >
              Post gig
            </Button>
          </StickyCta>
        </form>
      </div>
    </PageShell>
  );
}
