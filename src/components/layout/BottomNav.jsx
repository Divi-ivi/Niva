import {
  Briefcase,
  ClipboardList,
  FilePlus2,
  Search,
  User,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ROLES } from '../../utils/constants';

export function BottomNav() {
  const { user, role } = useAuth();
  if (!user || !role) return null;

  const itemClass = ({ isActive }) =>
    `bottom-nav__item ${isActive ? 'bottom-nav__item--active' : ''}`.trim();

  if (role === ROLES.POSTER) {
    return (
      <nav className="bottom-nav" aria-label="Poster navigation">
        <NavLink to="/tasks/new" className={itemClass}>
          <FilePlus2 size={20} strokeWidth={2} />
          <span>Post</span>
        </NavLink>
        <NavLink to="/my-tasks" className={itemClass}>
          <ClipboardList size={20} strokeWidth={2} />
          <span>My Tasks</span>
        </NavLink>
        <NavLink to={`/profile/${user.uid}`} className={itemClass}>
          <User size={20} strokeWidth={2} />
          <span>Profile</span>
        </NavLink>
      </nav>
    );
  }

  return (
    <nav className="bottom-nav" aria-label="Worker navigation">
      <NavLink to="/tasks" className={itemClass}>
        <Search size={20} strokeWidth={2} />
        <span>Browse</span>
      </NavLink>
      <NavLink to="/my-applications" className={itemClass}>
        <Briefcase size={20} strokeWidth={2} />
        <span>Applications</span>
      </NavLink>
      <NavLink to={`/profile/${user.uid}`} className={itemClass}>
        <User size={20} strokeWidth={2} />
        <span>Profile</span>
      </NavLink>
    </nav>
  );
}
