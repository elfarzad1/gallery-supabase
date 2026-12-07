import { getAuthHeaders } from './authHeaders';

const SESSION_KEY = 'npv_analytics_session_id';

function resolveSessionId(): string {
  if (typeof window === 'undefined') return 'server';
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY);
    if (existing && existing.length >= 8) return existing;
    const created =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `sess_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`
        : `sess_${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36)}`;
    window.sessionStorage.setItem(SESSION_KEY, created);
    return created;
  } catch {
    return `sess_${Math.random().toString(36).slice(2, 12)}`;
  }
}

function createVisitId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `vlog_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  }
  return `vlog_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

async function sendVisitPayload(
  payload: {
    visitId: string;
    sessionId: string;
    path: string;
    productId?: string | null;
    durationSec: number;
    viewportWidth: number;
    referrer?: string;
  },
  isUnloading: boolean
): Promise<void> {
  if (typeof window === 'undefined') return;
  const bodyJson = JSON.stringify(payload);

  if (isUnloading && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    try {
      const blob = new Blob([bodyJson], { type: 'application/json' });
      if (navigator.sendBeacon('/api/analytics/visit', blob)) {
        return;
      }
    } catch {
      // fall through to keepalive fetch
    }
  }

  try {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    await fetch('/api/analytics/visit', {
      method: 'POST',
      headers,
      keepalive: true,
      credentials: 'same-origin',
      body: bodyJson,
    });
  } catch {
    // non-blocking telemetry
  }
}

export function initVisitorAnalyticsTracker(): {
  setActiveProductId: (productId: string | null) => void;
  notifyAuthChanged: () => void;
  destroy: () => void;
} {
  if (typeof window === 'undefined') {
    return {
      setActiveProductId: () => {},
      notifyAuthChanged: () => {},
      destroy: () => {},
    };
  }

  const sessionId = resolveSessionId();
  let currentPath = `${window.location.pathname}${window.location.search}` || '/';
  let currentProductId: string | null = null;
  let currentVisitId = createVisitId();
  let activeMs = 0;
  let visibleSinceMs: number | null = document.visibilityState === 'visible' ? Date.now() : null;
  let initialTimer: number | null = null;
  let destroyed = false;

  const getActiveDurationSec = (): number => {
    const liveMs = visibleSinceMs != null ? Math.max(0, Date.now() - visibleSinceMs) : 0;
    return Math.min(7200, Math.max(1, Math.round((activeMs + liveMs) / 1000)));
  };

  const pauseActiveClock = () => {
    if (visibleSinceMs != null) {
      activeMs += Math.max(0, Date.now() - visibleSinceMs);
      visibleSinceMs = null;
    }
  };

  const resumeActiveClock = () => {
    if (document.visibilityState === 'visible' && visibleSinceMs == null) {
      visibleSinceMs = Date.now();
    }
  };

  const flushCurrentVisit = (isUnloading: boolean) => {
    if (destroyed) return;
    if (currentPath.startsWith('/dashboard') || currentPath.startsWith('/api')) return;
    void sendVisitPayload(
      {
        visitId: currentVisitId,
        sessionId,
        path: currentPath,
        productId: currentProductId,
        durationSec: getActiveDurationSec(),
        viewportWidth: window.innerWidth,
        referrer: document.referrer || undefined,
      },
      isUnloading
    );
  };

  const scheduleInitialPing = () => {
    if (initialTimer != null) window.clearTimeout(initialTimer);
    initialTimer = window.setTimeout(() => {
      flushCurrentVisit(false);
    }, 1200);
  };

  const handleRouteTransition = () => {
    const nextPath = `${window.location.pathname}${window.location.search}` || '/';
    if (nextPath === currentPath) return;
    pauseActiveClock();
    flushCurrentVisit(false);

    currentPath = nextPath;
    currentVisitId = createVisitId();
    activeMs = 0;
    visibleSinceMs = document.visibilityState === 'visible' ? Date.now() : null;
    scheduleInitialPing();
  };

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      pauseActiveClock();
      flushCurrentVisit(true);
    } else {
      resumeActiveClock();
    }
  };

  const handlePageHide = () => {
    pauseActiveClock();
    flushCurrentVisit(true);
  };

  const origPushState = window.history.pushState.bind(window.history);
  const origReplaceState = window.history.replaceState.bind(window.history);

  window.history.pushState = function (...args) {
    origPushState(...args);
    queueMicrotask(handleRouteTransition);
  };
  window.history.replaceState = function (...args) {
    origReplaceState(...args);
    queueMicrotask(handleRouteTransition);
  };

  window.addEventListener('popstate', handleRouteTransition);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('pagehide', handlePageHide);

  scheduleInitialPing();

  return {
    setActiveProductId: (productId: string | null) => {
      currentProductId = productId;
    },
    notifyAuthChanged: () => {
      flushCurrentVisit(false);
    },
    destroy: () => {
      destroyed = true;
      if (initialTimer != null) window.clearTimeout(initialTimer);
      pauseActiveClock();
      flushCurrentVisit(true);
      window.removeEventListener('popstate', handleRouteTransition);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.history.pushState = origPushState;
      window.history.replaceState = origReplaceState;
    },
  };
}
