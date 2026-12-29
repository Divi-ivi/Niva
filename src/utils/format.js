import { CURRENCY_SYMBOL } from './constants';

export function formatPay(pay, payType = 'fixed') {
  const amount = Number(pay) || 0;
  const formatted = new Intl.NumberFormat('en-IN').format(amount);
  return payType === 'hourly'
    ? `${CURRENCY_SYMBOL}${formatted}/hr`
    : `${CURRENCY_SYMBOL}${formatted}`;
}

export function toJsDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value?.toDate === 'function') return value.toDate();
  if (typeof value === 'object' && typeof value.seconds === 'number') {
    return new Date(value.seconds * 1000);
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatDate(value) {
  if (!value) return 'Flexible date';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    const local = new Date(y, m - 1, d);
    return local.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }
  const date = toJsDate(value);
  if (!date) return String(value);
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function getInitials(name) {
  if (!name || typeof name !== 'string') return 'N';
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'N';
  if (words.length === 1) return words[0][0].toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

export function formatModeLabel(modeOrWorkMode, city, state) {
  if (modeOrWorkMode === 'online') return 'Online';
  if (modeOrWorkMode === 'either') return 'Either (Online / Offline)';
  if (modeOrWorkMode === 'both') {
    return city ? `Online & ${city}` : 'Online & Offline';
  }
  if (modeOrWorkMode === 'offline') return 'Offline';
  if (city && state) return `${city}, ${state}`;
  return city || 'Offline';
}

export function formatLocationLabel(city, state) {
  const cleanCity = (city || '').trim();
  const cleanState = (state || '').trim();
  if (cleanCity && cleanState) return `${cleanCity}, ${cleanState}`;
  return cleanCity || cleanState || '';
}

export function formatStatusLabel(status) {
  const map = {
    open: 'Open',
    paused: 'Paused',
    closed: 'Closed',
    hidden: 'Hidden',
    assigned: 'Accepted · In progress',
    completed: 'Completed',
    cancelled: 'Cancelled',
    pending: 'Pending',
    accepted: 'Accepted',
    rejected: 'Rejected',
    withdrawn: 'Withdrawn',
    unpaid: 'Unpaid',
    paid_by_poster: 'Paid by poster',
    confirmed_received: 'Paid ✓',
    simulated_paid: 'Paid (simulated)',
  };
  return map[status] || status;
}

export function formatPaymentModeLabel(paymentMode, advancePercent = null) {
  const adv = Number(advancePercent);
  if (paymentMode === 'cash') return 'Cash';
  if (paymentMode === 'advance_50' || paymentMode === '50_advance') {
    return !Number.isNaN(adv) && adv >= 1 && adv <= 100
      ? `UPI · ${adv}% advance`
      : '50% advance';
  }
  if (paymentMode === 'upi' || paymentMode === 'upi_after_completion') {
    if (!Number.isNaN(adv) && adv >= 1 && adv <= 100) {
      return `UPI · ${adv}% advance`;
    }
    return paymentMode === 'upi' ? 'UPI' : 'UPI after completion';
  }
  return 'UPI';
}

export function formatHandoffBadgeLabel(handoffType) {
  if (handoffType === 'pickup') return 'Pickup';
  if (handoffType === 'deliver') return 'Delivery';
  return 'Pickup / Delivery';
}

export function formatHandoffDescription(handoffType) {
  if (handoffType === 'pickup') {
    return 'Poster picks up the finished item from the helper.';
  }
  if (handoffType === 'deliver') {
    return 'Helper delivers the finished item to the poster.';
  }
  return 'Either poster pickup or worker delivery can be arranged.';
}

export function formatFileSize(bytes) {
  const num = Number(bytes) || 0;
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${Math.round(num / 1024)} KB`;
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatRiskLabel(riskLevel) {
  if (riskLevel === 'non_harm') return '12+';
  if (riskLevel === 'possibly_harmful') return '15+';
  return '18+ only';
}

export function formatRelativeTime(value, referenceDate = new Date()) {
  const date = toJsDate(value);
  if (!date) return '';
  const diffSec = Math.max(
    0,
    Math.floor((referenceDate.getTime() - date.getTime()) / 1000)
  );
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return formatDate(date);
}
