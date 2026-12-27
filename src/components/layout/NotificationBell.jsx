import {
  Bell,
  CheckCheck,
  CheckCircle2,
  MessageSquare,
  Star,
  UserPlus,
  Users,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  markAllNotificationsRead,
  markNotificationRead,
  NOTIFICATION_TYPES,
} from '../../services/notificationService';
import { formatRelativeTime } from '../../utils/format';

function getNotificationIcon(type) {
  if (type === NOTIFICATION_TYPES.NEW_APPLICANT) return Users;
  if (type === NOTIFICATION_TYPES.NEW_REVIEW) return Star;
  if (type === NOTIFICATION_TYPES.NEW_MESSAGE) return MessageSquare;
  if (type === NOTIFICATION_TYPES.DIRECT_INVITE) return UserPlus;
  return CheckCircle2;
}

function getNotificationRoute(notification, uid) {
  if (!notification) return '/tasks';
  if (notification.type === NOTIFICATION_TYPES.ACCOUNT_RESTORED) {
    return uid ? `/profile/${uid}` : '/tasks';
  }
  if (notification.type === NOTIFICATION_TYPES.DIRECT_INVITE) {
    return notification.gigId ? `/tasks/${notification.gigId}` : '/tasks';
  }
  if (notification.type === NOTIFICATION_TYPES.NEW_MESSAGE) {
    const appId = notification.applicationId || '';
    const isWorkerRecipient = Boolean(appId && uid && appId.endsWith(`_${uid}`));
    if (isWorkerRecipient) {
      return appId
        ? `/my-applications?chat=${encodeURIComponent(appId)}`
        : '/my-applications';
    }
    if (notification.gigId) {
      return appId
        ? `/my-tasks/${notification.gigId}/applicants?chat=${encodeURIComponent(appId)}`
        : `/my-tasks/${notification.gigId}/applicants`;
    }
    return '/my-tasks';
  }
  if (notification.type === NOTIFICATION_TYPES.NEW_APPLICANT) {
    return notification.gigId
      ? `/my-tasks/${notification.gigId}/applicants`
      : '/my-tasks';
  }
  if (notification.type === NOTIFICATION_TYPES.APPLICATION_ACCEPTED) {
    return notification.gigId
      ? `/tasks/${notification.gigId}`
      : '/my-applications';
  }
  if (notification.type === NOTIFICATION_TYPES.GIG_COMPLETED) {
    return '/my-applications';
  }
  if (notification.type === NOTIFICATION_TYPES.NEW_REVIEW) {
    return `/profile/${notification.userId || uid}`;
  }
  return '/tasks';
}

export function NotificationBell() {
  const { user, notifications = [] } = useAuth();
  const navigate = useNavigate();
  const wrapRef = useRef(null);

  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!user?.uid || !user?.emailVerified) {
      setOpen(false);
    }
  }, [user?.uid, user?.emailVerified]);

  useEffect(() => {
    if (!open) return () => {};
    function handleOutsideClick(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    function handleEscape(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  if (!user?.uid || !user?.emailVerified) return null;

  const unreadCount = notifications.filter((n) => !n.read).length;

  async function handleNotificationClick(notification) {
    setOpen(false);
    if (!notification.read) {
      await markNotificationRead(notification.id, user.uid).catch(() => {});
    }
    navigate(getNotificationRoute(notification, user.uid));
  }

  async function handleMarkAllRead() {
    if (unreadCount === 0) return;
    await markAllNotificationsRead(user.uid, notifications).catch(() => {});
  }

  return (
    <div className="notif-wrap" ref={wrapRef}>
      <button
        type="button"
        className="notif-bell-btn"
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : 'Notifications'
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((prev) => !prev)}
      >
        <Bell size={20} strokeWidth={2} />
        {unreadCount > 0 && (
          <span className="notif-badge" aria-hidden="true">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className="notif-panel stack-sm"
          role="dialog"
          aria-label="Notifications"
        >
          <div className="notif-panel__header">
            <div className="row-wrap" style={{ gap: '8px' }}>
              <strong>Notifications</strong>
              {unreadCount > 0 && (
                <span className="niva-badge niva-badge--pending-sage">
                  {unreadCount} new
                </span>
              )}
            </div>

            <button
              type="button"
              className="niva-btn niva-btn--ghost niva-btn--sm"
              disabled={unreadCount === 0}
              onClick={handleMarkAllRead}
            >
              <CheckCheck size={16} strokeWidth={2} />
              <span>Mark all as read</span>
            </button>
          </div>

          {notifications.length === 0 ? (
            <p className="text-small text-muted notif-panel__empty">
              No notifications yet. Activity on your gigs will appear here.
            </p>
          ) : (
            <div className="notif-list">
              {notifications.map((n) => {
                const Icon = getNotificationIcon(n.type);
                const unread = !n.read;
                return (
                  <button
                    key={n.id}
                    type="button"
                    className={`notif-item ${unread ? 'notif-item--unread' : ''}`}
                    onClick={() => handleNotificationClick(n)}
                  >
                    <span className="notif-item__icon" aria-hidden="true">
                      <Icon size={18} strokeWidth={2} />
                    </span>

                    <span className="notif-item__content">
                      <span className="notif-item__top">
                        <strong>{n.title}</strong>
                        <span className="notif-item__time">
                          {formatRelativeTime(n.createdAt)}
                        </span>
                      </span>
                      <span className="text-small text-muted">{n.message}</span>
                    </span>

                    {unread && (
                      <span
                        className="notif-item__dot"
                        aria-label="Unread notification"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
