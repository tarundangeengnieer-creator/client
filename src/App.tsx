import React, { lazy, Suspense, useEffect } from 'react';
import { useAuth, authStore, hasRole } from './stores/auth-store.ts';
import { useUI, uiStore } from './stores/ui-store.ts';
import { AppShell } from './components/layout/AppShell.tsx';
import { ErrorBoundary } from './components/feedback/ErrorBoundary.tsx';
import { NotFoundPage } from './components/feedback/NotFoundPage.tsx';
import { ForbiddenPage } from './components/feedback/ForbiddenPage.tsx';
import { LoginPage } from './features/auth/LoginPage.tsx';
import { CaseInboxPage } from './features/inbox/CaseInboxPage.tsx';
import { DropzonePage } from './features/ingest/DropzonePage.tsx';
import { InvestigationPage } from './features/investigation/InvestigationPage.tsx';
import { GmailInboxPage } from './features/gmail/GmailInboxPage.tsx';
import { GMAIL_ROUTE } from './features/gmail/gmail-api.ts';
import { ENV } from './config/env.ts';
import { AdministrationPage } from './features/admin/AdministrationPage.tsx';
import { LiveOperationsPage } from './features/dashboard/LiveOperationsPage.tsx';
import { SettingsPlaceholder } from './features/settings/SettingsPlaceholder.tsx';
import { LandingPage } from './features/landing/LandingPage.tsx';
import { Role } from './features/auth/authConfig.ts';

const CaseDetailPage = lazy(() => import('./features/case/CaseDetailPage.tsx').then(module => ({ default: module.CaseDetailPage })));
const PersistedCasePage = lazy(() => import('./features/case/PersistedCasePage.tsx').then(module => ({ default: module.PersistedCasePage })));
const GraphInvestigationPage = lazy(() => import('./features/investigator/components/ThreatIntelPanel.tsx').then(module => ({ default: module.GraphInvestigationPage })));
const HuntingPlaceholder = lazy(() => import('./features/hunting/HuntingPlaceholder.tsx').then(module => ({ default: module.HuntingPlaceholder })));
const SecurityOverviewPage = lazy(() => import('./features/dashboard/SecurityOverviewPage.tsx').then(module => ({ default: module.SecurityOverviewPage })));
const SOCWorkspace = lazy(() => import('./features/soc/SOCWorkspace.tsx').then(module => ({ default: module.SOCWorkspace })));
const ForensicReportPage = lazy(() => import('./features/reports/ForensicReportPage.tsx').then(module => ({ default: module.ForensicReportPage })));
const InvestigatorWorkspace = lazy(() => import('./features/investigator/InvestigatorWorkspace.tsx').then(module => ({ default: module.InvestigatorWorkspace })));

// Route mapping to required roles
const ROUTE_ACCESS: Record<string, Role[]> = {
  '/overview': [Role.SOC_ANALYST, Role.INVESTIGATOR, Role.IT_ADMIN, Role.FRAUD_IR, Role.ADMIN, Role.VIEWER],
  '/soc': [Role.SOC_ANALYST, Role.INVESTIGATOR, Role.ADMIN],
  '/investigator': [Role.INVESTIGATOR, Role.FRAUD_IR, Role.ADMIN],
  '/inbox': [Role.SOC_ANALYST, Role.INVESTIGATOR, Role.FRAUD_IR, Role.ADMIN, Role.VIEWER],
  '/cases': [Role.SOC_ANALYST, Role.INVESTIGATOR, Role.FRAUD_IR, Role.ADMIN, Role.VIEWER],
  '/investigation': [Role.SOC_ANALYST, Role.INVESTIGATOR, Role.FRAUD_IR, Role.ADMIN],
  '/evidence': [Role.INVESTIGATOR, Role.FRAUD_IR, Role.ADMIN, Role.VIEWER],
  '/reports': [Role.INVESTIGATOR, Role.FRAUD_IR, Role.ADMIN, Role.VIEWER],
  '/hunting': [Role.SOC_ANALYST, Role.INVESTIGATOR, Role.ADMIN],
  '/threat-intel': [Role.SOC_ANALYST, Role.INVESTIGATOR, Role.ADMIN],
  '/admin/health': [Role.IT_ADMIN, Role.ADMIN],
  '/admin/users': [Role.IT_ADMIN, Role.ADMIN],
  '/admin/integrations': [Role.IT_ADMIN, Role.ADMIN],
  '/admin/audit': [Role.IT_ADMIN, Role.ADMIN],
  '/settings': [Role.IT_ADMIN, Role.ADMIN]
};

export default function App() {
  const auth = useAuth();
  const ui = useUI();

  // Initial health check & deep-link hydration
  useEffect(() => {
    authStore.checkHealth();

    let pathname = window.location.pathname;
    if (!pathname || pathname === '/index.html') {
      pathname = '/';
    }

    if (pathname !== '/') {
      uiStore.navigate(pathname);
    } else {
      // '/' is the public landing page — always show it when opening root.
      // Authenticated users can navigate to the app via the landing page CTAs.
      uiStore.navigate('/');
    }

    const handlePopState = () => {
      let p = window.location.pathname;
      if (!p || p === '/index.html') p = '/';
      uiStore.navigate(p);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (window.location.pathname !== ui.currentPath) {
      window.history.pushState(null, '', ui.currentPath);
    }
  }, [ui.currentPath]);

  // Auth Guard — '/' is the public landing page; always accessible regardless of auth state
  useEffect(() => {
    if (!auth.isAuthenticated && ui.currentPath !== '/login' && ui.currentPath !== '/') {
      uiStore.navigate('/login');
    }
    if (auth.isAuthenticated && ui.currentPath === '/login') {
      uiStore.navigate('/overview');
    }
    // Note: '/' is intentionally NOT redirected — landing page is public for all users
  }, [auth.isAuthenticated, ui.currentPath, auth.currentRole]);

  const checkAccess = (basePath: string) => {
    const roles = ROUTE_ACCESS[basePath];
    if (!roles) return true; // public or unmapped routes handled separately
    return hasRole(roles);
  };

  // Route Dispatcher
  const renderRoute = () => {
    // Public landing page — served at '/' for all users (auth-aware CTAs handle routing to dashboard)
    if (ui.currentPath === '/') {
      return <LandingPage />;
    }

    if (ui.currentPath === '/login') {
      return <LoginPage />;
    }

    if (!auth.isAuthenticated) return null;

    // Role-based route hijacking has been removed. All roles use standard routing.

    if (ui.currentPath.startsWith('/soc')) {
      if (!checkAccess('/soc')) return <ForbiddenPage />;
      return ENV.LOCAL_DEMO ? <SOCWorkspace /> : <LiveOperationsPage key="soc" triage />;
    }

    if (ui.currentPath.startsWith('/investigator/graph')) {
      if (!checkAccess('/investigator')) return <ForbiddenPage />;
      return <GraphInvestigationPage />;
    }

    if (ui.currentPath.startsWith('/investigator')) {
      if (!checkAccess('/investigator')) return <ForbiddenPage />;
      return <InvestigatorWorkspace />;
    }

    if (ui.currentPath === '/overview') {
      if (!checkAccess('/overview')) return <ForbiddenPage />;
      return ENV.LOCAL_DEMO ? <SecurityOverviewPage /> : <LiveOperationsPage key="overview" />;
    }

    if (ui.currentPath === '/inbox' || ui.currentPath === '/cases') {
      if (!checkAccess('/inbox')) return <ForbiddenPage />;
      return <CaseInboxPage />;
    }

    if (ui.currentPath.startsWith('/case')) {
      if (!checkAccess('/inbox')) return <ForbiddenPage />;
      const caseId = ui.currentPath.split('/')[2]?.split('?')[0];
      if (ENV.LOCAL_DEMO) return <CaseDetailPage />;
      return caseId ? <PersistedCasePage key={caseId} caseId={caseId} /> : <CaseInboxPage />;
    }

    if (ENV.GMAIL_PILOT && (ui.currentPath === GMAIL_ROUTE || ui.currentPath.startsWith(GMAIL_ROUTE + '/'))) {
      return <GmailInboxPage key={auth.currentUser?.id} />;
    }

    if (ui.currentPath.startsWith('/investigation') || ui.currentPath === '/ingest') {
      if (!checkAccess('/investigation')) return <ForbiddenPage />;
      return ui.currentPath === '/ingest' ? <DropzonePage /> : <InvestigationPage />;
    }

    if (ui.currentPath.startsWith('/hunting') || ui.currentPath.startsWith('/threat-intel')) {
      if (!checkAccess('/hunting')) return <ForbiddenPage />;
      return <HuntingPlaceholder />;
    }

    if (ui.currentPath.startsWith('/reports') || ui.currentPath.startsWith('/report')) {
      if (!checkAccess('/reports')) return <ForbiddenPage />;
      if (ENV.LOCAL_DEMO) return <ForensicReportPage />;
      const caseId = ui.currentPath.split('/')[2]?.split('?')[0] || ui.activeCaseId;
      return caseId && caseId !== 'A2291' ? <PersistedCasePage caseId={caseId} /> : <CaseInboxPage />;
    }

    if (ui.currentPath.startsWith('/evidence')) {
      if (!checkAccess('/evidence')) return <ForbiddenPage />;
      const caseId = ui.currentPath.split('/')[2]?.split('?')[0];
      if (!caseId) return <CaseInboxPage />;
      return ENV.LOCAL_DEMO ? <CaseDetailPage /> : <PersistedCasePage key={caseId} caseId={caseId} initialPanel="Evidence" />;
    }

    if (ui.currentPath.startsWith('/admin/health')) {
      if (!checkAccess('/admin/health')) return <ForbiddenPage />;
      return <AdministrationPage key="health" section="health" />;
    }

    if (ui.currentPath.startsWith('/admin/users')) {
      if (!checkAccess('/admin/users')) return <ForbiddenPage />;
      return <AdministrationPage key="users" section="users" />;
    }

    if (ui.currentPath.startsWith('/admin/integrations')) {
      if (!checkAccess('/admin/integrations')) return <ForbiddenPage />;
      return <AdministrationPage key="integrations" section="integrations" />;
    }

    if (ui.currentPath.startsWith('/admin/audit')) {
      if (!checkAccess('/admin/audit')) return <ForbiddenPage />;
      return <AdministrationPage key="audit" section="audit" />;
    }

    if (ui.currentPath.startsWith('/settings')) {
      if (!checkAccess('/settings')) return <ForbiddenPage />;
      return <SettingsPlaceholder />;
    }

    return <NotFoundPage />;
  };

  if (ui.currentPath === '/' || ui.currentPath === '/login' || !auth.isAuthenticated) {
    return (
      <ErrorBoundary>
        {renderRoute()}
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <AppShell>
        <Suspense fallback={<p role="status" className="p-6">Loading workspace…</p>}>{renderRoute()}</Suspense>
      </AppShell>
    </ErrorBoundary>
  );
}
