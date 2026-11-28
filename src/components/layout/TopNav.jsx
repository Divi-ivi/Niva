import { LogOut, Shield } from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ROLES } from '../../utils/constants';
import { Logo } from '../ui/Logo';

export function TopNav() {
  const { user, role, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  const navClass = ({ isActive }) =>
    `top-nav__link ${isActive ? 'top-nav__link--active' : ''}`.trim();

  return (
    <header className="top-nav">
      <div className="container top-nav__inner">
        <Logo to={user ? (role === ROLES.POSTER ? '/my-tasks' : '/tasks') : '/'} />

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
          <>
            <nav className="top-nav__links top-nav__desktop-only" aria-label="App navigation">
              {role === ROLES.WORKER ? (
                <>
                  <NavLink to="/tasks" className={navClass}>
                    Browse
                  </NavLink>
                  <NavLink to="/my-applications" className={navClass}>
                    Applications
                  </NavLink>
                  <NavLink to={`/profile/${user.uid}`} className={navClass}>
                    Profile
                  </NavLink>
                </>
              ) : (
                <>
                  <NavLink to="/tasks/new" className={navClass}>
                    Post gig
                  </NavLink>
                  <NavLink to="/my-tasks" className={navClass}>
                    My Tasks
                  </NavLink>
                  <NavLink to={`/profile/${user.uid}`} className={navClass}>
                    Profile
                  </NavLink>
                </>
              )}
              <NavLink to="/safety" className={navClass}>
                Safety
              </NavLink>
              <button
                type="button"
                className="top-nav__link"
                style={{ border: 'none', background: 'transparent', cursor: 'pointer' }}
                onClick={handleLogout}
              >
                <LogOut size={20} strokeWidth={2} />
                Log out
              </button>
            </nav>

            <div className="top-nav__mobile-guest">
              <Link to="/safety" className="top-nav__link" aria-label="Safety guide">
                <Shield size={20} strokeWidth={2} />
              </Link>
              <button
                type="button"
                className="top-nav__link"
                style={{ border: 'none', background: 'transparent', cursor: 'pointer' }}
                onClick={handleLogout}
                aria-label="Log out"
              >
                <LogOut size={20} strokeWidth={2} />
              </button>
            </div>
          </>
        )}
      </div>
    </header>
  );
}
