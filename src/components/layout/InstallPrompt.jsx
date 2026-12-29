import { Download, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useInstallPrompt } from '../../hooks/useInstallPrompt';
import { Button } from '../ui/Button';

export function InstallPrompt() {
  const { user } = useAuth();
  const {
    canInstall,
    canInstallNative,
    isIosSafari,
    isStandalone,
    isDismissed,
    triggerInstall,
    dismissPrompt,
  } = useInstallPrompt();
  const [showIosHint, setShowIosHint] = useState(false);

  if (isStandalone || isDismissed || !canInstall) {
    return null;
  }

  async function handleInstallClick() {
    const res = await triggerInstall();
    if (res?.iosHint) {
      setShowIosHint(true);
    }
  }

  return (
    <div
      className={`install-banner ${user ? 'install-banner--with-nav' : ''}`}
      role="region"
      aria-label="Install Niva app"
    >
      <div className="install-banner__copy">
        <div className="install-banner__title-row">
          <Download size={16} strokeWidth={2} color="#4F6D4B" aria-hidden="true" />
          <strong>Install Niva</strong>
        </div>
        {(isIosSafari || showIosHint) && (
          <p className="text-small text-muted">
            On iPhone: Share → Add to Home Screen
          </p>
        )}
      </div>

      <div className="install-banner__actions">
        {canInstallNative ? (
          <Button variant="primary" size="sm" onClick={handleInstallClick}>
            Install
          </Button>
        ) : (
          isIosSafari &&
          !showIosHint && (
            <Button variant="primary" size="sm" onClick={handleInstallClick}>
              How to install
            </Button>
          )
        )}

        <button
          type="button"
          className="install-banner__close"
          onClick={dismissPrompt}
          aria-label="Dismiss install prompt"
          title="Dismiss"
        >
          <X size={16} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
