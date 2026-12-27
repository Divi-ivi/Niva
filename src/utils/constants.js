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

export const INDIA_STATES_CITIES = {
  Rajasthan: ['Jaipur', 'Kota', 'Jodhpur', 'Udaipur', 'Ajmer', 'Bikaner'],
  Karnataka: ['Bengaluru', 'Mysuru', 'Mangaluru', 'Hubballi'],
  Maharashtra: ['Mumbai', 'Pune', 'Nagpur', 'Nashik'],
  Delhi: ['New Delhi', 'Delhi', 'Noida', 'Gurugram'],
  Telangana: ['Hyderabad', 'Warangal'],
  'Tamil Nadu': ['Chennai', 'Coimbatore', 'Madurai'],
  Gujarat: ['Ahmedabad', 'Surat', 'Vadodara'],
  'West Bengal': ['Kolkata', 'Siliguri'],
  'Uttar Pradesh': ['Lucknow', 'Noida', 'Varanasi', 'Kanpur'],
  'Madhya Pradesh': ['Indore', 'Bhopal'],
  Kerala: ['Kochi', 'Thiruvananthapuram'],
  Other: [],
};

export const STATES = Object.keys(INDIA_STATES_CITIES);

export const CITY_TO_STATE = Object.entries(INDIA_STATES_CITIES).reduce(
  (acc, [stateName, cities]) => {
    cities.forEach((cityName) => {
      if (!acc[cityName]) acc[cityName] = stateName;
    });
    return acc;
  },
  {}
);

export const CITIES = [
  ...new Set(Object.values(INDIA_STATES_CITIES).flat()),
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
  {
    value: 'either',
    label: 'Either',
    hint: 'Can be done over a call or in person',
  },
];

export const HANDOFF_TYPES = [
  { value: 'pickup', label: 'Poster picks up' },
  { value: 'deliver', label: 'Worker delivers' },
  { value: 'either', label: 'Either' },
];

export const BROWSE_WORK_MODE_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'online', label: 'Online' },
  { value: 'offline', label: 'Offline' },
];

export const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'highest_pay', label: 'Highest pay' },
  { value: 'closest', label: 'Closest' },
];

export const PRICE_BANDS = {
  ALL: 'all',
  UNDER_500: 'under_500',
  PLUS_500: '500_plus',
};

export const MIN_PAY_OPTIONS = [
  { value: 500, label: '₹500+' },
  { value: 1000, label: '₹1,000+' },
  { value: 2000, label: '₹2,000+' },
  { value: 5000, label: '₹5,000+' },
];

export const URGENCY_OPTIONS = [
  { value: 'urgent', label: 'Urgent' },
  { value: 'flexible', label: 'Delayed / Flexible' },
];

export const EXPERIENCE_FILTER_OPTIONS = [
  { value: 'none', label: '0 experience / No experience needed' },
  { value: 'required', label: 'Experience required' },
];

export const PAY_TYPES = [
  { value: 'fixed', label: 'Fixed' },
  { value: 'hourly', label: 'Per-hour' },
];

export const PAYMENT_MODES = [
  { value: 'upi_after_completion', label: 'UPI after completion' },
  { value: 'cash', label: 'Cash' },
  { value: 'advance_50', label: '50% advance' },
];

export const TASK_STATUSES = {
  OPEN: 'open',
  PAUSED: 'paused',
  CLOSED: 'closed',
  HIDDEN: 'hidden',
  ASSIGNED: 'assigned',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
};

export const APPEAL_WINDOW_DAYS = 15;

export const APPLICATION_STATUSES = {
  PENDING: 'pending',
  ACCEPTED: 'accepted',
  REJECTED: 'rejected',
  WITHDRAWN: 'withdrawn',
};

export const PAYMENT_STATUSES = {
  UNPAID: 'unpaid',
  PAID_BY_POSTER: 'paid_by_poster',
  CONFIRMED_RECEIVED: 'confirmed_received',
  SIMULATED_PAID: 'simulated_paid',
};

export const REPORT_REASONS = [
  'Spam / fake',
  'Unsafe / inappropriate',
  'Misleading pay',
  'Minor safety concern',
  'Other',
];

export const DISPUTE_REASONS_WORKER = [
  "Poster didn't pay",
  'Paid less than agreed',
  'Poster ghosted after work',
  'Other',
];

export const DISPUTE_REASONS_POSTER = [
  "Paid advance — worker didn't complete",
  'Work incomplete / not as agreed',
  'Worker ghosted after advance',
  'Other',
];

export const CURRENCY_SYMBOL = '₹';
export const MAX_BIO_LENGTH = 300;
export const MIN_AGE_YEARS = 12;
export const MAX_PORTFOLIO_ITEMS = 5;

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
