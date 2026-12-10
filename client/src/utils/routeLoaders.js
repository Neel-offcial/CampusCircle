export const routeLoaders = {
  login: () => import('../pages/LoginPage'),
  register: () => import('../pages/RegisterPage'),
  forgotPassword: () => import('../pages/ForgotPasswordPage'),
  dashboard: () => import('../pages/DashboardPage'),
  groups: () => import('../pages/GroupsPage'),
  explore: () => import('../pages/ExploreGroupsPage'),
  groupDetail: () => import('../pages/GroupDetailPage'),
  assignments: () => import('../pages/AssignmentsPage'),
  gpa: () => import('../pages/GpaPredictorPage'),
  attendance: () => import('../pages/AttendancePage'),
  academicCalendar: () => import('../pages/AcademicCalendarPage'),
  confessions: () => import('../pages/ConfessionsPage'),
  campusPulse: () => import('../pages/CampusPulsePage'),
  marketplace: () => import('../pages/MarketplacePage'),
  settings: () => import('../pages/SettingsPage')
};

const PATH_TO_LOADER_KEY = {
  '/': 'campusPulse',
  '/feed': 'campusPulse',
  '/my-tab': 'dashboard',
  '/dashboard': 'dashboard',
  '/marketplace': 'marketplace',
  '/confessions': 'confessions',
  '/groups': 'groups',
  '/explore': 'explore',
  '/attendance': 'attendance',
  '/gpa-predictor': 'gpa',
  '/academic-calendar': 'academicCalendar',
  '/assignments': 'assignments',
  '/settings': 'settings'
};

const loadedChunks = new Set();

export function preloadRouteChunk(path) {
  const cleanPath = String(path || '/').split('?')[0];
  const loaderKey = PATH_TO_LOADER_KEY[cleanPath];
  if (!loaderKey || loadedChunks.has(loaderKey)) return Promise.resolve();
  const loader = routeLoaders[loaderKey];
  if (!loader) return Promise.resolve();
  loadedChunks.add(loaderKey);
  return loader().catch(() => {
    loadedChunks.delete(loaderKey);
  });
}

export function preloadAllTabChunks() {
  const keys = [
    'campusPulse',
    'dashboard',
    'marketplace',
    'confessions',
    'groups',
    'explore',
    'attendance',
    'gpa',
    'academicCalendar',
    'assignments',
    'groupDetail',
    'settings'
  ];
  return Promise.allSettled(
    keys.map((key) => {
      if (loadedChunks.has(key)) return Promise.resolve();
      loadedChunks.add(key);
      return routeLoaders[key]().catch(() => {
        loadedChunks.delete(key);
      });
    })
  );
}
