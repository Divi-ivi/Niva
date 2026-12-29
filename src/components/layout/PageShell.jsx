import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { BottomNav } from './BottomNav';
import { FeedbackModal } from './FeedbackModal';
import { TopNav } from './TopNav';

export function PageShell({
  children,
  hasStickyCta = false,
  hideBottomNav = false,
  showFooter = true,
}) {
  const { user, isDemoMode } = useAuth();
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState(false);
  const hasBottomNav = Boolean(user && !hideBottomNav);

  useEffect(() => {
    if (!feedbackToast) return undefined;
    const timer = setTimeout(() => setFeedbackToast(false), 3500);
    return () => clearTimeout(timer);
  }, [feedbackToast]);

  const mainClasses = [
    'page-main',
    hasBottomNav ? 'page-main--with-bottom-nav' : '',
    hasStickyCta ? 'page-main--with-sticky' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="page-shell">
      <TopNav />
      <main className={mainClasses}>
        <div className="container">{children}</div>
      </main>
      {showFooter && (
        <footer
          className={`site-footer ${hasBottomNav ? 'site-footer--with-bottom-nav' : ''}`}
        >
          <div className="container row-between" style={{ flexWrap: 'wrap' }}>
            <span className="text-muted">
              niva · Work that fits your life
              {isDemoMode ? ' · Local preview mode.' : ''}
            </span>
            <div className="row-wrap" style={{ gap: '16px', marginLeft: 'auto' }}>
              <Link to="/safety" className="text-small">
                Safety
              </Link>
              <Link to="/coming-soon" className="text-small">
                Coming Soon
              </Link>
              <button
                type="button"
                className="footer-link-btn text-small"
                onClick={() => setFeedbackOpen(true)}
              >
                Feedback
              </button>
            </div>
          </div>
        </footer>
      )}
      {feedbackToast && (
        <div className="feedback-toast" role="status">
          Thanks for the feedback!
        </div>
      )}
      <FeedbackModal
        isOpen={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        onSubmitted={() => setFeedbackToast(true)}
      />
      {hasBottomNav && <BottomNav />}
    </div>
  );
}
