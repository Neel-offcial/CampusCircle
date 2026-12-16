import api from '../services/api';
import { preloadAllTabChunks } from './routeLoaders';

const CACHE_PREFIX = 'cc_tab_cache_v1_';
const memoryCache = new Map();
let prefetchedForUserId = null;
let prefetchTimer = null;

export function getTabCache(key) {
  if (!key) return null;
  if (memoryCache.has(key)) {
    return memoryCache.get(key);
  }
  try {
    const raw = sessionStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    memoryCache.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

export function setTabCache(key, value) {
  if (!key || value === undefined) return;
  memoryCache.set(key, value);
  try {
    sessionStorage.setItem(CACHE_PREFIX + key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function clearAllTabCaches() {
  memoryCache.clear();
  prefetchedForUserId = null;
  if (prefetchTimer) {
    clearTimeout(prefetchTimer);
    prefetchTimer = null;
  }
  try {
    const toRemove = [];
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const k = sessionStorage.key(i);
      if (
        k &&
        (k.startsWith(CACHE_PREFIX) ||
          k === 'campuscircle_cache_feed_v1' ||
          k === 'campuscircle_cache_dashboard_v1')
      ) {
        toRemove.push(k);
      }
    }
    toRemove.forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Quietly preloads tab JS bundles and (when authenticated) warms tab data
 * in the background after initial page paint so tab switching is instant.
 */
export function scheduleAppPrefetch({ isAuthenticated, user }) {
  if (prefetchTimer) {
    clearTimeout(prefetchTimer);
    prefetchTimer = null;
  }

  const runPrefetch = async () => {
    // Always warm JS bundles so Suspense never stalls when clicking a tab
    await preloadAllTabChunks();

    if (!isAuthenticated || !user?._id) return;
    if (prefetchedForUserId === user._id) return;
    prefetchedForUserId = user._id;

    const isAdminUser =
      user.role === 'admin' ||
      ['neel_dev', 'neel', 'neel_cse22'].includes(user.username);
    const ttParams =
      isAdminUser && user.department
        ? `?department=${encodeURIComponent(user.department)}&semester=${encodeURIComponent(user.semester || 'V')}&section=${encodeURIComponent(user.section || 'C')}`
        : '';

    // Wave 1: Most frequently visited tabs
    const wave1 = [
      !getTabCache('dashboard_v1') &&
        api.get('/feed/dashboard').then((res) => {
          setTabCache('dashboard_v1', {
            events: res.data.events || [],
            featuredListings: (res.data.featuredListings || []).slice(0, 4),
            schedule: res.data.schedule || null,
            scheduleAvailable: res.data.scheduleAvailable ?? true,
            iaAvailable: res.data.iaAvailable ?? true,
            seeAvailable: Boolean(res.data.seeAvailable),
            hasRequestedTimetable: Boolean(res.data.hasRequestedTimetable),
            nextTheory: res.data.nextTheory || null,
            nextSee: res.data.nextSee || null
          });
        }),
      !getTabCache('marketplace_all__recent') &&
        api.get('/marketplace/listings?category=all&search=&sort=recent').then((res) => {
          setTabCache('marketplace_all__recent', { listings: res.data.listings || [] });
        }),
      !getTabCache('confessions_recent') &&
        api.get('/confessions?filter=recent').then((res) => {
          setTabCache('confessions_recent', {
            confessions: res.data.confessions || [],
            myAnonId: res.data.myAnonId || '',
            mySubmissions: res.data.mySubmissions || [],
            suspension: res.data.suspension || null
          });
        })
    ].filter(Boolean);

    await Promise.allSettled(wave1);

    // Wave 2: Secondary academic & group tabs
    const deptQuery = user.department ? `&department=${encodeURIComponent(user.department)}` : '';
    const semQuery = user.semester ? `&semester=${encodeURIComponent(user.semester)}` : '';
    const attCacheKey = `attendance_${ttParams || 'default'}`;
    const calCacheKey = `calendar_${user.department || ''}_${user.semester || ''}`;

    const wave2 = [
      !getTabCache('groups_my') &&
        api.get('/groups?my=true').then((res) => {
          setTabCache('groups_my', { groups: res.data.groups || [] });
        }),
      !getTabCache('explore_All_') &&
        Promise.all([
          api.get('/groups?category=All&search='),
          api.get('/feed/events').catch(() => ({ data: { events: [] } }))
        ]).then(([grpRes, evtRes]) => {
          setTabCache('explore_All_', {
            groups: grpRes.data.groups || [],
            clubEvents: evtRes.data.events || []
          });
        }),
      !getTabCache(attCacheKey) &&
        Promise.all([
          api.get('/attendance'),
          api.get(`/attendance/timetable${ttParams}`)
        ]).then(([attRes, timeRes]) => {
          setTabCache(attCacheKey, {
            attendance: attRes.data,
            timetable: timeRes.data.timetable
          });
        }),
      !getTabCache('gpa_v1') &&
        api.get('/gpa').then((res) => {
          setTabCache('gpa_v1', res.data);
        }),
      !getTabCache('assignments_all') &&
        api.get('/assignments/my?scope=all').then((res) => {
          setTabCache('assignments_all', { assignments: res.data.assignments || [] });
        }),
      !getTabCache(calCacheKey) &&
        Promise.all([
          api.get(`/admin/academic-documents?type=calendar${deptQuery}${semQuery}`).catch(() => ({ data: { documents: [] } })),
          api.get('/exams/schedule').catch(() => ({ data: {} }))
        ]).then(([docRes, examRes]) => {
          setTabCache(calCacheKey, {
            documents: docRes.data.documents || [],
            schedule: examRes.data?.schedule || null
          });
        })
    ].filter(Boolean);

    await Promise.allSettled(wave2);
  };

  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    prefetchTimer = setTimeout(() => {
      window.requestIdleCallback(() => {
        runPrefetch();
      }, { timeout: 2500 });
    }, 600);
  } else {
    prefetchTimer = setTimeout(runPrefetch, 800);
  }
}
