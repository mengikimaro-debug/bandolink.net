import React, { useCallback, useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HotspotStoreProvider } from './context/HotspotStoreContext';
import { LanguageProvider } from './context/LanguageContext';
import { PublicWebsite } from './components/PublicWebsite';
import { CaptivePortal } from './components/CaptivePortal';
import { AdminDashboard } from './components/AdminDashboard';
import { CustomerApp } from './components/CustomerApp';
import { OfflineIndicator } from './components/OfflineIndicator';

type AppRoute = '/' | '/portal' | '/admin' | '/app';

function resolveRoute(pathname: string): AppRoute {
  if (pathname.startsWith('/portal')) return '/portal';
  if (pathname.startsWith('/admin')) return '/admin';
  if (pathname.startsWith('/app') || pathname.startsWith('/mteja') || pathname.startsWith('/customer')) {
    return '/app';
  }
  return '/';
}

function RouterShell() {
  const [route, setRoute] = useState<AppRoute>(() =>
    resolveRoute(window.location.pathname)
  );
  const [selectedPortalPlanId, setSelectedPortalPlanId] = useState<string | undefined>(undefined);

  useEffect(() => {
    const onPopState = () => {
      setRoute(resolveRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((targetPath: string, planId?: string) => {
    const resolved = resolveRoute(targetPath);
    if (planId) setSelectedPortalPlanId(planId);
    const currentFull = `${window.location.pathname}${window.location.search}`;
    if (currentFull !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setRoute(resolved);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  if (route === '/app') {
    return (
      <>
        <CustomerApp onNavigate={navigate} />
        <OfflineIndicator />
      </>
    );
  }

  if (route === '/portal') {
    return (
      <>
        <CaptivePortal initialPlanId={selectedPortalPlanId} onNavigate={navigate} />
        <OfflineIndicator />
      </>
    );
  }

  if (route === '/admin') {
    return (
      <>
        <AdminDashboard onNavigate={navigate} />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <>
      <PublicWebsite onNavigate={navigate} />
      <OfflineIndicator />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <HotspotStoreProvider>
          <RouterShell />
        </HotspotStoreProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
