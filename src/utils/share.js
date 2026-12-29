import { formatModeLabel } from './format';
import { getTaskWorkMode } from './validators';

export function getGigShareUrl(taskId) {
  if (!taskId) return '';
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/tasks/${taskId}`;
  }
  return `/tasks/${taskId}`;
}

export function formatGigShareMessage(task, gigUrl) {
  if (!task) return '';
  const workMode = getTaskWorkMode(task);
  const placeLabel =
    workMode === 'online'
      ? task.hasPhysicalHandoff && task.city
        ? `Online / ${task.city}`
        : 'Online'
      : task.city || formatModeLabel(workMode);
  const url = gigUrl || getGigShareUrl(task.id);
  return `${task.title} — ₹${Number(task.pay || 0)} · ${placeLabel} · Apply on Niva: ${url}`;
}

export function getWhatsAppShareUrl(task, gigUrl) {
  const message = formatGigShareMessage(task, gigUrl);
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export async function shareGigLink(task) {
  const url = getGigShareUrl(task?.id);
  const workMode = getTaskWorkMode(task);
  const modeLabel =
    workMode === 'online'
      ? 'Online'
      : workMode === 'either'
      ? 'Online / Offline'
      : 'Offline';
  const text = task?.title
    ? `${task.title} — ₹${Number(task.pay || 0)} · ${modeLabel} on Niva`
    : 'Check out this gig on Niva';

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        text,
        url,
      });
      return { status: 'shared', url };
    } catch (err) {
      if (err?.name === 'AbortError') {
        return { status: 'cancelled', url };
      }
      // Fall through to clipboard fallback if share failed
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // ignore clipboard permission errors in restricted contexts
    }
  }
  return { status: 'copied', url };
}
