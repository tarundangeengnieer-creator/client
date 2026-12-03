/**
 * ASHIELDER Unit Tests: Phase 2 Application Shell & Store Verification
 * Validates Auth Store, UI Store, Route Transitions, and HUD State
 */

import { authStore } from '../../stores/auth-store.ts';
import { uiStore } from '../../stores/ui-store.ts';
import { Verdict } from '../../contracts/backend.ts';

export async function runShellValidation(): Promise<{ passed: number; failed: number; errors: string[] }> {
  let passed = 0;
  let failed = 0;
  const errors: string[] = [];

  function assert(condition: boolean, testName: string) {
    if (condition) {
      passed++;
    } else {
      failed++;
      errors.push(`Assertion failed: ${testName}`);
    }
  }

  // 1. Auth Store Tests
  const originalFetch = globalThis.fetch;
  let status = 401;
  globalThis.fetch = async () => new Response(JSON.stringify(status === 200
    ? { access_token: 'test.payload.signature', user_id: 'test-user', email: 'analyst@example.com', role: 'analyst', tenant_id: 'test-tenant' }
    : { detail: 'Invalid credentials' }), { status, headers: { 'Content-Type': 'application/json' } });
  try {
    authStore.logout();
    assert(!await authStore.login('analyst@example.com', 'wrong'), 'backend rejects invalid credentials');
    assert(!authStore.getSnapshot().isAuthenticated, 'failed sign-in leaves the session signed out');
    status = 200;
    assert(await authStore.login('analyst@example.com', 'test-password'), 'backend session signs in successfully');
    assert(authStore.getSnapshot().currentUser?.id === 'test-user', 'session uses the backend identity');
  } finally {
    authStore.logout();
    globalThis.fetch = originalFetch;
  }

  // 2. UI Store Navigation & Active Case HUD
  uiStore.navigate('/ingest');
  assert(uiStore.getSnapshot().currentPath === '/ingest', 'uiStore.navigate updates currentPath to /ingest');

  uiStore.setActiveCase('CASE-2026-9012', 'Urgent Wire Transfer', Verdict.MALICIOUS, 94.2, 0.96);
  const hudSnap = uiStore.getSnapshot();
  assert(hudSnap.activeCaseId === 'CASE-2026-9012', 'setActiveCase sets activeCaseId');
  assert(hudSnap.activeCaseVerdict === Verdict.MALICIOUS, 'setActiveCase sets activeCaseVerdict');
  assert(hudSnap.activeCaseRisk === 94.2, 'setActiveCase sets activeCaseRisk');
  assert(hudSnap.activeCaseConfidence === 0.96, 'setActiveCase sets activeCaseConfidence');

  // 3. Search modal and PII toggling
  uiStore.setSearchOpen(true);
  assert(uiStore.getSnapshot().isSearchOpen === true, 'setSearchOpen(true) opens search');
  uiStore.setSearchOpen(false);
  assert(uiStore.getSnapshot().isSearchOpen === false, 'setSearchOpen(false) closes search');

  const piiInitial = uiStore.getSnapshot().piiMaskingEnabled;
  uiStore.togglePiiMasking();
  assert(uiStore.getSnapshot().piiMaskingEnabled === !piiInitial, 'togglePiiMasking toggles state');
  uiStore.togglePiiMasking(); // restore

  // 4. Toast lifecycle
  uiStore.addToast('info', 'Test notification');
  assert(uiStore.getSnapshot().toasts.length > 0, 'addToast appends a toast message');

  return { passed, failed, errors };
}
