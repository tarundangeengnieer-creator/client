import { useEffect, useState } from 'react';
import { apiClient } from '../../api/client.ts';
import { ENDPOINTS } from '../../api/endpoints.ts';
import { useAuth } from '../../stores/auth-store.ts';
import { Button } from '../../components/ui/Button.tsx';

type Role = 'admin' | 'analyst' | 'viewer';
type User = { id: string; email: string; role: Role; is_active: boolean };
type CaseList = { cases: { case_id: string; subject?: string }[] };
type AuditTrail = { audit_trail: { hash_self: string; step: number; timestamp: string; event: { event_type: string } }[] };
type Readiness = { status: string; models: Record<string, boolean> };
type Section = 'health' | 'users' | 'integrations' | 'audit';

const headings: Record<Section, string> = {
  health: 'System health', users: 'Users and roles', integrations: 'Integrations', audit: 'Case audit trail',
};

export function AdministrationPage({ section }: { section: Section }) {
  const { currentUser, backendLatencyMs } = useAuth();
  const [health, setHealth] = useState<Readiness>();
  const [users, setUsers] = useState<User[]>([]);
  const [integrations, setIntegrations] = useState<Record<string, boolean>>({});
  const [cases, setCases] = useState<CaseList['cases']>([]);
  const [caseId, setCaseId] = useState('');
  const [audit, setAudit] = useState<AuditTrail['audit_trail']>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string>();

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const load = async () => {
      try {
        switch (section) {
          case 'health': setHealth(await apiClient.get<Readiness>(ENDPOINTS.READINESS, options)); break;
          case 'users': setUsers(await apiClient.get<User[]>(ENDPOINTS.USERS, options)); break;
          case 'integrations': setIntegrations(await apiClient.get<Record<string, boolean>>(ENDPOINTS.INTEGRATIONS, options)); break;
          case 'audit': setCases((await apiClient.get<CaseList>(ENDPOINTS.INVESTIGATIONS_LIST, options)).cases); break;
        }
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Could not load this page.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void load();
    return () => controller.abort();
  }, [section]);

  useEffect(() => {
    if (!caseId) return;
    const controller = new AbortController();
    apiClient.get<AuditTrail>(ENDPOINTS.CASE_AUDIT(caseId), { signal: controller.signal })
      .then(response => setAudit(response.audit_trail))
      .catch(failure => {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Could not load audit events.');
      });
    return () => controller.abort();
  }, [caseId]);

  async function updateRole(user: User, role: Role) {
    setBusy(user.id);
    setError('');
    try {
      const updated = await apiClient.request<User>(ENDPOINTS.USER_ROLE(user.id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
      });
      setUsers(current => current.map(entry => entry.id === updated.id ? updated : entry));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save the role.');
    } finally {
      setBusy(undefined);
    }
  }

  const surface = 'rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-4';
  const field = 'rounded border border-slate-300 bg-white p-2 dark:border-slate-700 dark:bg-slate-950';
  return (
    <section className="mx-auto max-w-5xl space-y-5 p-4 text-slate-900 sm:p-8 dark:text-slate-100">
      <h1 className="text-2xl font-bold">{headings[section]}</h1>
      {error && <p role="alert" className="text-red-700 dark:text-red-400">{error}</p>}
      {loading && <p role="status">Loading…</p>}
      {!loading && section === 'health' && health && (
        <dl className={surface + ' space-y-3'}>
          <div><dt className="font-semibold">Readiness</dt><dd className="capitalize">{health.status}</dd></div>
          {backendLatencyMs !== null && <div><dt className="font-semibold">API round trip</dt><dd>{backendLatencyMs} ms</dd></div>}
          {Object.entries(health.models).map(([name, enabled]) => (
            <div key={name}><dt className="font-semibold">{name}</dt><dd>{enabled ? 'Available' : 'Unavailable'}</dd></div>
          ))}
        </dl>
      )}
      {!loading && section === 'users' && (
        <ul className={surface + ' space-y-3'}>
          {users.length === 0 && <li>No users to display.</li>}
          {users.map(user => (
            <li key={user.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 last:border-0 dark:border-slate-800">
              <div className="break-all">{user.email}<p className="text-sm text-slate-500">{user.is_active ? 'Active' : 'Disabled'}</p></div>
              <select aria-label={`Role for ${user.email}`} className={field} value={user.role}
                disabled={busy !== undefined || user.id === currentUser?.id || !user.is_active}
                onChange={event => void updateRole(user, event.target.value as Role)}>
                <option value="admin">Administrator</option>
                <option value="analyst">Analyst</option>
                <option value="viewer">Viewer</option>
              </select>
            </li>
          ))}
        </ul>
      )}
      {!loading && section === 'integrations' && (
        <dl className={surface + ' space-y-3'}>
          {Object.entries(integrations).map(([name, configured]) => (
            <div key={name} className="flex flex-wrap justify-between gap-2"><dt>{name}</dt><dd>{configured ? 'Configured' : 'Unavailable'}</dd></div>
          ))}
        </dl>
      )}
      {!loading && section === 'audit' && (
        <div className={surface + ' space-y-4'}>
          <label className="flex flex-col gap-2">
            Investigation
            <select value={caseId} className={field + ' w-full'} onChange={event => {
              setAudit(undefined);
              setError('');
              setCaseId(event.target.value);
            }}>
              <option value="">{cases.length ? 'Select an investigation' : 'No investigations available'}</option>
              {cases.map(item => <option key={item.case_id} value={item.case_id}>{item.subject || item.case_id}</option>)}
            </select>
          </label>
          {caseId && !audit && !error && <p role="status">Loading audit events…</p>}
          {audit && (audit.length ? <ol className="space-y-2">{audit.map(item => (
            <li key={item.hash_self} className="break-all border-l-2 border-sky-600 pl-3">
              <strong>{item.event.event_type}</strong> · <time dateTime={item.timestamp}>{new Date(item.timestamp).toLocaleString()}</time>
              <p className="font-mono text-xs text-slate-500">{item.hash_self}</p>
            </li>
          ))}</ol> : <p>No audit events recorded.</p>)}
          {caseId && <Button variant="outline" onClick={() => setCaseId('')}>Clear selection</Button>}
        </div>
      )}
    </section>
  );
}
