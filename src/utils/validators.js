import { MAX_BIO_LENGTH, MIN_AGE_YEARS } from './constants';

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

export function isMinorFromDob(dobString, referenceDate = new Date()) {
  const age = calculateAge(dobString, referenceDate);
  return age !== null && age < 18;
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
