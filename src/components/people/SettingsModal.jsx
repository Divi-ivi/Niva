import {
  ArrowLeft,
  Ban,
  Bell,
  ChevronRight,
  Download,
  Eye,
  FileJson,
  LogOut,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { unblockUser } from '../../services/safetyService';
import {
  getBlockedUidList,
  getNotificationPrefs,
  getProfilePrivacy,
  getUsersMap,
  updateUserProfile,
} from '../../services/userService';
import { Button } from '../ui/Button';
import { Avatar } from './Avatar';

const PRIVACY_ITEMS = [
  { key: 'showCity', label: 'Show city' },
  { key: 'showBio', label: 'Show bio' },
  { key: 'showSkills', label: 'Show skills' },
  { key: 'showMode', label: 'Show preferred mode' },
];

const NOTIFICATION_ITEMS = [
  { key: 'newMessages', label: 'New messages' },
  { key: 'applicationUpdates', label: 'Application updates' },
  { key: 'gigAlerts', label: 'Gig alerts' },
  { key: 'paymentsAndReviews', label: 'Payments & reviews' },
];

const VIEW_TITLES = {
  root: 'Settings',
  privacy: 'Privacy & visibility',
  notifications: 'Notifications',
  blocked: 'Blocked users',
};

export function SettingsModal({
  isOpen,
  onClose,
  user,
  profile,
  refreshProfile,
  canInstall,
  isIosSafari,
  onTriggerInstall,
  exportBusy,
  exportFeedback,
  exportError,
  onDownloadData,
  onLogout,
  onRequestDelete,
}) {
  const [view, setView] = useState('root'); // 'root' | 'privacy' | 'notifications' | 'blocked'
  const [privacy, setPrivacy] = useState(() => getProfilePrivacy(profile));
  const [notificationPrefs, setNotificationPrefs] = useState(() =>
    getNotificationPrefs(profile)
  );
  const [subFeedback, setSubFeedback] = useState('');
  const [subError, setSubError] = useState('');
  const [savingKey, setSavingKey] = useState('');
  const [installHint, setInstallHint] = useState('');
  const [blockedProfilesMap, setBlockedProfilesMap] = useState({});
  const [loadingBlocked, setLoadingBlocked] = useState(false);
  const [unblockingUid, setUnblockingUid] = useState('');

  const blockedUids = getBlockedUidList(profile);

  useEffect(() => {
    if (!isOpen) return;
    setView('root');
    setSubFeedback('');
    setSubError('');
    setInstallHint('');
    setPrivacy(getProfilePrivacy(profile));
    setNotificationPrefs(getNotificationPrefs(profile));
  }, [isOpen, profile?.uid]);

  useEffect(() => {
    setPrivacy(getProfilePrivacy(profile));
    setNotificationPrefs(getNotificationPrefs(profile));
  }, [profile]);

  useEffect(() => {
    if (!isOpen || view !== 'blocked') return undefined;
    if (blockedUids.length === 0) {
      setBlockedProfilesMap({});
      setLoadingBlocked(false);
      return undefined;
    }
    let active = true;
    setLoadingBlocked(true);
    getUsersMap(blockedUids)
      .then((map) => {
        if (active) setBlockedProfilesMap(map || {});
      })
      .catch(() => {
        if (active) setBlockedProfilesMap({});
      })
      .finally(() => {
        if (active) setLoadingBlocked(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, view, blockedUids.join(',')]);

  const { handleBackdropClick, handleContentClick } = useModalBehavior({
    isOpen,
    onClose,
    busy: exportBusy,
  });

  if (!isOpen) return null;

  async function handleTogglePrivacy(key) {
    if (!user?.uid || savingKey) return;
    const prev = privacy;
    const next = { ...prev, [key]: !prev[key] };
    setPrivacy(next);
    setSubError('');
    setSubFeedback('');
    setSavingKey(key);
    try {
      await updateUserProfile(user.uid, { privacy: next });
      await refreshProfile?.(user.uid);
      setSubFeedback('Saved');
    } catch (err) {
      setPrivacy(prev);
      setSubError(err.message || 'Could not update visibility preference.');
    } finally {
      setSavingKey('');
    }
  }

  async function handleToggleNotificationPref(key) {
    if (!user?.uid || savingKey) return;
    const prev = notificationPrefs;
    const next = { ...prev, [key]: !prev[key] };
    setNotificationPrefs(next);
    setSubError('');
    setSubFeedback('');
    setSavingKey(key);
    try {
      await updateUserProfile(user.uid, { notificationPrefs: next });
      await refreshProfile?.(user.uid);
      setSubFeedback('Saved');
    } catch (err) {
      setNotificationPrefs(prev);
      setSubError(err.message || 'Could not update notification preference.');
    } finally {
      setSavingKey('');
    }
  }

  async function handleUnblock(targetUid) {
    if (!user?.uid || !targetUid || unblockingUid) return;
    setUnblockingUid(targetUid);
    setSubError('');
    try {
      await unblockUser(user.uid, targetUid);
      await refreshProfile?.(user.uid);
    } catch (err) {
      setSubError(err.message || 'Could not unblock user.');
    } finally {
      setUnblockingUid('');
    }
  }

  function openSubView(nextView) {
    setSubFeedback('');
    setSubError('');
    setView(nextView);
  }

  return (
    <div
      className="settings-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
      onClick={handleBackdropClick}
    >
      <div className="settings-sheet" onClick={handleContentClick}>
        <div className="settings-sheet__header">
          <div className="settings-sheet__header-left">
            {view !== 'root' && (
              <button
                type="button"
                className="settings-icon-btn"
                aria-label="Back to settings"
                onClick={() => openSubView('root')}
              >
                <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            )}
            <h2 className="settings-sheet__title">{VIEW_TITLES[view]}</h2>
          </div>

          <button
            type="button"
            className="settings-icon-btn"
            aria-label="Close settings"
            disabled={exportBusy}
            onClick={onClose}
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <div className="settings-sheet__body">
          {view === 'root' && (
            <div className="settings-sections">
              <div className="settings-group">
                <span className="settings-group__label">Account</span>
                <div className="settings-card">
                  <Link
                    to="/profile/edit"
                    className="settings-row"
                    onClick={onClose}
                  >
                    <span className="settings-row__left">
                      <User size={16} strokeWidth={2} className="settings-row__icon" aria-hidden="true" />
                      <span>Edit profile</span>
                    </span>
                    <ChevronRight size={16} strokeWidth={2} className="settings-row__chevron" aria-hidden="true" />
                  </Link>

                  <button
                    type="button"
                    className="settings-row"
                    onClick={() => openSubView('privacy')}
                  >
                    <span className="settings-row__left">
                      <Eye size={16} strokeWidth={2} className="settings-row__icon" aria-hidden="true" />
                      <span>Privacy &amp; visibility</span>
                    </span>
                    <ChevronRight size={16} strokeWidth={2} className="settings-row__chevron" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    className="settings-row"
                    onClick={() => openSubView('notifications')}
                  >
                    <span className="settings-row__left">
                      <Bell size={16} strokeWidth={2} className="settings-row__icon" aria-hidden="true" />
                      <span>Notifications</span>
                    </span>
                    <ChevronRight size={16} strokeWidth={2} className="settings-row__chevron" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    className="settings-row"
                    onClick={() => openSubView('blocked')}
                  >
                    <span className="settings-row__left">
                      <Ban size={16} strokeWidth={2} className="settings-row__icon" aria-hidden="true" />
                      <span>Blocked users</span>
                    </span>
                    <span className="settings-row__right">
                      {blockedUids.length > 0 && (
                        <span className="settings-count-pill">
                          {blockedUids.length}
                        </span>
                      )}
                      <ChevronRight size={16} strokeWidth={2} className="settings-row__chevron" aria-hidden="true" />
                    </span>
                  </button>
                </div>
              </div>

              <div className="settings-group">
                <span className="settings-group__label">App &amp; Data</span>
                <div className="settings-card">
                  {(canInstall || isIosSafari) && (
                    <button
                      type="button"
                      className="settings-row"
                      onClick={async () => {
                        const res = await onTriggerInstall?.();
                        if (res?.iosHint || isIosSafari) {
                          setInstallHint(
                            'On iPhone: Share → Add to Home Screen'
                          );
                        }
                      }}
                    >
                      <span className="settings-row__left">
                        <Download size={16} strokeWidth={2} className="settings-row__icon" aria-hidden="true" />
                        <span>Install app</span>
                      </span>
                      <ChevronRight size={16} strokeWidth={2} className="settings-row__chevron" aria-hidden="true" />
                    </button>
                  )}

                  <button
                    type="button"
                    className="settings-row"
                    disabled={exportBusy}
                    onClick={onDownloadData}
                  >
                    <span className="settings-row__left">
                      <FileJson size={16} strokeWidth={2} className="settings-row__icon" aria-hidden="true" />
                      <span>
                        {exportBusy ? 'Preparing download…' : 'Download my data'}
                      </span>
                    </span>
                    <ChevronRight size={16} strokeWidth={2} className="settings-row__chevron" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="settings-group">
                <span className="settings-group__label">Session &amp; Danger Zone</span>
                <div className="settings-card">
                  <button
                    type="button"
                    className="settings-row"
                    onClick={onLogout}
                  >
                    <span className="settings-row__left">
                      <LogOut size={16} strokeWidth={2} className="settings-row__icon" aria-hidden="true" />
                      <span>Log out</span>
                    </span>
                  </button>

                  <button
                    type="button"
                    className="settings-row settings-row--danger"
                    onClick={onRequestDelete}
                  >
                    <span className="settings-row__left">
                      <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                      <span>Delete account</span>
                    </span>
                  </button>
                </div>
              </div>

              {installHint && (
                <p className="text-small text-muted" role="status">
                  {installHint}
                </p>
              )}

              {exportFeedback && (
                <div className="notice notice--success" role="status">
                  {exportFeedback}
                </div>
              )}

              {exportError && (
                <div className="notice notice--error" role="alert">
                  {exportError}
                </div>
              )}
            </div>
          )}

          {view === 'privacy' && (
            <div className="settings-sections">
              <div className="settings-card">
                {PRIVACY_ITEMS.map((item) => {
                  const enabled = Boolean(privacy[item.key]);
                  return (
                    <div key={item.key} className="settings-row settings-row--static">
                      <span>{item.label}</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        aria-label={item.label}
                        disabled={savingKey === item.key}
                        className="niva-switch niva-switch--xs"
                        onClick={() => handleTogglePrivacy(item.key)}
                      >
                        <span
                          className={`niva-switch__track ${
                            enabled ? 'niva-switch__track--on' : ''
                          }`}
                          aria-hidden="true"
                        >
                          <span className="niva-switch__thumb" />
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>

              {subFeedback && (
                <p className="text-small text-muted" role="status">
                  {subFeedback}
                </p>
              )}
              {subError && (
                <div className="notice notice--error" role="alert">
                  {subError}
                </div>
              )}
            </div>
          )}

          {view === 'notifications' && (
            <div className="settings-sections">
              <div className="settings-card">
                {NOTIFICATION_ITEMS.map((item) => {
                  const enabled = Boolean(notificationPrefs[item.key]);
                  return (
                    <div key={item.key} className="settings-row settings-row--static">
                      <span>{item.label}</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        aria-label={item.label}
                        disabled={savingKey === item.key}
                        className="niva-switch niva-switch--xs"
                        onClick={() => handleToggleNotificationPref(item.key)}
                      >
                        <span
                          className={`niva-switch__track ${
                            enabled ? 'niva-switch__track--on' : ''
                          }`}
                          aria-hidden="true"
                        >
                          <span className="niva-switch__thumb" />
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>

              {subFeedback && (
                <p className="text-small text-muted" role="status">
                  {subFeedback}
                </p>
              )}
              {subError && (
                <div className="notice notice--error" role="alert">
                  {subError}
                </div>
              )}
            </div>
          )}

          {view === 'blocked' && (
            <div className="settings-sections">
              {loadingBlocked ? (
                <p className="text-small text-muted">Loading blocked users…</p>
              ) : blockedUids.length === 0 ? (
                <div className="settings-empty">
                  <p className="text-small text-muted">
                    You haven&apos;t blocked anyone.
                  </p>
                </div>
              ) : (
                <div className="settings-card">
                  {blockedUids.map((blockedUid) => {
                    const person = blockedProfilesMap[blockedUid];
                    const displayName = person?.name || 'User';
                    return (
                      <div
                        key={blockedUid}
                        className="settings-row settings-row--static"
                      >
                        <span className="settings-row__left">
                          <Avatar
                            src={person?.photoURL || ''}
                            name={displayName}
                            size={30}
                          />
                          <span>{displayName}</span>
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          loading={unblockingUid === blockedUid}
                          onClick={() => handleUnblock(blockedUid)}
                        >
                          Unblock
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}

              {subError && (
                <div className="notice notice--error" role="alert">
                  {subError}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
