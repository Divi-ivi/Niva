import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { BottomNav } from './BottomNav';
import { TopNav } from './TopNav';

export function PageShell({
  children,
  hasStickyCta = false,
  hideBottomNav = false,
  showFooter = true,
}) {
  const { user, role, isDemoMode } = useAuth();
  const hasBottomNav = Boolean(user && role && !hideBottomNav);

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
              niva MVP · Payments are simulated only; no real money moves.
              {isDemoMode ? ' · Local demo storage active.' : ''}
            </span>
            <div className="row-wrap" style={{ gap: '16px', marginLeft: 'auto' }}>
              <Link to="/safety" className="text-small">
                Safety guide
              </Link>
              <Link to="/coming-soon" className="text-small">
                Coming Soon
              </Link>
            </div>
          </div>
        </footer>
      )}
      {hasBottomNav && <BottomNav />}
    </div>
  );
}
