import { useEffect, useState } from 'react';

export const INSTALL_DISMISSED_KEY = 'niva_install_dismissed';

let deferredPrompt = null;
const listeners = new Set();

function checkStandalone() {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
        window.navigator?.standalone === true
    );
  } catch {
    return false;
  }
}

function checkIosSafari() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos = /iphone|ipad|ipod/i.test(ua);
  const isOtherBrowser = /crios|fxios|edgios|opios/i.test(ua);
  return isIos && !isOtherBrowser;
}

function readDismissed() {
  if (typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(INSTALL_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

function emit() {
  const snapshot = {
    deferredPrompt,
    isStandalone: checkStandalone(),
    isIosSafari: checkIosSafari(),
    isDismissed: readDismissed(),
  };
  listeners.forEach((cb) => cb(snapshot));
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event;
    emit();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    emit();
  });
}

export function __resetInstallPromptForTests() {
  deferredPrompt = null;
  emit();
}

export function useInstallPrompt() {
  const [state, setState] = useState(() => ({
    deferredPrompt,
    isStandalone: checkStandalone(),
    isIosSafari: checkIosSafari(),
    isDismissed: readDismissed(),
  }));

  useEffect(() => {
    listeners.add(setState);
    emit();
    return () => {
      listeners.delete(setState);
    };
  }, []);

  const canInstallNative = Boolean(state.deferredPrompt) && !state.isStandalone;
  const showIosFallback = state.isIosSafari && !state.isStandalone && !canInstallNative;
  const canInstall = canInstallNative || showIosFallback;

  async function triggerInstall() {
    if (deferredPrompt) {
      const promptEvent = deferredPrompt;
      deferredPrompt = null;
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice.catch(() => ({ outcome: 'dismissed' }));
      emit();
      return { outcome: choice?.outcome || 'dismissed', iosHint: false };
    }
    if (state.isIosSafari) {
      return { outcome: 'ios_hint', iosHint: true };
    }
    return { outcome: 'unavailable', iosHint: false };
  }

  function dismissPrompt() {
    try {
      localStorage.setItem(INSTALL_DISMISSED_KEY, '1');
    } catch {
      // ignore storage failure
    }
    emit();
  }

  return {
    canInstall,
    canInstallNative,
    isIosSafari: showIosFallback,
    isStandalone: state.isStandalone,
    isDismissed: state.isDismissed,
    triggerInstall,
    dismissPrompt,
  };
}
