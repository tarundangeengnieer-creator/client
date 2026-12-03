import { useEffect, useState } from 'react';
import { apiClient } from '../../api/client.ts';
import { ENDPOINTS } from '../../api/endpoints.ts';
import { Verdict } from '../../contracts/backend.ts';
import { uiStore } from '../../stores/ui-store.ts';
import { useCapabilities } from '../auth/capabilities.ts';
import { Button } from '../../components/ui/Button.tsx';

interface CaseSummary {
  case_id: string;
  subject?: string;
  sender?: string;
  status: string;
  verdict: Verdict | null;
  risk_score: number | null;
  created_at: string;
}

export function LiveOperationsPage({ triage = false }: { triage?: boolean }) {
  const capabilities = useCapabilities();
  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    apiClient.get<{ cases: CaseSummary[]; total: number }>(ENDPOINTS.INVESTIGATIONS_LIST + '?limit=100', {
      signal: controller.signal,
    }).then(response => {
      setCases(response.cases);
      setTotal(response.total);
    }).catch(failure => {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Could not load investigations.');
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [revision]);

  const risky = cases.filter(item => item.verdict === Verdict.MALICIOUS || item.verdict === Verdict.SUSPICIOUS);
  const rows = triage ? risky : cases;
  return (
    <section className="mx-auto max-w-6xl space-y-6 p-4 text-slate-900 sm:p-8 dark:text-slate-100">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{triage ? 'SOC triage' : 'Security overview'}</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {triage ? 'Suspicious and malicious investigations in your workspace.' : 'Investigation activity in your workspace.'}
          </p>
        </div>
        <Button variant="outline" disabled={loading} onClick={() => {
          setLoading(true);
          setError('');
          refresh(value => value + 1);
        }}>Refresh</Button>
      </header>

      {loading && <p role="status">Loading investigations…</p>}
      {error && <p role="alert" className="text-red-700 dark:text-red-400">{error}</p>}
      {!loading && !error && (
        <>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              ['Total investigations', total],
              ['Malicious in recent results', cases.filter(item => item.verdict === Verdict.MALICIOUS).length],
              ['Suspicious in recent results', risky.filter(item => item.verdict === Verdict.SUSPICIOUS).length],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <dt className="text-sm text-slate-600 dark:text-slate-400">{label}</dt>
                <dd className="mt-2 text-2xl font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <h2 className="font-semibold">{triage ? 'Priority investigations' : 'Recent investigations'}</h2>
          {total > cases.length && <p className="text-sm text-slate-500">Showing the most recent {cases.length} investigations.</p>}
          {rows.length ? (
            <ul className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              {rows.map(item => (
                <li key={item.case_id} className="border-b border-slate-200 last:border-0 dark:border-slate-800">
                  <button type="button" className="flex w-full flex-wrap items-center justify-between gap-3 p-4 text-left hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-sky-600 dark:hover:bg-slate-800"
                    onClick={() => uiStore.navigate('/case/' + encodeURIComponent(item.case_id))}>
                    <span className="min-w-0 break-words">
                      <span className="block font-semibold">{item.subject || item.case_id}</span>
                      {item.sender && <span className="text-sm text-slate-500">{item.sender}</span>}
                    </span>
                    <span className="text-sm">{item.verdict || 'Pending'} · {item.status}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p>{triage ? 'No priority investigations found.' : 'No investigations found.'}</p>}
          {capabilities.canCreateInvestigation && <Button onClick={() => uiStore.openWorkflowModal('eml')}>Analyze message</Button>}
        </>
      )}
    </section>
  );
}
