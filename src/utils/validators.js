import {
  AGE_TIERS,
  BLOCKED_ATTACHMENT_EXTENSIONS,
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

export function validateOtp(otp) {
  if (!otp || !/^\d{6}$/.test(otp.trim())) {
    return 'Enter any 6 digits (demo OTP).';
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

export function validateTaskForm({
  title,
  description,
  category,
  date,
  mode,
  city,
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
  if (mode === 'offline' && (!city || !city.trim())) {
    errors.city = 'Select a city for offline gigs.';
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

export function validateProfileForm({ name, bio }) {
  const errors = {};
  if (!name || name.trim().length < 2) {
    errors.name = 'Name must be at least 2 characters.';
  }
  if (bio && bio.length > MAX_BIO_LENGTH) {
    errors.bio = `Bio cannot exceed ${MAX_BIO_LENGTH} characters.`;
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
