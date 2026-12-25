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
  const { user } = useAuth();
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
        <ClipboardList size={20} strokeWidth={2} />
        <span>Posted</span>
      </NavLink>
      <NavLink to="/my-applications" className={itemClass}>
        <Briefcase size={20} strokeWidth={2} />
        <span>Applied</span>
      </NavLink>
      <NavLink to={`/profile/${user.uid}`} className={itemClass}>
        <User size={20} strokeWidth={2} />
        <span>Profile</span>
      </NavLink>
    </nav>
  );
}
