import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { isAdminUser } from '../../utils/admin';
import { Logo } from '../ui/Logo';
import { NotificationBell } from './NotificationBell';

export function TopNav() {
  const { user } = useAuth();
  const isVerifiedUser = Boolean(user?.emailVerified);

  const navClass = ({ isActive }) =>
    `top-nav__link ${isActive ? 'top-nav__link--active' : ''}`.trim();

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
            </nav>

            <nav className="top-nav__mobile-guest" aria-label="Guest navigation">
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
                    Posted
                  </NavLink>
                  <NavLink to="/my-applications" className={navClass}>
                    Applied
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

            {isVerifiedUser && <NotificationBell />}
          </div>
        )}
      </div>
    </header>
  );
}
