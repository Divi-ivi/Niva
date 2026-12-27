import {
  AGE_TIERS,
  BLOCKED_ATTACHMENT_EXTENSIONS,
  CITY_TO_STATE,
  MAX_ATTACHMENT_BYTES_DEMO,
  MAX_ATTACHMENT_BYTES_FIREBASE,
  MAX_BIO_LENGTH,
  MIN_AGE_YEARS,
  RISK_LEVELS,
} from './constants';

export function calculateAge(dobString, referenceDate = new Date()) {
  if (!dobString || typeof dobString !== 'string') return null;
  const parts = dobString.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;

  const [year, month, day] = parts;
  const birth = new Date(year, month - 1, day);
  if (
    birth.getFullYear() !== year ||
    birth.getMonth() !== month - 1 ||
    birth.getDate() !== day
  ) {
    return null;
  }

  let age = referenceDate.getFullYear() - birth.getFullYear();
  const monthDiff = referenceDate.getMonth() - birth.getMonth();
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && referenceDate.getDate() < birth.getDate())
  ) {
    age -= 1;
  }
  return age;
}

export function getAgeTierFromAge(age) {
  if (age === null || typeof age !== 'number' || Number.isNaN(age)) return null;
  if (age < 15) return AGE_TIERS.YOUNG_MINOR; // 12–14
  if (age < 18) return AGE_TIERS.OLDER_MINOR; // 15–17
  return AGE_TIERS.ADULT; // 18+
}

export function getAgeTierFromDob(dobString, referenceDate = new Date()) {
  const age = calculateAge(dobString, referenceDate);
  if (age === null) return null;
  return getAgeTierFromAge(age);
}

export function getUserAgeTier(profile, referenceDate = new Date()) {
  if (!profile) return null;
  if (profile.dob) {
    const derived = getAgeTierFromDob(profile.dob, referenceDate);
    if (derived) return derived;
  }
  if (
    profile.ageTier &&
    Object.values(AGE_TIERS).includes(profile.ageTier)
  ) {
    return profile.ageTier;
  }
  return profile.isMinor ? AGE_TIERS.OLDER_MINOR : AGE_TIERS.ADULT;
}

export function isMinorFromDob(dobString, referenceDate = new Date()) {
  const age = calculateAge(dobString, referenceDate);
  return age !== null && age < 18;
}

export function getTaskRiskLevel(task) {
  if (!task) return RISK_LEVELS.HARMFUL;
  if (
    task.riskLevel &&
    Object.values(RISK_LEVELS).includes(task.riskLevel)
  ) {
    return task.riskLevel;
  }
  return task.minorFriendly === false
    ? RISK_LEVELS.HARMFUL
    : RISK_LEVELS.NON_HARM;
}

export function deriveTaskRisk({
  hasCookingBakingOrElectrical = false,
  hasPhysicalOrPossiblyHarmful = false,
}) {
  if (hasCookingBakingOrElectrical) return RISK_LEVELS.HARMFUL;
  if (hasPhysicalOrPossiblyHarmful) return RISK_LEVELS.POSSIBLY_HARMFUL;
  return RISK_LEVELS.NON_HARM;
}

export function canAgeTierAccessTask(ageTier, task) {
  const risk = getTaskRiskLevel(task);
  if (ageTier === AGE_TIERS.YOUNG_MINOR) {
    return risk === RISK_LEVELS.NON_HARM;
  }
  if (ageTier === AGE_TIERS.OLDER_MINOR) {
    return (
      risk === RISK_LEVELS.NON_HARM ||
      risk === RISK_LEVELS.POSSIBLY_HARMFUL
    );
  }
  return true;
}

export function needsTaskGuidance(ageTier, task) {
  const risk = getTaskRiskLevel(task);
  if (ageTier === AGE_TIERS.YOUNG_MINOR && risk === RISK_LEVELS.NON_HARM) {
    return true;
  }
  if (
    ageTier === AGE_TIERS.OLDER_MINOR &&
    risk === RISK_LEVELS.POSSIBLY_HARMFUL
  ) {
    return true;
  }
  return false;
}

export function validateDob(dobString, referenceDate = new Date()) {
  const age = calculateAge(dobString, referenceDate);
  if (age === null) return 'Please enter a valid date of birth.';
  if (age < 0) return 'Date of birth cannot be in the future.';
  if (age < MIN_AGE_YEARS) {
    return `You must be at least ${MIN_AGE_YEARS} years old to join Niva.`;
  }
  if (age > 110) return 'Please check your date of birth.';
  return '';
}

export function validateEmail(email) {
  if (!email || !email.trim()) return 'Email is required.';
  const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  return ok ? '' : 'Please enter a valid email address.';
}

export function validatePassword(password) {
  if (!password) return 'Password is required.';
  if (password.length < 6) return 'Password must be at least 6 characters.';
  return '';
}

export function validatePhone(phone) {
  if (!phone || !phone.trim()) return 'Phone number is required.';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 13) {
    return 'Enter a valid 10-digit phone number.';
  }
  return '';
}

export function validateGuardianConsent({
  approves,
  linksContact,
  guardianName,
  guardianPhone,
}) {
  const errors = {};
  if (!approves) {
    errors.approves = 'Guardian approval is required for users under 18.';
  }
  if (!linksContact) {
    errors.linksContact = 'Please confirm linking your guardian contact.';
  }
  if (!guardianName || guardianName.trim().length < 2) {
    errors.guardianName = 'Enter your guardian’s full name.';
  }
  const phoneErr = validatePhone(guardianPhone);
  if (phoneErr) {
    errors.guardianPhone = phoneErr;
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function getTaskWorkMode(task) {
  if (!task) return 'online';
  if (['online', 'offline', 'either'].includes(task.workMode)) {
    return task.workMode;
  }
  if (task.workMode === 'both' || task.mode === 'either') {
    return 'either';
  }
  return task.mode === 'offline' ? 'offline' : 'online';
}

export function requiresLocationForWorkMode(workMode) {
  return workMode === 'offline' || workMode === 'either';
}

export function taskNeedsLocation(taskOrWorkMode, hasPhysicalHandoff = false) {
  if (typeof taskOrWorkMode === 'object' && taskOrWorkMode !== null) {
    return (
      requiresLocationForWorkMode(getTaskWorkMode(taskOrWorkMode)) ||
      Boolean(taskOrWorkMode.hasPhysicalHandoff)
    );
  }
  return (
    requiresLocationForWorkMode(taskOrWorkMode) ||
    Boolean(hasPhysicalHandoff)
  );
}

export function taskMatchesWorkMode(task, filterWorkMode = 'all') {
  const mode = getTaskWorkMode(task);
  if (!filterWorkMode || filterWorkMode === 'all') return true;
  if (filterWorkMode === 'online') {
    return mode === 'online' || mode === 'either';
  }
  if (filterWorkMode === 'offline') {
    return mode === 'offline' || mode === 'either';
  }
  return true;
}

export function inferStateFromCity(city) {
  const clean = (city || '').trim();
  if (!clean) return '';
  return CITY_TO_STATE[clean] || '';
}

function parseFlexibleDate(value) {
  if (!value) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (ymd) {
      const y = Number(ymd[1]);
      const m = Number(ymd[2]);
      const d = Number(ymd[3]);
      const dt = new Date(y, m - 1, d);
      return Number.isNaN(dt.getTime()) ? null : dt;
    }
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (typeof value?.toDate === 'function') {
    const dt = value.toDate();
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  const dt = new Date(value);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

export function normalizeDateToYmd(dateValue) {
  const parsed = parseFlexibleDate(dateValue);
  if (!parsed) return '';
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isWeekendDate(taskOrDate) {
  if (!taskOrDate) return false;
  if (typeof taskOrDate === 'object' && taskOrDate !== null && !(taskOrDate instanceof Date)) {
    if (taskOrDate.weekendOnly === true) return true;
    const parsed = parseFlexibleDate(taskOrDate.date || taskOrDate.deadline);
    if (!parsed) return false;
    const day = parsed.getDay();
    return day === 0 || day === 6;
  }
  const parsed = parseFlexibleDate(taskOrDate);
  if (!parsed) return false;
  const day = parsed.getDay();
  return day === 0 || day === 6;
}

export function isDateDueToday(dateValue, referenceDate = new Date()) {
  const parsed = parseFlexibleDate(dateValue);
  if (!parsed) return false;
  const taskDay = new Date(
    parsed.getFullYear(),
    parsed.getMonth(),
    parsed.getDate()
  );
  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  return taskDay.getTime() === today.getTime();
}

export function isTaskUrgent(task, referenceDate = new Date()) {
  if (!task) return false;
  if (task.urgent === true || task.dueToday === true) return true;
  const rawDate = task.date || task.deadline;
  const parsed = parseFlexibleDate(rawDate);
  if (!parsed) return false;

  if (typeof rawDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawDate.trim())) {
    const taskDay = new Date(
      parsed.getFullYear(),
      parsed.getMonth(),
      parsed.getDate()
    );
    const today = new Date(
      referenceDate.getFullYear(),
      referenceDate.getMonth(),
      referenceDate.getDate()
    );
    const diffDays = Math.round(
      (taskDay.getTime() - today.getTime()) / (24 * 60 * 60 * 1000)
    );
    return diffDays >= 0 && diffDays <= 1;
  }

  const diffMs = parsed.getTime() - referenceDate.getTime();
  return (
    isDateDueToday(parsed, referenceDate) ||
    (diffMs >= 0 && diffMs <= 24 * 60 * 60 * 1000)
  );
}

export function isTaskUrgentOrToday(task, referenceDate = new Date()) {
  if (!task) return false;
  if (isTaskUrgent(task, referenceDate)) return true;
  const parsed = parseFlexibleDate(task.date || task.deadline);
  if (!parsed) return false;

  const taskDay = new Date(
    parsed.getFullYear(),
    parsed.getMonth(),
    parsed.getDate()
  );
  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const diffDays = Math.round(
    (taskDay.getTime() - today.getTime()) / (24 * 60 * 60 * 1000)
  );
  return diffDays >= 0 && diffDays <= 2;
}

export function isTaskFlexibleOrDelayed(task, referenceDate = new Date()) {
  if (!task) return false;
  if (task.flexible === true || task.delayedStart === true) return true;
  return !isTaskUrgent(task, referenceDate);
}

export function isTaskNoExperienceNeeded(task) {
  if (!task) return false;
  if (typeof task.noExperienceNeeded === 'boolean') {
    return task.noExperienceNeeded;
  }
  if (typeof task.noExperienceRequired === 'boolean') {
    return task.noExperienceRequired;
  }
  if (typeof task.experienceRequired === 'boolean') {
    return !task.experienceRequired;
  }

  const rawExp =
    task.experience !== undefined
      ? task.experience
      : task.requiredExperience !== undefined
      ? task.requiredExperience
      : task.minExperience;

  if (typeof rawExp === 'number') {
    return rawExp <= 0;
  }
  if (typeof rawExp === 'string') {
    const exp = rawExp.trim().toLowerCase();
    if (
      [
        '',
        '0',
        'none',
        'optional',
        'no',
        'no experience',
        'not required',
        'beginner',
      ].includes(exp)
    ) {
      return true;
    }
    if (!['any', 'flexible'].includes(exp)) {
      return false;
    }
  }

  const risk = getTaskRiskLevel(task);
  if (risk !== RISK_LEVELS.NON_HARM) return false;
  const desc = `${task.title || ''} ${task.description || ''}`;
  return !/\b(18\+|commercial|experienced|professional)\b/i.test(desc);
}

export function getTaskProximityScore(task, filters = {}, profile = null) {
  const mode = getTaskWorkMode(task);
  const preferredCity =
    filters.city && filters.city !== 'All'
      ? filters.city
      : profile?.city || '';
  const preferredState =
    filters.state && filters.state !== 'All'
      ? filters.state
      : profile?.state || inferStateFromCity(preferredCity);

  const taskCity = (task.city || '').trim().toLowerCase();
  const taskState = (
    (task.state || '').trim() || inferStateFromCity(task.city)
  ).toLowerCase();

  if (
    preferredCity &&
    taskCity &&
    taskCity === preferredCity.trim().toLowerCase()
  ) {
    return 3;
  }
  if (
    preferredState &&
    taskState &&
    taskState === preferredState.trim().toLowerCase()
  ) {
    return 2;
  }
  if (mode === 'online' || mode === 'either') {
    return 1;
  }
  return 0;
}

export function validateTaskForm({
  title,
  description,
  category,
  date,
  workMode,
  mode,
  hasPhysicalHandoff = false,
  state,
  city,
  workLocation,
  pay,
}) {
  const errors = {};
  if (!title || title.trim().length < 4) {
    errors.title = 'Give the gig a clear title (at least 4 characters).';
  }
  if (!description || description.trim().length < 15) {
    errors.description = 'Add a helpful description (at least 15 characters).';
  }
  if (!category) {
    errors.category = 'Select a category.';
  }
  if (!date) {
    errors.date = 'Choose a date for this gig.';
  }

  const effectiveMode = workMode || mode || 'online';
  if (taskNeedsLocation(effectiveMode, hasPhysicalHandoff)) {
    if (!state || !state.trim()) {
      errors.state = 'Select a state for this gig.';
    }
    if (!city || !city.trim()) {
      errors.city = 'Select or enter a city for this gig.';
    }
    if (!workLocation || workLocation.trim().length < 3) {
      errors.workLocation =
        'Enter an area or nearby landmark (exact street address stays private).';
    }
  }

  const numericPay = Number(pay);
  if (!pay || Number.isNaN(numericPay) || numericPay <= 0) {
    errors.pay = 'Enter a valid amount in ₹.';
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateUpiId(upiId) {
  if (!upiId || !String(upiId).trim()) return '';
  const clean = String(upiId).trim();
  const ok = /^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9]{2,}$/.test(clean);
  return ok ? '' : 'Enter a valid UPI ID (e.g. name@upi or phone@ybl).';
}

export function buildUpiDeepLink({ upiId, workerName, amount, gigTitle }) {
  if (!upiId || !String(upiId).trim()) return '';
  const pa = encodeURIComponent(String(upiId).trim()).replace(/%40/g, '@');
  const pn = encodeURIComponent((workerName || 'Niva Helper').trim());
  const am = encodeURIComponent(String(Number(amount) || 0));
  const tn = encodeURIComponent((gigTitle || 'Niva gig payment').trim().slice(0, 80));
  return `upi://pay?pa=${pa}&pn=${pn}&am=${am}&cu=INR&tn=${tn}`;
}

export function validateProfileForm({ name, bio, upiId }) {
  const errors = {};
  if (!name || name.trim().length < 2) {
    errors.name = 'Name must be at least 2 characters.';
  }
  if (bio && bio.length > MAX_BIO_LENGTH) {
    errors.bio = `Bio cannot exceed ${MAX_BIO_LENGTH} characters.`;
  }
  const upiErr = validateUpiId(upiId);
  if (upiErr) {
    errors.upiId = upiErr;
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateAttachmentFile(file, isDemo = true) {
  if (!file || !file.name) return 'Invalid file.';
  const lower = file.name.toLowerCase();
  if (BLOCKED_ATTACHMENT_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    return `Executable files (${file.name}) are not allowed for safety.`;
  }
  const maxBytes = isDemo
    ? MAX_ATTACHMENT_BYTES_DEMO
    : MAX_ATTACHMENT_BYTES_FIREBASE;
  if (file.size > maxBytes) {
    const mb = Math.round(maxBytes / (1024 * 1024));
    return `${file.name} exceeds the ${mb} MB attachment limit.`;
  }
  return '';
}

export function isTaskExpired(task, referenceDate = new Date()) {
  if (!task) return false;
  const todayYmd = normalizeDateToYmd(referenceDate);
  if (!todayYmd) return false;
  const eventYmd = normalizeDateToYmd(task.date || task.deadline);
  const dueYmd = normalizeDateToYmd(task.dueDate);
  if (eventYmd && eventYmd < todayYmd) return true;
  if (dueYmd && dueYmd < todayYmd) return true;
  return false;
}

export function getDueDateStatus(dueDateValue, referenceDate = new Date()) {
  const dueYmd = normalizeDateToYmd(dueDateValue);
  if (!dueYmd) return null;
  const parsed = parseFlexibleDate(dueYmd);
  if (!parsed) return null;

  const dueDay = new Date(
    parsed.getFullYear(),
    parsed.getMonth(),
    parsed.getDate()
  );
  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const diffDays = Math.round(
    (dueDay.getTime() - today.getTime()) / (24 * 60 * 60 * 1000)
  );

  if (diffDays < 0) {
    return { kind: 'overdue', label: 'Overdue', badgeVariant: 'overdue' };
  }
  if (diffDays === 0) {
    return { kind: 'today', label: 'Due today', badgeVariant: 'due-today' };
  }
  if (diffDays <= 2) {
    return {
      kind: 'soon',
      label: `Due in ${diffDays} ${diffDays === 1 ? 'day' : 'days'}`,
      badgeVariant: 'due-soon',
    };
  }
  return null;
}
