import {
  Briefcase,
  ClipboardList,
  FilePlus2,
  Search,
  User,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export function BottomNav() {
  const {
    user,
    unreadPosterChatCount = 0,
    unreadWorkerChatCount = 0,
  } = useAuth();
  if (!user || !user.emailVerified) return null;

  const itemClass = ({ isActive }) =>
    `bottom-nav__item ${isActive ? 'bottom-nav__item--active' : ''}`.trim();

  return (
    <nav className="bottom-nav" aria-label="App mobile navigation">
      <NavLink to="/tasks" end className={itemClass}>
        <Search size={20} strokeWidth={2} />
        <span>Browse</span>
      </NavLink>
      <NavLink to="/tasks/new" className={itemClass}>
        <FilePlus2 size={20} strokeWidth={2} />
        <span>Post</span>
      </NavLink>
      <NavLink to="/my-tasks" className={itemClass}>
        <span className="bottom-nav__icon-wrap">
          <ClipboardList size={20} strokeWidth={2} />
          {unreadPosterChatCount > 0 && (
            <span className="bottom-nav__unread-dot" aria-hidden="true">
              {unreadPosterChatCount > 9 ? '9+' : unreadPosterChatCount}
            </span>
          )}
        </span>
        <span>Posted</span>
      </NavLink>
      <NavLink to="/my-applications" className={itemClass}>
        <span className="bottom-nav__icon-wrap">
          <Briefcase size={20} strokeWidth={2} />
          {unreadWorkerChatCount > 0 && (
            <span className="bottom-nav__unread-dot" aria-hidden="true">
              {unreadWorkerChatCount > 9 ? '9+' : unreadWorkerChatCount}
            </span>
          )}
        </span>
        <span>Applied</span>
      </NavLink>
      <NavLink to={`/profile/${user.uid}`} className={itemClass}>
        <User size={20} strokeWidth={2} />
        <span>Profile</span>
      </NavLink>
    </nav>
  );
}
