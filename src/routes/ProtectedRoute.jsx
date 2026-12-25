import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function ProtectedRoute({
  children,
  guestOnly = false,
  requireAuth = false,
  requireVerifiedEmail = true,
}) {
  const { user, profile, loading, profileLoading } = useAuth();
  const location = useLocation();

  if (loading || (user && profileLoading && !profile)) {
    return (
      <div className="container" style={{ padding: '48px 16px', textAlign: 'center' }}>
        <p className="text-muted">Loading niva…</p>
      </div>
    );
  }

  const isEmailVerified = Boolean(user?.emailVerified);

  if (guestOnly && user) {
    if (!isEmailVerified) {
      return <Navigate to="/verify-email" replace />;
    }
    if (profile) {
      return <Navigate to="/tasks" replace />;
    }
  }

  if (requireAuth && !user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (requireAuth && requireVerifiedEmail && user && !isEmailVerified) {
    return (
      <Navigate
        to="/verify-email"
        state={{ from: location.pathname }}
        replace
      />
    );
  }

  return children;
}
