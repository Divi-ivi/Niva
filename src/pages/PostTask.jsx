import { ArrowLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { StickyCta } from '../components/layout/StickyCta';
import { RestrictedAppealBanner } from '../components/safety/RestrictedAppealBanner';
import { AttachmentField, AttachmentList } from '../components/ui/AttachmentField';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { useAuth } from '../context/AuthContext';
import { createTask, getTaskById, updateTask } from '../services/taskService';
import {
  CATEGORIES,
  CATEGORY_DEFAULT_RISK,
  HANDOFF_TYPES,
  INDIA_STATES_CITIES,
  PAY_TYPES,
  PAYMENT_MODES,
  RISK_LEVELS,
  STATES,
  TASK_MODES,
} from '../utils/constants';
import { formatRiskLabel } from '../utils/format';
import {
  deriveTaskRisk,
  inferStateFromCity,
  isDateDueToday,
  normalizeDateToYmd,
  taskNeedsLocation,
  validateTaskForm,
} from '../utils/validators';

export function PostTask() {
  const { id: editTaskId } = useParams();
  const [searchParams] = useSearchParams();
  const duplicateTaskId = searchParams.get('duplicate') || '';
  const inviteWorkerParam = searchParams.get('invite') || '';
  const isEditMode = Boolean(editTaskId);
  const isDuplicateMode = !isEditMode && Boolean(duplicateTaskId);
  const sourceTaskId = editTaskId || duplicateTaskId;

  const { profile, savedWorkers } = useAuth();
  const navigate = useNavigate();

  const initialCity = profile?.city || '';
  const initialState = inferStateFromCity(initialCity);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [date, setDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [invitedWorkerId, setInvitedWorkerId] = useState(inviteWorkerParam);
  const [workMode, setWorkMode] = useState('online');
  const [hasPhysicalHandoff, setHasPhysicalHandoff] = useState(false);
  const [handoffType, setHandoffType] = useState('pickup');
  const [state, setState] = useState(initialState);
  const [city, setCity] = useState(initialCity);
  const [customCity, setCustomCity] = useState('');
  const [workLocation, setWorkLocation] = useState('');
  const [exactAddress, setExactAddress] = useState('');
  const [pay, setPay] = useState('');
  const [payType, setPayType] = useState('fixed');
  const [paymentMode, setPaymentMode] = useState(PAYMENT_MODES[0].value);
  const [hasCookingBakingOrElectrical, setHasCookingBakingOrElectrical] = useState(false);
  const [hasPhysicalOrPossiblyHarmful, setHasPhysicalOrPossiblyHarmful] = useState(false);
  const [urgent, setUrgent] = useState(false);
  const [noExperienceNeeded, setNoExperienceNeeded] = useState(false);
  const [existingAttachments, setExistingAttachments] = useState([]);
  const [attachmentFiles, setAttachmentFiles] = useState([]);

  const [loadingInitial, setLoadingInitial] = useState(Boolean(sourceTaskId));
  const [loadError, setLoadError] = useState('');
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadSourceTask() {
      if (!sourceTaskId || !profile) {
        if (active) setLoadingInitial(false);
        return;
      }

      setLoadingInitial(true);
      setLoadError('');
      try {
        const fetched = await getTaskById(sourceTaskId, profile);
        if (!active) return;

        if (!fetched || fetched.blocked || fetched.restrictedMinor) {
          setLoadError('Gig could not be loaded.');
          return;
        }
        if (fetched.posterId !== profile.uid) {
          setLoadError('Only the gig poster can edit or duplicate this gig.');
          return;
        }

        const mode = fetched.workMode || (fetched.mode === 'offline' ? 'offline' : 'online');
        const physicalHandoff = Boolean(fetched.hasPhysicalHandoff);
        const needsLoc = taskNeedsLocation(mode, physicalHandoff);
        const rawState = (fetched.state || '').trim() || inferStateFromCity(fetched.city);
        const rawCity = (fetched.city || '').trim();
        const knownStateCities = rawState ? INDIA_STATES_CITIES[rawState] || [] : [];

        setTitle(fetched.title || '');
        setDescription(fetched.description || '');
        setCategory(fetched.category || CATEGORIES[0]);

        const sourceDateYmd = normalizeDateToYmd(fetched.date);
        const sourceDueYmd = normalizeDateToYmd(fetched.dueDate);
        const todayYmd = normalizeDateToYmd(new Date());
        if (isDuplicateMode) {
          setDate(sourceDateYmd && sourceDateYmd >= todayYmd ? sourceDateYmd : todayYmd);
          setDueDate(
            sourceDueYmd && sourceDueYmd >= todayYmd ? sourceDueYmd : ''
          );
        } else {
          setDate(sourceDateYmd || fetched.date || '');
          setDueDate(sourceDueYmd || '');
        }

        setWorkMode(mode);
        setHasPhysicalHandoff(physicalHandoff);
        setHandoffType(
          HANDOFF_TYPES.some((h) => h.value === fetched.handoffType)
            ? fetched.handoffType
            : 'pickup'
        );
        if (needsLoc) {
          if (rawState && knownStateCities.includes(rawCity)) {
            setState(rawState);
            setCity(rawCity);
            setCustomCity('');
          } else if (rawCity) {
            setState(rawState && rawState !== 'Other' ? rawState : 'Other');
            setCity(rawState && rawState !== 'Other' ? 'Other' : '');
            setCustomCity(rawCity);
          } else {
            setState(rawState || '');
            setCity('');
            setCustomCity('');
          }
          setWorkLocation(fetched.workLocation || '');
          setExactAddress(fetched.exactAddress || '');
        } else {
          setState('');
          setCity('');
          setCustomCity('');
          setWorkLocation('');
          setExactAddress('');
        }

        setPay(fetched.pay !== undefined && fetched.pay !== null ? String(fetched.pay) : '');
        setPayType(fetched.payType || 'fixed');
        setPaymentMode(fetched.paymentMode || PAYMENT_MODES[0].value);

        const risk = fetched.riskLevel || RISK_LEVELS.NON_HARM;
        setHasCookingBakingOrElectrical(risk === RISK_LEVELS.HARMFUL);
        setHasPhysicalOrPossiblyHarmful(risk === RISK_LEVELS.POSSIBLY_HARMFUL);
        setUrgent(Boolean(fetched.urgent));
        setNoExperienceNeeded(
          typeof fetched.noExperienceNeeded === 'boolean'
            ? fetched.noExperienceNeeded
            : Boolean(fetched.noExperienceRequired)
        );
        setExistingAttachments(
          isEditMode && Array.isArray(fetched.attachments)
            ? fetched.attachments
            : []
        );
      } catch (err) {
        if (active) setLoadError(err.message || 'Could not load gig details.');
      } finally {
        if (active) setLoadingInitial(false);
      }
    }
    loadSourceTask();
    return () => {
      active = false;
    };
  }, [sourceTaskId, profile, isEditMode, isDuplicateMode]);

  const needsLocation = taskNeedsLocation(workMode, hasPhysicalHandoff);
  const availableCities = state ? INDIA_STATES_CITIES[state] || [] : [];
  const isCustomCityMode = state === 'Other' || city === 'Other';
  const resolvedCity = isCustomCityMode ? customCity.trim() : city;

  function handleCategoryChange(nextCat) {
    setCategory(nextCat);
    const defaultRisk = CATEGORY_DEFAULT_RISK[nextCat] || RISK_LEVELS.NON_HARM;
    setHasCookingBakingOrElectrical(defaultRisk === RISK_LEVELS.HARMFUL);
    setHasPhysicalOrPossiblyHarmful(defaultRisk === RISK_LEVELS.POSSIBLY_HARMFUL);
  }

  function clearLocationFields() {
    setState('');
    setCity('');
    setCustomCity('');
    setWorkLocation('');
    setExactAddress('');
    setErrors((prev) => {
      const next = { ...prev };
      delete next.state;
      delete next.city;
      delete next.workLocation;
      return next;
    });
  }

  function handleWorkModeChange(nextMode) {
    setWorkMode(nextMode);
    if (!taskNeedsLocation(nextMode, hasPhysicalHandoff)) {
      clearLocationFields();
    }
  }

  function handlePhysicalHandoffChange(checked) {
    setHasPhysicalHandoff(checked);
    if (!taskNeedsLocation(workMode, checked)) {
      clearLocationFields();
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
      dueDate,
      workMode,
      mode: workMode === 'online' ? 'online' : 'offline',
      hasPhysicalHandoff,
      handoffType: hasPhysicalHandoff ? handoffType : '',
      state: needsLocation ? state : '',
      city: needsLocation ? resolvedCity : '',
      workLocation: needsLocation ? workLocation : '',
      exactAddress: needsLocation ? exactAddress : '',
      pay,
      payType,
      paymentMode,
      riskLevel: derivedRisk,
      urgent,
      dueToday: urgent || isDateDueToday(date),
      noExperienceNeeded,
      hasCookingBakingOrElectrical,
      hasPhysicalOrPossiblyHarmful,
      invitedWorkerId: !isEditMode ? invitedWorkerId : '',
      attachments: isEditMode ? existingAttachments : [],
      attachmentFiles,
    };

    const check = validateTaskForm(payload);
    setErrors(check.errors);
    if (!check.valid) return;

    setLoading(true);
    try {
      if (isEditMode) {
        await updateTask(profile, editTaskId, payload);
      } else {
        await createTask(profile, payload);
      }
      navigate('/my-tasks');
    } catch (err) {
      setSubmitError(
        err.message || (isEditMode ? 'Could not save changes.' : 'Could not post gig.')
      );
    } finally {
      setLoading(false);
    }
  }

  const pageHeading = isEditMode
    ? 'Edit gig'
    : isDuplicateMode
    ? 'Duplicate gig'
    : 'Post a gig';

  const pageSubtitle = isEditMode
    ? 'Update details for this gig—changes save straight to your listing.'
    : isDuplicateMode
    ? 'Review or adjust the pre-filled details to repost as a fresh open gig.'
    : 'Describe the task clearly so the right helper can apply.';

  return (
    <PageShell hasStickyCta={!loadingInitial && !loadError}>
      <div className="page-narrow stack-md">
        {(isEditMode || isDuplicateMode) && (
          <div>
            <Link to="/my-tasks" className="niva-btn niva-btn--ghost niva-btn--sm">
              <ArrowLeft size={20} strokeWidth={2} />
              <span>Back to My Posted Gigs</span>
            </Link>
          </div>
        )}

        <div className="stack-sm" style={{ gap: '4px' }}>
          <h1>{pageHeading}</h1>
          <p className="text-muted">{pageSubtitle}</p>
        </div>

        <RestrictedAppealBanner />

        {loadingInitial ? (
          <Card large>
            <p className="text-muted">Loading gig details…</p>
          </Card>
        ) : loadError ? (
          <Card large className="stack-md">
            <div className="notice notice--error">{loadError}</div>
            <Link to="/my-tasks" className="niva-btn niva-btn--outline">
              Return to My Posted Gigs
            </Link>
          </Card>
        ) : (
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

              {existingAttachments.length > 0 && (
                <div className="stack-sm">
                  <span className="niva-label">Current attachments</span>
                  <AttachmentList attachments={existingAttachments} />
                </div>
              )}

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

              <Input
                id="task-due-date"
                type="date"
                label="Completion deadline / due date (optional)"
                hint="Displays Due today / Overdue reminder nudges once an applicant is accepted."
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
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
                    : hasPhysicalHandoff
                    ? 'Online / From Home: Work is done at home, with local pickup or delivery in the area below.'
                    : 'Online: Done remotely from home—no physical location needed.'}
                </span>
              </div>

              <div className="stack-sm">
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={hasPhysicalHandoff}
                    onChange={(e) => handlePhysicalHandoffChange(e.target.checked)}
                  />
                  <span>
                    <strong>Involves a physical item (pickup or delivery)</strong>
                    <span className="text-muted" style={{ display: 'block' }}>
                      Ideal for posters, crafts, baking, or tailoring made at home and handed off locally.
                    </span>
                  </span>
                </label>

                {hasPhysicalHandoff && (
                  <div className="niva-field">
                    <span className="niva-label">Pickup / delivery option</span>
                    <div
                      className="segmented"
                      role="group"
                      aria-label="Pickup or delivery option"
                    >
                      {HANDOFF_TYPES.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          aria-pressed={handoffType === opt.value}
                          className={`segmented__btn ${
                            handoffType === opt.value ? 'segmented__btn--active' : ''
                          }`}
                          onClick={() => setHandoffType(opt.value)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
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
                    label="Work location (general neighborhood / area)"
                    required
                    placeholder="e.g. Talwandi, near City Mall"
                    hint="Visible publicly on Browse and Gig Detail so workers know the general neighborhood."
                    maxLength={120}
                    value={workLocation}
                    error={errors.workLocation}
                    onChange={(e) => setWorkLocation(e.target.value)}
                  />

                  <Input
                    id="task-exact-address"
                    label="Exact address / meeting point (private, optional)"
                    placeholder="e.g. House 42, Sector 3, Talwandi (revealed only after acceptance)"
                    hint="Kept private in Firestore and shown only to you and the applicant you accept."
                    maxLength={200}
                    value={exactAddress}
                    onChange={(e) => setExactAddress(e.target.value)}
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

              <div className="niva-field">
                <span className="niva-label">Payment mode (optional)</span>
                <div className="segmented" role="group" aria-label="Payment mode">
                  {PAYMENT_MODES.map((pm) => (
                    <button
                      key={pm.value}
                      type="button"
                      aria-pressed={paymentMode === pm.value}
                      className={`segmented__btn ${
                        paymentMode === pm.value ? 'segmented__btn--active' : ''
                      }`}
                      onClick={() => setPaymentMode(pm.value)}
                    >
                      {pm.label}
                    </button>
                  ))}
                </div>
              </div>

              <p className="text-muted">
                Pay helpers directly via UPI or Cash after accepting their application.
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

            {!isEditMode && (savedWorkers.length > 0 || invitedWorkerId) && (
              <Card large className="stack-sm">
                <Input
                  id="task-invite-worker"
                  as="select"
                  label="Invite a saved worker (optional)"
                  hint="Sends a real-time direct invite alert so your preferred helper sees this gig right away."
                  value={invitedWorkerId}
                  onChange={(e) => setInvitedWorkerId(e.target.value)}
                >
                  <option value="">Open to all Niva members (no direct invite)</option>
                  {savedWorkers.map((w) => (
                    <option key={w.uid} value={w.uid}>
                      {w.name}
                    </option>
                  ))}
                  {invitedWorkerId &&
                    !savedWorkers.some((w) => w.uid === invitedWorkerId) && (
                      <option value={invitedWorkerId}>Selected helper</option>
                    )}
                </Input>
              </Card>
            )}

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
                disabled={Boolean(profile?.restricted)}
              >
                {isEditMode ? 'Save changes' : 'Post gig'}
              </Button>
            </StickyCta>
          </form>
        )}
      </div>
    </PageShell>
  );
}
