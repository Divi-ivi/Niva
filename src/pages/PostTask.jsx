import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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
  INDIA_STATES_CITIES,
  STATES,
  getCitiesForState,
} from '../data/locations';
import {
  CATEGORIES,
  CATEGORY_DEFAULT_RISK,
  HANDOFF_TYPES,
  PAY_TYPES,
  PAYMENT_MODES,
  RISK_LEVELS,
  TASK_MODES,
} from '../utils/constants';
import { formatRiskLabel } from '../utils/format';
import {
  deriveTaskRisk,
  inferStateFromCity,
  isDateDueToday,
  isTaskExpired,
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
  const [paymentMode, setPaymentMode] = useState('upi');
  const [offerAdvance, setOfferAdvance] = useState(false);
  const [advancePercent, setAdvancePercent] = useState('50');
  const [hasCookingBakingOrElectrical, setHasCookingBakingOrElectrical] = useState(false);
  const [hasPhysicalOrPossiblyHarmful, setHasPhysicalOrPossiblyHarmful] = useState(false);
  const [urgent, setUrgent] = useState(false);
  const [noExperienceNeeded, setNoExperienceNeeded] = useState(false);
  const [existingAttachments, setExistingAttachments] = useState([]);
  const [attachmentFiles, setAttachmentFiles] = useState([]);

  const [loadingInitial, setLoadingInitial] = useState(Boolean(sourceTaskId));
  const [needsFreshDatePrompt, setNeedsFreshDatePrompt] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);
  const submitLockRef = useRef(false);
  const dateInputRef = useRef(null);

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
        const sourceIsPastOrExpired = Boolean(
          (sourceDateYmd && sourceDateYmd < todayYmd) ||
            (sourceDueYmd && sourceDueYmd < todayYmd) ||
            isTaskExpired(fetched)
        );
        if (isDuplicateMode) {
          if (sourceIsPastOrExpired) {
            setDate('');
            setDueDate('');
            setNeedsFreshDatePrompt(true);
          } else {
            setDate(
              sourceDateYmd && sourceDateYmd >= todayYmd ? sourceDateYmd : todayYmd
            );
            setDueDate(
              sourceDueYmd && sourceDueYmd >= todayYmd ? sourceDueYmd : ''
            );
            setNeedsFreshDatePrompt(false);
          }
        } else {
          setDate(sourceDateYmd || fetched.date || '');
          setDueDate(sourceDueYmd || '');
          setNeedsFreshDatePrompt(false);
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
        const rawMode = fetched.paymentMode || 'upi';
        if (rawMode === 'cash') {
          setPaymentMode('cash');
          setOfferAdvance(false);
          setAdvancePercent('50');
        } else if (['advance_50', '50_advance'].includes(rawMode)) {
          setPaymentMode('upi');
          setOfferAdvance(true);
          setAdvancePercent(String(fetched.advancePercent || 50));
        } else {
          setPaymentMode('upi');
          const adv = Number(fetched.advancePercent);
          if (!Number.isNaN(adv) && adv >= 1 && adv <= 100) {
            setOfferAdvance(true);
            setAdvancePercent(String(adv));
          } else {
            setOfferAdvance(false);
            setAdvancePercent('50');
          }
        }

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

  useEffect(() => {
    if (!loadingInitial && needsFreshDatePrompt && dateInputRef.current) {
      dateInputRef.current.focus?.();
    }
  }, [loadingInitial, needsFreshDatePrompt]);

  const needsLocation = taskNeedsLocation(workMode, hasPhysicalHandoff);
  const availableCities = getCitiesForState(state);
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
    const validCities = getCitiesForState(nextState);
    setState(nextState);
    if (city !== 'Other' && !validCities.includes(city)) {
      setCity('');
      setCustomCity('');
    }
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
    if (loading || submitLockRef.current) return;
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
      offerAdvance: paymentMode === 'upi' && offerAdvance,
      advancePercent:
        paymentMode === 'upi' && offerAdvance ? Number(advancePercent) : null,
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
    if (paymentMode === 'upi' && offerAdvance) {
      const adv = Number(advancePercent);
      if (!advancePercent || Number.isNaN(adv) || adv < 1 || adv > 100) {
        check.errors.advancePercent = 'Enter an advance % between 1 and 100.';
        check.valid = false;
      }
    }
    setErrors(check.errors);
    if (!check.valid) return;

    submitLockRef.current = true;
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
      submitLockRef.current = false;
      setLoading(false);
    }
  }

  const pageHeading = isEditMode
    ? 'Edit gig'
    : isDuplicateMode
    ? 'Duplicate gig'
    : 'Post a gig';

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

        <h1>{pageHeading}</h1>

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
                label="Title"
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

              <div className="form-grid-2 form-grid-2--start">
                <div className="stack-sm">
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
                      <strong>No experience needed</strong>
                    </span>
                  </label>
                </div>

                <AttachmentField
                  id="task-attachments"
                  label="Reference photos"
                  files={attachmentFiles}
                  onChange={setAttachmentFiles}
                />
              </div>

              {existingAttachments.length > 0 && (
                <div className="stack-sm">
                  <span className="niva-label">Current attachments</span>
                  <AttachmentList attachments={existingAttachments} />
                </div>
              )}
            </Card>

            {/* Section 2: When and where */}
            <Card large className="stack-md">
              <h2>When and where</h2>
              <div className="form-grid-2--dates">
                <Input
                  id="task-date"
                  type="date"
                  label="Date"
                  inputRef={dateInputRef}
                  className={
                    needsFreshDatePrompt && !date ? 'repost-date-highlight' : ''
                  }
                  hint={
                    needsFreshDatePrompt && !date ? 'Pick a new date to repost' : ''
                  }
                  value={date}
                  error={errors.date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    if (e.target.value) setNeedsFreshDatePrompt(false);
                  }}
                />

                <Input
                  id="task-due-date"
                  type="date"
                  label="Due date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </div>

              <div className="niva-field">
                <span className="niva-label">Work mode</span>
                <div className="toggle-group" role="group" aria-label="Work mode">
                  {TASK_MODES.map((m) => (
                    <button
                      key={m.value}
                      type="button"
                      aria-pressed={workMode === m.value}
                      className={`toggle-btn ${
                        workMode === m.value ? 'toggle-btn--active' : ''
                      }`}
                      onClick={() => handleWorkModeChange(m.value)}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-toggles">
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={urgent}
                    onChange={(e) => setUrgent(e.target.checked)}
                  />
                  <span>
                    <strong>Urgent today</strong>
                  </span>
                </label>

                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={hasPhysicalHandoff}
                    onChange={(e) => handlePhysicalHandoffChange(e.target.checked)}
                  />
                  <span>
                    <strong>Includes pickup or delivery</strong>
                  </span>
                </label>
              </div>

              {hasPhysicalHandoff && (
                <div className="niva-field">
                  <span className="niva-label">Physical handoff</span>
                  <div
                    className="toggle-group"
                    role="group"
                    aria-label="Pickup or delivery option"
                  >
                    {HANDOFF_TYPES.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={handoffType === opt.value}
                        className={`toggle-btn ${
                          handoffType === opt.value ? 'toggle-btn--active' : ''
                        }`}
                        onClick={() => setHandoffType(opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {needsLocation && (
                <div className="stack-md">
                  <div className="form-grid-2">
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
                      {state && !STATES.includes(state) && (
                        <option value={state}>{state}</option>
                      )}
                    </Input>

                    {state !== 'Other' ? (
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
                        {state && <option value="Other">Other</option>}
                      </Input>
                    ) : (
                      <Input
                        id="task-custom-city"
                        label="City"
                        required
                        placeholder="e.g. Udaipur"
                        value={customCity}
                        error={errors.city}
                        onChange={(e) => setCustomCity(e.target.value)}
                      />
                    )}
                  </div>

                  {state !== 'Other' && city === 'Other' && (
                    <Input
                      id="task-custom-city"
                      label="Enter city name"
                      required
                      placeholder="e.g. Udaipur"
                      value={customCity}
                      error={errors.city}
                      onChange={(e) => setCustomCity(e.target.value)}
                    />
                  )}

                  <div className="form-grid-2">
                    <Input
                      id="task-work-location"
                      label="Area"
                      required
                      placeholder="e.g. Talwandi, Kota"
                      maxLength={120}
                      value={workLocation}
                      error={errors.workLocation}
                      onChange={(e) => setWorkLocation(e.target.value)}
                    />

                    <Input
                      id="task-exact-address"
                      label="Exact address (shared after acceptance)"
                      placeholder="e.g. House 42, Sector 3"
                      maxLength={200}
                      value={exactAddress}
                      onChange={(e) => setExactAddress(e.target.value)}
                    />
                  </div>
                </div>
              )}
            </Card>

            {/* Section 3: Pay */}
            <Card large className="stack-md">
              <h2>Pay</h2>
              <div className="form-grid-3">
                <Input
                  id="task-pay"
                  type="number"
                  min="50"
                  step="50"
                  label="Amount (₹)"
                  placeholder="e.g. 500"
                  value={pay}
                  error={errors.pay}
                  onChange={(e) => setPay(e.target.value)}
                />

                <div className="niva-field">
                  <span className="niva-label">Pay type</span>
                  <div className="toggle-group" role="group" aria-label="Pay type">
                    {PAY_TYPES.map((p) => (
                      <button
                        key={p.value}
                        type="button"
                        aria-pressed={payType === p.value}
                        className={`toggle-btn ${
                          payType === p.value ? 'toggle-btn--active' : ''
                        }`}
                        onClick={() => setPayType(p.value)}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="niva-field">
                  <span className="niva-label">Payment mode</span>
                  <div className="toggle-group" role="group" aria-label="Payment mode">
                    {PAYMENT_MODES.map((pm) => (
                      <button
                        key={pm.value}
                        type="button"
                        aria-pressed={paymentMode === pm.value}
                        className={`toggle-btn ${
                          paymentMode === pm.value ? 'toggle-btn--active' : ''
                        }`}
                        onClick={() => {
                          setPaymentMode(pm.value);
                          if (pm.value !== 'upi') {
                            setOfferAdvance(false);
                            setErrors((prev) => {
                              const next = { ...prev };
                              delete next.advancePercent;
                              return next;
                            });
                          }
                        }}
                      >
                        {pm.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {paymentMode === 'upi' && (
                <div className="stack-sm">
                  <div className="advance-row">
                    <label className="checkbox-row">
                      <input
                        type="checkbox"
                        checked={offerAdvance}
                        onChange={(e) => {
                          setOfferAdvance(e.target.checked);
                          if (!e.target.checked) {
                            setErrors((prev) => {
                              const next = { ...prev };
                              delete next.advancePercent;
                              return next;
                            });
                          } else if (!advancePercent) {
                            setAdvancePercent('50');
                          }
                        }}
                      />
                      <span>
                        <strong>Offer advance payment</strong>
                      </span>
                    </label>

                    {offerAdvance && (
                      <div className="advance-input-wrap">
                        <label
                          className="niva-label"
                          htmlFor="task-advance-percent"
                          style={{ margin: 0 }}
                        >
                          Advance %
                        </label>
                        <input
                          id="task-advance-percent"
                          type="number"
                          min="1"
                          max="100"
                          placeholder="e.g. 50"
                          className={`niva-input advance-input ${
                            errors.advancePercent ? 'niva-input--error' : ''
                          }`}
                          value={advancePercent}
                          onChange={(e) => setAdvancePercent(e.target.value)}
                        />
                        {Number(pay) > 0 &&
                          Number(advancePercent) >= 1 &&
                          Number(advancePercent) <= 100 && (
                            <span className="text-small text-muted">
                              ₹{Math.round((Number(pay) * Number(advancePercent)) / 100)}{' '}
                              advance
                            </span>
                          )}
                      </div>
                    )}
                  </div>
                  {errors.advancePercent && (
                    <span className="niva-error-msg" role="alert">
                      {errors.advancePercent}
                    </span>
                  )}
                </div>
              )}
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
                  <strong>Cooking, baking, or electrical</strong> (18+ only)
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
                    <strong>Physical effort</strong> (15+ with guidance)
                  </span>
                </label>
              )}
            </Card>

            {!isEditMode && (savedWorkers.length > 0 || invitedWorkerId) && (
              <Card large className="stack-sm">
                <Input
                  id="task-invite-worker"
                  as="select"
                  label="Invite a saved worker (optional)"
                  hint="Notifies your saved worker right away."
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
              <div className="form-submit-row">
                <Button
                  type="submit"
                  form="post-task-form"
                  variant="primary"
                  className="post-submit-btn"
                  aria-busy={loading}
                  disabled={Boolean(profile?.restricted) || loading}
                >
                  {loading
                    ? isEditMode
                      ? 'Saving...'
                      : 'Posting...'
                    : isEditMode
                    ? 'Save changes'
                    : 'Post gig'}
                </Button>
              </div>
            </StickyCta>
          </form>
        )}
      </div>
    </PageShell>
  );
}
