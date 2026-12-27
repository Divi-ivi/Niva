import { MessageSquare, Paperclip, Send, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { compressChatImageFile } from '../../services/attachmentService';
import {
  sendApplicationMessage,
  subscribeApplicationMessages,
} from '../../services/chatService';
import {
  markChatNotificationsRead,
  NOTIFICATION_TYPES,
} from '../../services/notificationService';
import { formatRelativeTime } from '../../utils/format';
import { Button } from '../ui/Button';

export function GigChatDrawer({
  isOpen,
  onClose,
  application,
  task = null,
  currentUid,
  viewerRole = 'worker', // 'poster' | 'worker'
  notifications = null,
}) {
  const [messages, setMessages] = useState([]);
  const [draftText, setDraftText] = useState('');
  const [pendingImage, setPendingImage] = useState(null);
  const [lightboxImageUrl, setLightboxImageUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);
  const fileInputRef = useRef(null);

  const otherName =
    viewerRole === 'poster'
      ? application?.workerName || 'Helper'
      : task?.posterName || application?.posterName || 'Poster';
  const recipientUid =
    viewerRole === 'poster'
      ? application?.workerId || ''
      : application?.posterId || task?.posterId || '';
  const gigTitle = task?.title || 'Gig conversation';

  useEffect(() => {
    if (!isOpen || !application?.id) {
      setMessages([]);
      setError('');
      setDraftText('');
      setPendingImage(null);
      setLightboxImageUrl('');
      return undefined;
    }

    setLoading(true);
    setError('');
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
    if (!isOpen) return;
    bottomRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
  }, [isOpen, messages.length]);

  useEffect(() => {
    if (!lightboxImageUrl) return undefined;
    function handleEsc(e) {
      if (e.key === 'Escape') setLightboxImageUrl('');
    }
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [lightboxImageUrl]);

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

  const canSubmit = Boolean(draftText.trim() || pendingImage);

  return (
    <>
      <div
        className="chat-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label={`Chat with ${otherName}`}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose?.();
        }}
      >
        <div className="chat-drawer">
          <div className="chat-drawer__header">
            <div className="chat-drawer__title-wrap">
              <h2 className="chat-drawer__other-name">{otherName}</h2>
              <p className="text-small text-muted chat-drawer__gig-title">
                {gigTitle}
              </p>
            </div>
            <button
              type="button"
              className="niva-btn niva-btn--ghost niva-btn--sm"
              onClick={onClose}
              aria-label="Close chat"
            >
              <X size={20} strokeWidth={2} />
            </button>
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
                {messages.map((msg) => {
                  const isOwn = msg.senderId === currentUid;
                  const timeLabel = msg.createdAt
                    ? formatRelativeTime(msg.createdAt) || 'Just now'
                    : 'Just now';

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
                      <span className="chat-msg__time">{timeLabel}</span>
                    </div>
                  );
                })}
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

          <form className="chat-drawer__composer" onSubmit={handleFormSubmit}>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              aria-label="Choose image to send"
              style={{ display: 'none' }}
              onChange={handleImageSelect}
            />
            <button
              type="button"
              className="chat-drawer__attach-btn"
              aria-label="Attach image"
              onClick={() => fileInputRef.current?.click()}
            >
              <Paperclip size={18} strokeWidth={2} />
            </button>
            <textarea
              className="niva-input chat-drawer__input"
              rows={2}
              maxLength={1000}
              aria-label="Message"
              placeholder={`Message ${otherName}… (Enter to send, Shift+Enter for new line)`}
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

      {lightboxImageUrl && (
        <div
          className="chat-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxImageUrl('');
          }}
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
          />
        </div>
      )}
    </>
  );
}
