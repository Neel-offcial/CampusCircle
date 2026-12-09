import React from 'react';
import { Routes, Route, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from './context/AuthContext';

import Layout from './components/Layout';
import MandatoryAuthModal from './components/MandatoryAuthModal';
import InstallAppBanner from './components/InstallAppBanner';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import DashboardPage from './pages/DashboardPage';
import GroupsPage from './pages/GroupsPage';
import ExploreGroupsPage from './pages/ExploreGroupsPage';
import GroupDetailPage from './pages/GroupDetailPage';
import AssignmentsPage from './pages/AssignmentsPage';
import GpaPredictorPage from './pages/GpaPredictorPage';
import AttendancePage from './pages/AttendancePage';
import AcademicCalendarPage from './pages/AcademicCalendarPage';
import ConfessionsPage from './pages/ConfessionsPage';
import CampusPulsePage from './pages/CampusPulsePage';
import MarketplacePage from './pages/MarketplacePage';
import SettingsPage from './pages/SettingsPage';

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

      <MandatoryAuthModal
        isOpen={showAuthModal}
        isMandatory={guestExpired}
        reason={authGateReason}
        onClose={closeAuthGate}
      />

      <InstallAppBanner suppressed={showAuthModal} />
    </>
  );
}
