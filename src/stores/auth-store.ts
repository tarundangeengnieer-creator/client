import { useSyncExternalStore } from 'react';
import { apiClient } from '../api/client.ts';
import { ENDPOINTS } from '../api/endpoints.ts';
import { ENV } from '../config/env.ts';
import { Role, RoleLabels, RolePermissions, Permission, AuthSession, User, Tenant } from '../features/auth/authConfig.ts';

export interface AuthState {
  isAuthenticated: boolean;
  currentUser: User | null;
  currentTenant: Tenant | null;
  currentRole: Role | null;
  backendHealth: 'healthy' | 'degraded' | 'offline' | 'checking';
  backendLatencyMs: number | null;
  lastPingAt: string | null;
  // Dev-only token
  token: string | null;
}

const STORAGE_KEY = 'ashielder_auth_session';

function getInitialState(): AuthState {
  let session: AuthSession | null = null;
  let token: string | null = null;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      session = parsed.session;
      token = parsed.token;
    }
  } catch {
    // SessionStorage unavailable
  }

  const tokenAllowed = token && (token.split('.').length === 3 || (ENV.LOCAL_DEMO && token === 'local-demo'));
  if (!tokenAllowed || !session) {
    session = null;
    token = null;
    apiClient.clearToken();
    apiClient.clearApiKey();
  }

  return {
    isAuthenticated: Boolean(session),
    currentUser: session?.user ?? null,
    currentTenant: session?.tenant ?? null,
    currentRole: session?.role ?? null,
    token,
    backendHealth: 'checking',
    backendLatencyMs: null,
    lastPingAt: null,
  };
}

let currentState: AuthState = getInitialState();
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

const demoSession: AuthSession = {
  user: { id: 'usr_inv_01', name: 'Demo Investigator', email: 'demo.investigator@example.com' },
  tenant: { id: 'tnt_acme_soc', name: 'Demo Workspace' },
  role: Role.INVESTIGATOR,
};

function setSession(session: AuthSession, token: string) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ session, token }));
  } catch {
    // The session remains usable until the page is reloaded.
  }
  currentState = {
    ...currentState,
    isAuthenticated: true,
    currentUser: session.user,
    currentTenant: session.tenant,
    currentRole: session.role,
    token,
  };
  notify();
}

export const authStore = {
  getSnapshot(): AuthState {
    return currentState;
  },

  getState(): AuthState & { tenant: Tenant | null; user: User | null; role: Role | null } {
    return {
      ...currentState,
      tenant: currentState.currentTenant,
      user: currentState.currentUser,
      role: currentState.currentRole,
    };
  },

  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  startDemoSession(): boolean {
    if (!ENV.LOCAL_DEMO) return false;
    apiClient.clearApiKey();
    apiClient.clearToken();
    setSession(demoSession, 'local-demo');
    return true;
  },

  async login(email: string, password: string): Promise<boolean> {
    if (!email.trim() || !password) return false;
    try {
      const response = await apiClient.post<{
        access_token: string;
        user_id: string;
        email: string;
        role: string;
        tenant_id: string;
      }>(ENDPOINTS.LOGIN, { email: email.trim(), password }, { skipAuth: true });
      if (typeof response?.access_token !== 'string' || response.access_token.split('.').length !== 3 || !response.user_id) return false;
      const role = response.role === 'admin' ? Role.ADMIN
        : response.role === 'analyst' ? Role.INVESTIGATOR : Role.VIEWER;
      apiClient.clearApiKey();
      apiClient.setToken(response.access_token);
      setSession({
        user: { id: response.user_id, name: response.email, email: response.email },
        tenant: { id: response.tenant_id, name: response.tenant_id.startsWith('personal-') ? 'Personal Workspace' : response.tenant_id },
        role,
      }, response.access_token);
      void authStore.checkHealth();
      return true;
    } catch {
      return false;
    }
  },

  logout(): void {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }

    apiClient.clearApiKey();
    apiClient.clearToken();

    currentState = {
      ...currentState,
      isAuthenticated: false,
      currentUser: null,
      currentTenant: null,
      currentRole: null,
      token: null,
      backendHealth: 'offline',
    };
    notify();
  },

  async checkHealth(): Promise<void> {
    currentState = { ...currentState, backendHealth: 'checking' };
    notify();

    const start = performance.now();
    try {
      await apiClient.get<{ status: string; timestamp?: string }>(ENDPOINTS.HEALTH, {
        timeoutMs: 5000,
      });
      const latency = Math.round(performance.now() - start);

      currentState = {
        ...currentState,
        backendHealth: 'healthy',
        backendLatencyMs: latency,
        lastPingAt: new Date().toISOString(),
      };
    } catch {
      const latency = Math.round(performance.now() - start);
      currentState = {
        ...currentState,
        backendHealth: 'degraded',
        backendLatencyMs: latency,
        lastPingAt: new Date().toISOString(),
      };
    }
    notify();
  },
};

// React hook for consuming state
export function useAuth(): AuthState {
  return useSyncExternalStore(authStore.subscribe, authStore.getSnapshot);
}

// Helpers for role and permission checks
export function useCurrentUser() {
  const { currentUser } = useAuth();
  return currentUser;
}

export function useCurrentTenant() {
  const { currentTenant } = useAuth();
  return currentTenant;
}

export function useCurrentRole() {
  const { currentRole } = useAuth();
  return currentRole;
}

export function hasRole(requiredRoles: Role | Role[]) {
  const { currentRole } = authStore.getSnapshot();
  if (!currentRole) return false;
  const roles = Array.isArray(requiredRoles) ? requiredRoles : [requiredRoles];
  return roles.includes(currentRole);
}

export function hasPermission(permission: Permission) {
  const { currentRole } = authStore.getSnapshot();
  if (!currentRole) return false;
  const perms = RolePermissions[currentRole] || [];
  return perms.includes(permission);
}
