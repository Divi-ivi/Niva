import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ROLES } from '../utils/constants';

export function ProtectedRoute({
  children,
  guestOnly = false,
  requireAuth = false,
  allowedRoles = null,
}) {
  const { user, profile, role, loading, profileLoading } = useAuth();
  const location = useLocation();

  if (loading || (user && profileLoading && !profile)) {
    return (
      <div className="container" style={{ padding: '48px 16px', textAlign: 'center' }}>
        <p className="text-muted">Loading niva…</p>
      </div>
    );
  }

  if (guestOnly && user && profile) {
    const dest = role === ROLES.POSTER ? '/my-tasks' : '/tasks';
    return <Navigate to={dest} replace />;
  }

  if (requireAuth && !user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (allowedRoles && user && role && !allowedRoles.includes(role)) {
    const fallback = role === ROLES.POSTER ? '/my-tasks' : '/tasks';
    return <Navigate to={fallback} replace />;
  }

  return children;
}
