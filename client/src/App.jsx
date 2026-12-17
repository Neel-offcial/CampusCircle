import React, { lazy, Suspense, useEffect, useRef } from 'react';
import { Routes, Route, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import api from './services/api';

import Layout from './components/Layout';
import MandatoryAuthModal from './components/MandatoryAuthModal';
import InstallAppBanner from './components/InstallAppBanner';
import OnboardingOverlay from './components/OnboardingOverlay';
import StickerSnakeLoader from './components/StickerSnakeLoader';
import { routeLoaders } from './utils/routeLoaders';
import { scheduleAppPrefetch } from './utils/tabCache';

const LoginPage = lazy(routeLoaders.login);
const RegisterPage = lazy(routeLoaders.register);
const ForgotPasswordPage = lazy(routeLoaders.forgotPassword);
const DashboardPage = lazy(routeLoaders.dashboard);
const GroupsPage = lazy(routeLoaders.groups);
const ExploreGroupsPage = lazy(routeLoaders.explore);
const GroupDetailPage = lazy(routeLoaders.groupDetail);
const AssignmentsPage = lazy(routeLoaders.assignments);
const GpaPredictorPage = lazy(routeLoaders.gpa);
const AttendancePage = lazy(routeLoaders.attendance);
const AcademicCalendarPage = lazy(routeLoaders.academicCalendar);
const ConfessionsPage = lazy(routeLoaders.confessions);
const CampusPulsePage = lazy(routeLoaders.campusPulse);
const MarketplacePage = lazy(routeLoaders.marketplace);
const SettingsPage = lazy(routeLoaders.settings);

function LoadingScreen() {
  return <StickerSnakeLoader fullScreen />;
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
  const { loading } = useAuth();
  if (loading) return <LoadingScreen />;
  return children;
}

export default function App() {
  const {
    user,
    isAuthenticated,
    loading,
    guestExpired,
    authGateOpen,
    authGateReason,
    closeAuthGate
  } = useAuth();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const lastTrackedPathRef = useRef('');

  useEffect(() => {
    if (loading) return;
    scheduleAppPrefetch({ isAuthenticated, user });
  }, [loading, isAuthenticated, user?._id]);

  // Privacy-safe lightweight visit counter for Admin Analytics (works for both guests & signed-in users)
  useEffect(() => {
    const pathKey = `${location.pathname}|${isAuthenticated ? 'auth' : 'guest'}`;
    if (lastTrackedPathRef.current === pathKey) return;
    lastTrackedPathRef.current = pathKey;

    let visitorId = '';
    try {
      visitorId = localStorage.getItem('campuscircle_visitor_id') || '';
      if (!visitorId) {
        visitorId =
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `v-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        localStorage.setItem('campuscircle_visitor_id', visitorId);
      }
    } catch {
      visitorId = '';
    }

    api.post('/analytics/visit', { visitorId, path: location.pathname }).catch(() => {});
  }, [location.pathname, isAuthenticated]);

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
