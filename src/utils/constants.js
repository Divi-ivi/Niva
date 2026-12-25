export const ROLES = {
  MEMBER: 'member',
  POSTER: 'poster',
  WORKER: 'worker',
};

export const AGE_TIERS = {
  YOUNG_MINOR: 'young_minor', // 12–14
  OLDER_MINOR: 'older_minor', // 15–17
  ADULT: 'adult', // 18+
};

export const RISK_LEVELS = {
  NON_HARM: 'non_harm',
  POSSIBLY_HARMFUL: 'possibly_harmful',
  HARMFUL: 'harmful',
};

export const CATEGORIES = [
  'Tutoring',
  'Baking and Food',
  'Design',
  'Outdoor',
  'Errands',
  'Data Entry',
  'Home Help',
  'Painting',
  'Cleaning',
  'Tailoring & Crafts',
  'Pet & Plant Care',
  'Tech & Social Help',
  'Event Help',
  'Other',
];

export const CATEGORY_DEFAULT_RISK = {
  Tutoring: RISK_LEVELS.NON_HARM,
  'Baking and Food': RISK_LEVELS.HARMFUL,
  Design: RISK_LEVELS.NON_HARM,
  Outdoor: RISK_LEVELS.POSSIBLY_HARMFUL,
  Errands: RISK_LEVELS.POSSIBLY_HARMFUL,
  'Data Entry': RISK_LEVELS.NON_HARM,
  'Home Help': RISK_LEVELS.POSSIBLY_HARMFUL,
  Painting: RISK_LEVELS.POSSIBLY_HARMFUL,
  Cleaning: RISK_LEVELS.POSSIBLY_HARMFUL,
  'Tailoring & Crafts': RISK_LEVELS.NON_HARM,
  'Pet & Plant Care': RISK_LEVELS.NON_HARM,
  'Tech & Social Help': RISK_LEVELS.NON_HARM,
  'Event Help': RISK_LEVELS.POSSIBLY_HARMFUL,
  Other: RISK_LEVELS.NON_HARM,
};

export const STARTER_SKILLS = [
  'Canva',
  'Baking',
  'Tutoring',
  'Errands',
  'Data Entry',
  'Painting',
  'Cleaning',
  'Crafts',
  'Pet Care',
];

export const CITIES = [
  'Bengaluru',
  'Mumbai',
  'Delhi',
  'Pune',
  'Hyderabad',
  'Chennai',
  'Jaipur',
  'Kolkata',
  'Ahmedabad',
  'Other',
];

export const WORK_MODES = [
  { value: 'online', label: 'Online' },
  { value: 'offline', label: 'Offline' },
  { value: 'both', label: 'Both' },
];

export const TASK_MODES = [
  { value: 'online', label: 'Online' },
  { value: 'offline', label: 'Offline' },
];

export const PAY_TYPES = [
  { value: 'fixed', label: 'Fixed' },
  { value: 'hourly', label: 'Per-hour' },
];

export const TASK_STATUSES = {
  OPEN: 'open',
  ASSIGNED: 'assigned',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
};

export const APPLICATION_STATUSES = {
  PENDING: 'pending',
  ACCEPTED: 'accepted',
  REJECTED: 'rejected',
  WITHDRAWN: 'withdrawn',
};

export const PAYMENT_STATUSES = {
  UNPAID: 'unpaid',
  SIMULATED_PAID: 'simulated_paid',
};

export const REPORT_REASONS = [
  'Suspicious or unsafe gig',
  'Inappropriate or disrespectful behavior',
  'Misleading pay or requirements',
  'Minor safety concern',
  'Spam or duplicate listing',
  'Other',
];

export const CURRENCY_SYMBOL = '₹';
export const MAX_BIO_LENGTH = 300;
export const MIN_AGE_YEARS = 12;

export const MAX_ATTACHMENTS = 3;
export const MAX_ATTACHMENT_BYTES_DEMO = 2 * 1024 * 1024;
export const MAX_ATTACHMENT_BYTES_FIREBASE = 5 * 1024 * 1024;
export const BLOCKED_ATTACHMENT_EXTENSIONS = [
  '.exe',
  '.bat',
  '.cmd',
  '.sh',
  '.msi',
  '.ps1',
  '.vbs',
  '.scr',
];
