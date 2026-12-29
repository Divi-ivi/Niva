import {
  Check,
  Flag,
  MessageSquare,
  MoreVertical,
  Paperclip,
  Send,
  ShieldBan,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { compressChatImageFile } from '../../services/attachmentService';
import {
  markApplicationMessagesSeen,
  sendApplicationMessage,
  subscribeApplicationMessages,
} from '../../services/chatService';
import {
  markChatNotificationsRead,
  NOTIFICATION_TYPES,
} from '../../services/notificationService';
import {
  blockUser,
  createUserReport,
  unblockUser,
} from '../../services/safetyService';
import { getUserProfile } from '../../services/userService';
import { USER_REPORT_REASONS } from '../../utils/constants';
import { formatRelativeTime } from '../../utils/format';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';

export function GigChatDrawer({
  isOpen,
  onClose,
  application,
  task = null,
  currentUid,
  viewerRole = 'worker', // 'poster' | 'worker'
  notifications = null,
}) {
  const { profile: authProfile, refreshProfile } = useAuth();
  const [messages, setMessages] = useState([]);
  const [draftText, setDraftText] = useState('');
  const [pendingImage, setPendingImage] = useState(null);
  const [lightboxImageUrl, setLightboxImageUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState(USER_REPORT_REASONS[0]);
  const [reportNote, setReportNote] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [reportDone, setReportDone] = useState(false);
  const [reportError, setReportError] = useState('');
  const [blockingBusy, setBlockingBusy] = useState(false);
  const [otherProfile, setOtherProfile] = useState(null);
  const bottomRef = useRef(null);
  const fileInputRef = useRef(null);
  const menuRef = useRef(null);
  const reportNoteRef = useRef(null);
  const reportLockRef = useRef(false);

  const otherName =
    viewerRole === 'poster'
      ? application?.workerName || 'Helper'
      : task?.posterName || application?.posterName || 'Poster';
  const recipientUid =
    viewerRole === 'poster'
      ? application?.workerId || ''
      : application?.posterId || task?.posterId || '';
  const gigTitle = task?.title || 'Gig conversation';

  const myBlockedList = [
    ...new Set([
      ...(Array.isArray(authProfile?.blockedUsers) ? authProfile.blockedUsers : []),
      ...(Array.isArray(authProfile?.blockedUids) ? authProfile.blockedUids : []),
    ]),
  ];
  const hasBlockedOther = Boolean(
    recipientUid && myBlockedList.includes(recipientUid)
  );
  const otherBlockedList = [
    ...new Set([
      ...(Array.isArray(otherProfile?.blockedUsers)
        ? otherProfile.blockedUsers
        : []),
      ...(Array.isArray(otherProfile?.blockedUids)
        ? otherProfile.blockedUids
        : []),
    ]),
  ];
  const blockedByOther = Boolean(
    currentUid && otherBlockedList.includes(currentUid)
  );
  const isConversationBlocked = hasBlockedOther || blockedByOther;

  useEffect(() => {
    if (!isOpen || !application?.id) {
      setMessages([]);
      setError('');
      setDraftText('');
      setPendingImage(null);
      setLightboxImageUrl('');
      setMenuOpen(false);
      setReportModalOpen(false);
      setOtherProfile(null);
      return undefined;
    }

    setLoading(true);
    setError('');
    if (recipientUid) {
      getUserProfile(recipientUid)
        .then((p) => setOtherProfile(p))
        .catch(() => setOtherProfile(null));
    }
    const unsub = subscribeApplicationMessages(
      application.id,
      (list) => {
        setMessages(list);
        setLoading(false);
      },
      (err) => {
        setError(err?.message || 'Could not load chat messages.');
        setLoading(false);
      }
    );
    return () => unsub?.();
  }, [isOpen, application?.id]);

  const hasUnreadForChat = Array.isArray(notifications)
    ? notifications.some(
        (n) =>
          !n.read &&
          n.type === NOTIFICATION_TYPES.NEW_MESSAGE &&
          n.applicationId === application?.id &&
          n.userId === currentUid
      )
    : true;

  useEffect(() => {
    if (!isOpen || !application?.id || !currentUid || !hasUnreadForChat) {
      return;
    }
    markChatNotificationsRead(currentUid, application.id, notifications).catch(
      () => {}
    );
  }, [isOpen, application?.id, currentUid, hasUnreadForChat, notifications]);

  useEffect(() => {
    if (!isOpen || !application?.id || !currentUid || messages.length === 0) {
      return;
    }
    const hasUnseen = messages.some(
      (m) =>
        m.senderId !== currentUid &&
        (!Array.isArray(m.readBy) || !m.readBy.includes(currentUid))
    );
    if (hasUnseen) {
      markApplicationMessagesSeen(application.id, currentUid).catch(() => {});
    }
  }, [isOpen, application?.id, currentUid, messages]);

  useEffect(() => {
    if (!isOpen) return;
    bottomRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
  }, [isOpen, messages.length]);

  const {
    handleBackdropClick: handleChatBackdropClick,
    handleContentClick: handleChatContentClick,
  } = useModalBehavior({
    isOpen,
    onClose: () => {
      if (!reportModalOpen && !lightboxImageUrl) {
        onClose?.();
      }
    },
    busy: sending,
  });

  const {
    handleBackdropClick: handleReportBackdropClick,
    handleContentClick: handleReportContentClick,
  } = useModalBehavior({
    isOpen: reportModalOpen,
    onClose: () => setReportModalOpen(false),
    initialFocusRef: reportNoteRef,
    busy: reportBusy,
  });

  const {
    handleBackdropClick: handleLightboxBackdropClick,
    handleContentClick: handleLightboxContentClick,
  } = useModalBehavior({
    isOpen: Boolean(lightboxImageUrl),
    onClose: () => setLightboxImageUrl(''),
  });

  if (!isOpen || !application) return null;

  async function handleImageSelect(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const compressedDataUrl = await compressChatImageFile(file);
      setPendingImage({
        file,
        compressedDataUrl,
        name: file.name || 'image.jpg',
      });
    } catch (err) {
      setPendingImage(null);
      setError(err.message || 'Please choose a valid image file.');
    }
  }

  async function submitMessage() {
    const clean = draftText.trim();
    if ((!clean && !pendingImage) || sending) return;
    setSending(true);
    setError('');
    try {
      await sendApplicationMessage({
        applicationId: application.id,
        senderUid: currentUid,
        text: clean,
        imageFile: pendingImage?.file || null,
        compressedImageDataUrl: pendingImage?.compressedDataUrl || '',
        recipientUid,
        taskTitle: task?.title || '',
        gigId: task?.id || application?.taskId || '',
      });
      setDraftText('');
      setPendingImage(null);
    } catch (err) {
      setError(err.message || 'Could not send message.');
    } finally {
      setSending(false);
    }
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    submitMessage();
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitMessage();
    }
  }

  async function handleToggleBlock() {
    if (!currentUid || !recipientUid || blockingBusy) return;
    setBlockingBusy(true);
    setError('');
    try {
      if (hasBlockedOther) {
        await unblockUser(currentUid, recipientUid);
      } else {
        await blockUser(currentUid, recipientUid);
      }
      await refreshProfile(currentUid);
      setMenuOpen(false);
    } catch (err) {
      setError(err.message || 'Could not update block status.');
    } finally {
      setBlockingBusy(false);
    }
  }

  function openReportModal() {
    setMenuOpen(false);
    setReportReason(USER_REPORT_REASONS[0]);
    setReportNote('');
    setReportDone(false);
    setReportError('');
    setReportModalOpen(true);
  }

  async function handleReportSubmit(e) {
    e.preventDefault();
    if (!currentUid || !recipientUid || reportBusy || reportLockRef.current) return;
    reportLockRef.current = true;
    setReportBusy(true);
    setReportError('');
    try {
      await createUserReport({
        reporterId: currentUid,
        reportedUserId: recipientUid,
        chatId: application.id,
        reason: reportReason,
        note: reportNote,
      });
      setReportDone(true);
    } catch (err) {
      setReportError(err.message || 'Could not submit report.');
    } finally {
      reportLockRef.current = false;
      setReportBusy(false);
    }
  }

  const canSubmit = Boolean(
    !isConversationBlocked && (draftText.trim() || pendingImage)
  );

  return (
    <>
      <div
        className="chat-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label={`Chat with ${otherName}`}
        onClick={handleChatBackdropClick}
      >
        <div className="chat-drawer" onClick={handleChatContentClick}>
          <div className="chat-drawer__header">
            <div className="chat-drawer__title-wrap">
              <h2 className="chat-drawer__other-name">{otherName}</h2>
              <p className="text-small text-muted chat-drawer__gig-title">
                {gigTitle}
              </p>
            </div>
            <div className="chat-drawer__header-actions">
              {recipientUid && (
                <div className="chat-menu" ref={menuRef}>
                  <button
                    type="button"
                    className="niva-btn niva-btn--ghost niva-btn--sm"
                    aria-label="Chat options"
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                    onClick={() => setMenuOpen((prev) => !prev)}
                  >
                    <MoreVertical size={18} strokeWidth={2} />
                  </button>
                  {menuOpen && (
                    <div
                      className="chat-menu__dropdown"
                      role="menu"
                      aria-label="Chat moderation actions"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        className="chat-menu__item"
                        onClick={openReportModal}
                      >
                        <Flag size={15} strokeWidth={2} aria-hidden="true" />
                        <span>Report user</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="chat-menu__item chat-menu__item--danger"
                        disabled={blockingBusy}
                        onClick={handleToggleBlock}
                      >
                        <ShieldBan size={15} strokeWidth={2} aria-hidden="true" />
                        <span>
                          {hasBlockedOther ? 'Unblock user' : 'Block user'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              )}
              <button
                type="button"
                className="niva-btn niva-btn--ghost niva-btn--sm"
                onClick={onClose}
                aria-label="Close chat"
              >
                <X size={20} strokeWidth={2} />
              </button>
            </div>
          </div>

          <div className="chat-drawer__body">
            {loading ? (
              <p className="text-muted text-small">Loading messages…</p>
            ) : messages.length === 0 ? (
              <div className="chat-drawer__empty">
                <MessageSquare size={28} strokeWidth={1.8} color="#4F6D4B" />
                <p className="text-small text-muted">
                  No messages yet. Say hello to coordinate timing, requirements, or
                  delivery details.
                </p>
              </div>
            ) : (
              <div className="chat-drawer__list">
                {(() => {
                  const lastSeenOwnMessageId =
                    [...messages]
                      .reverse()
                      .find(
                        (m) =>
                          m.senderId === currentUid &&
                          ((Array.isArray(m.readBy) &&
                            recipientUid &&
                            m.readBy.includes(recipientUid)) ||
                            Boolean(m.seenAt))
                      )?.id || null;

                  return messages.map((msg) => {
                    const isOwn = msg.senderId === currentUid;
                    const timeLabel = msg.createdAt
                      ? formatRelativeTime(msg.createdAt) || 'Just now'
                      : 'Just now';
                    const isLastSeen =
                      isOwn && msg.id === lastSeenOwnMessageId;

                    return (
                      <div
                        key={msg.id}
                        className={`chat-msg ${
                          isOwn ? 'chat-msg--own' : 'chat-msg--other'
                        }`}
                      >
                        <div
                          className={`chat-msg__bubble ${
                            msg.imageUrl ? 'chat-msg__bubble--media' : ''
                          }`}
                        >
                          {msg.imageUrl && (
                            <button
                              type="button"
                              className="chat-msg__image-btn"
                              aria-label="View full image"
                              onClick={() => setLightboxImageUrl(msg.imageUrl)}
                            >
                              <img
                                src={msg.imageUrl}
                                alt="Chat attachment"
                                className="chat-msg__image"
                              />
                            </button>
                          )}
                          {msg.text && <span>{msg.text}</span>}
                        </div>
                        <span className="chat-msg__time">
                          {timeLabel}
                          {isLastSeen && (
                            <span className="chat-msg__seen"> · Seen</span>
                          )}
                        </span>
                      </div>
                    );
                  });
                })()}
                <div ref={bottomRef} />
              </div>
            )}
          </div>

          {error && (
            <div className="notice notice--error chat-drawer__error" role="alert">
              {error}
            </div>
          )}

          {pendingImage && (
            <div
              className="chat-drawer__preview"
              aria-label="Selected image preview"
            >
              <img
                src={pendingImage.compressedDataUrl}
                alt={pendingImage.name}
                className="chat-drawer__preview-img"
              />
              <span className="text-small text-muted chat-drawer__preview-name">
                {pendingImage.name}
              </span>
              <button
                type="button"
                className="chat-drawer__preview-remove"
                aria-label="Remove image"
                onClick={() => setPendingImage(null)}
              >
                <X size={16} strokeWidth={2} />
              </button>
            </div>
          )}

          {isConversationBlocked && (
            <div className="chat-drawer__blocked-notice" role="status">
              <span className="text-small">
                {hasBlockedOther
                  ? 'You blocked this user. Unblock to send messages.'
                  : 'Messaging is unavailable because this conversation is blocked.'}
              </span>
              {hasBlockedOther && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={blockingBusy}
                  onClick={handleToggleBlock}
                >
                  Unblock user
                </Button>
              )}
            </div>
          )}

          <form className="chat-drawer__composer" onSubmit={handleFormSubmit}>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              aria-label="Choose image to send"
              style={{ display: 'none' }}
              disabled={isConversationBlocked}
              onChange={handleImageSelect}
            />
            <button
              type="button"
              className="chat-drawer__attach-btn"
              aria-label="Attach image"
              disabled={isConversationBlocked}
              onClick={() => fileInputRef.current?.click()}
            >
              <Paperclip size={18} strokeWidth={2} />
            </button>
            <textarea
              className="niva-input chat-drawer__input"
              rows={2}
              maxLength={1000}
              aria-label="Message"
              disabled={isConversationBlocked}
              placeholder={
                isConversationBlocked
                  ? 'Messaging is disabled.'
                  : `Message ${otherName}… (Enter to send, Shift+Enter for new line)`
              }
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              onKeyDown={handleKeyDown}
            />
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={sending}
              disabled={!canSubmit}
            >
              <Send size={16} strokeWidth={2} />
              <span>Send</span>
            </Button>
          </form>
        </div>
      </div>

      {reportModalOpen && (
        <div
          className="drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Report ${otherName}`}
          onClick={handleReportBackdropClick}
        >
          <form
            className="drawer-panel stack-md"
            onSubmit={handleReportSubmit}
            onClick={handleReportContentClick}
          >
            <div className="row-between">
              <h2>Report {otherName}</h2>
              <button
                type="button"
                className="niva-btn niva-btn--ghost niva-btn--sm"
                aria-label="Close report dialog"
                onClick={() => setReportModalOpen(false)}
              >
                <X size={20} strokeWidth={2} />
              </button>
            </div>

            {reportDone ? (
              <div className="stack-md">
                <div className="notice notice--success" role="status">
                  <Check size={16} strokeWidth={2} />
                  <span>Thanks, your report has been submitted for review.</span>
                </div>
                <div className="row-end">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => setReportModalOpen(false)}
                  >
                    Done
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <div className="niva-field">
                  <span className="niva-label">Reason</span>
                  <div className="row-wrap" style={{ gap: '8px' }}>
                    {USER_REPORT_REASONS.map((reason) => {
                      const active = reportReason === reason;
                      return (
                        <button
                          key={reason}
                          type="button"
                          className={`niva-chip ${
                            active ? 'niva-chip--active' : ''
                          }`}
                          aria-pressed={active}
                          onClick={() => setReportReason(reason)}
                        >
                          {reason}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <Input
                  id={`chat-report-note-${application.id}`}
                  as="textarea"
                  label="Note (optional)"
                  inputRef={reportNoteRef}
                  placeholder="Share brief context from this chat…"
                  maxLength={600}
                  value={reportNote}
                  onChange={(e) => setReportNote(e.target.value)}
                />

                {reportError && (
                  <div className="notice notice--error" role="alert">
                    {reportError}
                  </div>
                )}

                <div className="row-wrap" style={{ justifyContent: 'flex-end' }}>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={reportBusy}
                    onClick={() => setReportModalOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    aria-busy={reportBusy}
                    disabled={reportBusy}
                  >
                    {reportBusy ? 'Submitting...' : 'Submit report'}
                  </Button>
                </div>
              </>
            )}
          </form>
        </div>
      )}

      {lightboxImageUrl && (
        <div
          className="chat-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
          onClick={handleLightboxBackdropClick}
        >
          <button
            type="button"
            className="chat-lightbox__close"
            aria-label="Close image preview"
            onClick={() => setLightboxImageUrl('')}
          >
            <X size={22} strokeWidth={2} />
          </button>
          <img
            src={lightboxImageUrl}
            alt="Full chat image"
            className="chat-lightbox__img"
            onClick={handleLightboxContentClick}
          />
        </div>
      )}
    </>
  );
}
