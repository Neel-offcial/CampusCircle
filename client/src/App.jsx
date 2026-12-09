import React, { lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from './context/AuthContext';

import Layout from './components/Layout';
import MandatoryAuthModal from './components/MandatoryAuthModal';
import InstallAppBanner from './components/InstallAppBanner';
import OnboardingOverlay from './components/OnboardingOverlay';

const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const GroupsPage = lazy(() => import('./pages/GroupsPage'));
const ExploreGroupsPage = lazy(() => import('./pages/ExploreGroupsPage'));
const GroupDetailPage = lazy(() => import('./pages/GroupDetailPage'));
const AssignmentsPage = lazy(() => import('./pages/AssignmentsPage'));
const GpaPredictorPage = lazy(() => import('./pages/GpaPredictorPage'));
const AttendancePage = lazy(() => import('./pages/AttendancePage'));
const AcademicCalendarPage = lazy(() => import('./pages/AcademicCalendarPage'));
const ConfessionsPage = lazy(() => import('./pages/ConfessionsPage'));
const CampusPulsePage = lazy(() => import('./pages/CampusPulsePage'));
const MarketplacePage = lazy(() => import('./pages/MarketplacePage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));

function LoadingScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-xs text-slate-400">
      Loading CampusCircle...
    </div>
  );
}

function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingScreen />;
  if (!isAuthenticated) {
    const redirect = encodeURIComponent(`${location.pathname}${location.search || ''}`);
    return <Navigate to={`/login?redirect=${redirect}`} replace />;
  }
  return children;
}

function GuestPreviewRoute({ children }) {
  const { loading, guestSessionReady } = useAuth();
  if (loading || !guestSessionReady) return <LoadingScreen />;
  return children;
}

export default function App() {
  const {
    isAuthenticated,
    loading,
    guestExpired,
    authGateOpen,
    authGateReason,
    closeAuthGate
  } = useAuth();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const rawRedirect = searchParams.get('redirect') || '/';
  const safeRedirect =
    rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : '/';

  const isAuthPage =
    location.pathname === '/login' ||
    location.pathname === '/register' ||
    location.pathname === '/forgot-password';

  const showAuthModal =
    !loading && !isAuthenticated && !isAuthPage && (guestExpired || authGateOpen);

  return (
    <>
      <Suspense fallback={<LoadingScreen />}>
        <Routes>
          <Route
            path="/login"
            element={isAuthenticated ? <Navigate to={safeRedirect} replace /> : <LoginPage />}
          />
          <Route
            path="/register"
            element={isAuthenticated ? <Navigate to={safeRedirect} replace /> : <RegisterPage />}
          />
          <Route
            path="/forgot-password"
            element={isAuthenticated ? <Navigate to={safeRedirect} replace /> : <ForgotPasswordPage />}
          />

          <Route
            path="/"
            element={
              <GuestPreviewRoute>
                <Layout />
              </GuestPreviewRoute>
            }
          >
            {/* Publicly previewable during 15s guest window (writes enforced on server) */}
            <Route index element={<CampusPulsePage />} />
            <Route path="feed" element={<CampusPulsePage />} />
            <Route path="my-tab" element={<DashboardPage />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="marketplace" element={<MarketplacePage />} />

            {/* Strictly authenticated routes */}
            <Route path="groups" element={<ProtectedRoute><GroupsPage /></ProtectedRoute>} />
            <Route path="groups/:groupId" element={<ProtectedRoute><GroupDetailPage /></ProtectedRoute>} />
            <Route path="explore" element={<ProtectedRoute><ExploreGroupsPage /></ProtectedRoute>} />
            <Route path="assignments" element={<ProtectedRoute><AssignmentsPage /></ProtectedRoute>} />
            <Route path="gpa-predictor" element={<ProtectedRoute><GpaPredictorPage /></ProtectedRoute>} />
            <Route path="attendance" element={<ProtectedRoute><AttendancePage /></ProtectedRoute>} />
            <Route path="academic-calendar" element={<ProtectedRoute><AcademicCalendarPage /></ProtectedRoute>} />
            <Route path="confessions" element={<ProtectedRoute><ConfessionsPage /></ProtectedRoute>} />
            <Route path="settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>

      <MandatoryAuthModal
        isOpen={showAuthModal}
        isMandatory={guestExpired}
        reason={authGateReason}
        onClose={closeAuthGate}
      />

      <OnboardingOverlay />

      <InstallAppBanner suppressed={showAuthModal} />
    </>
  );
}
