import { useEffect } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigationType,
} from 'react-router-dom';
import { InstallPrompt } from './components/layout/InstallPrompt';
import { OfflineBanner } from './components/layout/OfflineBanner';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { AdminDashboard } from './pages/AdminDashboard';
import { Applicants } from './pages/Applicants';
import { Browse } from './pages/Browse';
import { EditProfile } from './pages/EditProfile';
import { FutureScope } from './pages/FutureScope';
import { Landing } from './pages/Landing';
import { Login } from './pages/Login';
import { MyApplications } from './pages/MyApplications';
import { MyTasks } from './pages/MyTasks';
import { NotFound } from './pages/NotFound';
import { PostTask } from './pages/PostTask';
import { ProfileView } from './pages/ProfileView';
import { ReviewForm } from './pages/ReviewForm';
import { Safety } from './pages/Safety';
import { Signup } from './pages/Signup';
import { TaskDetail } from './pages/TaskDetail';
import { VerifyPhone } from './pages/VerifyPhone';
import { ProtectedRoute } from './routes/ProtectedRoute';

function ProfileIndexRedirect() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={`/profile/${user.uid}`} replace />;
}

function ScrollManager() {
  const { pathname, state } = useLocation();
  const navigationType = useNavigationType();

  useEffect(() => {
    if (pathname === '/tasks' && (navigationType === 'POP' || state?.restoreBrowseScroll)) {
      return;
    }
    if (pathname === '/tasks' && typeof sessionStorage !== 'undefined') {
      try {
        sessionStorage.removeItem('niva_browse_scroll_y');
      } catch {
        // ignore storage errors
      }
    }
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo(0, 0);
    }
  }, [pathname, navigationType, state]);

  return null;
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <OfflineBanner />
          <ScrollManager />
          <Routes>
          {/* 1. Landing */}
          <Route path="/" element={<Landing />} />

          {/* 2. Sign Up (guest) */}
          <Route
            path="/signup"
            element={
              <ProtectedRoute guestOnly>
                <Signup />
              </ProtectedRoute>
            }
          />

          {/* 3. Login (guest) */}
          <Route
            path="/login"
            element={
              <ProtectedRoute guestOnly>
                <Login />
              </ProtectedRoute>
            }
          />

          {/* 4. Verify Account Email */}
          <Route
            path="/verify-phone"
            element={
              <ProtectedRoute requireAuth requireVerifiedEmail={false}>
                <VerifyPhone />
              </ProtectedRoute>
            }
          />
          <Route
            path="/verify-email"
            element={
              <ProtectedRoute requireAuth requireVerifiedEmail={false}>
                <VerifyPhone />
              </ProtectedRoute>
            }
          />

          {/* 5. Browse Tasks */}
          <Route
            path="/tasks"
            element={
              <ProtectedRoute requireAuth>
                <Browse />
              </ProtectedRoute>
            }
          />

          {/* 9. Post a Task — must precede /tasks/:id */}
          <Route
            path="/tasks/new"
            element={
              <ProtectedRoute requireAuth>
                <PostTask />
              </ProtectedRoute>
            }
          />

          {/* 9b. Edit a Task */}
          <Route
            path="/tasks/:id/edit"
            element={
              <ProtectedRoute requireAuth>
                <PostTask />
              </ProtectedRoute>
            }
          />

          {/* 6. Task Detail */}
          <Route
            path="/tasks/:id"
            element={
              <ProtectedRoute requireAuth>
                <TaskDetail />
              </ProtectedRoute>
            }
          />

          {/* 7. Edit Profile — must precede /profile/:id */}
          <Route
            path="/profile/edit"
            element={
              <ProtectedRoute requireAuth>
                <EditProfile />
              </ProtectedRoute>
            }
          />

          <Route
            path="/profile"
            element={
              <ProtectedRoute requireAuth>
                <ProfileIndexRedirect />
              </ProtectedRoute>
            }
          />

          {/* 8. Profile View */}
          <Route
            path="/profile/:id"
            element={
              <ProtectedRoute requireAuth>
                <ProfileView />
              </ProtectedRoute>
            }
          />

          {/* 10. My Posted Gigs */}
          <Route
            path="/my-tasks"
            element={
              <ProtectedRoute requireAuth>
                <MyTasks />
              </ProtectedRoute>
            }
          />

          {/* 11. Applicants */}
          <Route
            path="/my-tasks/:id/applicants"
            element={
              <ProtectedRoute requireAuth>
                <Applicants />
              </ProtectedRoute>
            }
          />

          {/* 12. My Applications */}
          <Route
            path="/my-applications"
            element={
              <ProtectedRoute requireAuth>
                <MyApplications />
              </ProtectedRoute>
            }
          />

          {/* 13. Leave a Review */}
          <Route
            path="/review/:taskId"
            element={
              <ProtectedRoute requireAuth>
                <ReviewForm />
              </ProtectedRoute>
            }
          />

          {/* 14. Safety */}
          <Route path="/safety" element={<Safety />} />

          {/* 14b. Exception-only Admin View (UID gated) */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute requireAuth>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />

          {/* 15. Coming Soon */}
          <Route path="/coming-soon" element={<FutureScope />} />
          <Route path="/future" element={<Navigate to="/coming-soon" replace />} />

          {/* 16. 404 */}
          <Route path="*" element={<NotFound />} />
        </Routes>
        <InstallPrompt />
      </AuthProvider>
    </BrowserRouter>
    </ThemeProvider>
  );
}
