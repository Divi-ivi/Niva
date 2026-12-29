import { useCallback, useEffect, useRef } from 'react';

let openOverlayCount = 0;
let savedBodyOverflow = '';

export function __resetModalBehaviorForTests() {
  openOverlayCount = 0;
  savedBodyOverflow = '';
  if (typeof document !== 'undefined') {
    document.body.style.overflow = '';
  }
}

export function useModalBehavior({
  isOpen,
  onClose,
  initialFocusRef = null,
  closeOnEscape = true,
  busy = false,
  restoreFocus = true,
}) {
  const onCloseRef = useRef(onClose);
  const busyRef = useRef(busy);
  onCloseRef.current = onClose;
  busyRef.current = busy;

  const previousFocusRef = useRef(null);

  // Lock background scroll cleanly (supports stacked overlays) + restore focus on close
  useEffect(() => {
    if (!isOpen) return undefined;

    if (typeof document !== 'undefined') {
      const active = document.activeElement;
      previousFocusRef.current =
        active && typeof active.focus === 'function' ? active : null;

      if (openOverlayCount === 0) {
        savedBodyOverflow = document.body.style.overflow || '';
        document.body.style.overflow = 'hidden';
      }
      openOverlayCount += 1;
    }

    if (initialFocusRef?.current && typeof initialFocusRef.current.focus === 'function') {
      initialFocusRef.current.focus();
    }

    return () => {
      if (typeof document !== 'undefined') {
        openOverlayCount = Math.max(0, openOverlayCount - 1);
        if (openOverlayCount === 0) {
          document.body.style.overflow = savedBodyOverflow;
        }
      }

      if (restoreFocus) {
        const target = previousFocusRef.current;
        previousFocusRef.current = null;
        if (target && target.isConnected && typeof target.focus === 'function') {
          try {
            target.focus();
          } catch {
            // ignore non-focusable cleanup elements
          }
        }
      } else {
        previousFocusRef.current = null;
      }
    };
  }, [isOpen, initialFocusRef, restoreFocus]);

  // Escape-to-close listener
  useEffect(() => {
    if (!isOpen || !closeOnEscape || typeof document === 'undefined') {
      return undefined;
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape' && !busyRef.current) {
        onCloseRef.current?.();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, closeOnEscape]);

  const handleBackdropClick = useCallback((e) => {
    if (e.target === e.currentTarget && !busyRef.current) {
      onCloseRef.current?.();
    }
  }, []);

  const handleContentClick = useCallback((e) => {
    e.stopPropagation();
  }, []);

  return {
    handleBackdropClick,
    handleContentClick,
  };
}
