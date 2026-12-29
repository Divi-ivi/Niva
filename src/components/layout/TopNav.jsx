import { Moon, Sun } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { isAdminUser } from '../../utils/admin';
import { Logo } from '../ui/Logo';
import { NotificationBell } from './NotificationBell';

export function TopNav() {
  const {
    user,
    unreadPosterChatCount = 0,
    unreadWorkerChatCount = 0,
  } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const isVerifiedUser = Boolean(user?.emailVerified);

  const navClass = ({ isActive }) =>
    `top-nav__link ${isActive ? 'top-nav__link--active' : ''}`.trim();

  const themeToggleBtn = (
    <button
      type="button"
      className="theme-toggle-btn"
      onClick={toggleTheme}
      aria-label="Toggle theme"
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      {isDark ? (
        <Sun size={18} strokeWidth={2} aria-hidden="true" />
      ) : (
        <Moon size={18} strokeWidth={2} aria-hidden="true" />
      )}
    </button>
  );

  return (
    <header className="top-nav">
      <div className="container top-nav__inner">
        <Logo to={user ? (isVerifiedUser ? '/tasks' : '/verify-email') : '/'} />

        {!user ? (
          <>
            <nav className="top-nav__links top-nav__desktop-only" aria-label="Main navigation">
              <Link to="/#how-it-works" className="top-nav__link">
                How it works
              </Link>
              <NavLink to="/safety" className={navClass}>
                Safety
              </NavLink>
              <NavLink to="/login" className={navClass}>
                Login
              </NavLink>
              <Link to="/signup" className="top-nav__pill">
                Sign up
              </Link>
              {themeToggleBtn}
            </nav>

            <nav className="top-nav__mobile-guest" aria-label="Guest navigation">
              {themeToggleBtn}
              <NavLink to="/safety" className={navClass}>
                Safety
              </NavLink>
              <NavLink to="/login" className={navClass}>
                Login
              </NavLink>
              <Link to="/signup" className="top-nav__pill">
                Sign up
              </Link>
            </nav>
          </>
        ) : (
          <div className="top-nav__right">
            <nav className="top-nav__links top-nav__desktop-only" aria-label="App navigation">
              {isVerifiedUser ? (
                <>
                  <NavLink to="/tasks" end className={navClass}>
                    Browse
                  </NavLink>
                  <NavLink to="/tasks/new" className={navClass}>
                    Post gig
                  </NavLink>
                  <NavLink to="/my-tasks" className={navClass}>
                    <span>Posted</span>
                    {unreadPosterChatCount > 0 && (
                      <span
                        className="nav-unread-badge"
                        title={`${unreadPosterChatCount} unread chat messages`}
                        aria-hidden="true"
                      >
                        {unreadPosterChatCount}
                      </span>
                    )}
                  </NavLink>
                  <NavLink to="/my-applications" className={navClass}>
                    <span>Applied</span>
                    {unreadWorkerChatCount > 0 && (
                      <span
                        className="nav-unread-badge"
                        title={`${unreadWorkerChatCount} unread chat messages`}
                        aria-hidden="true"
                      >
                        {unreadWorkerChatCount}
                      </span>
                    )}
                  </NavLink>
                  <NavLink to={`/profile/${user.uid}`} className={navClass}>
                    Profile
                  </NavLink>
                  {isAdminUser(user) && (
                    <NavLink to="/admin" className={navClass}>
                      Admin
                    </NavLink>
                  )}
                </>
              ) : (
                <NavLink to="/verify-email" className={navClass}>
                  Verify email
                </NavLink>
              )}
            </nav>

            {themeToggleBtn}
            {isVerifiedUser && <NotificationBell />}
          </div>
        )}
      </div>
    </header>
  );
}
