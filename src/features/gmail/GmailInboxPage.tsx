import { useEffect, useState } from 'react';
import { ArrowLeft, Mail, ShieldAlert } from 'lucide-react';
import { OfficialGmailLogo } from '../../components/ui/BrandLogos.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { SeverityBadge } from '../../components/ui/SeverityBadge.tsx';
import { uiStore, useUI } from '../../stores/ui-store.ts';
import { gmailApi, GmailConnection, GmailMessage, GMAIL_ROUTE } from './gmail-api.ts';
import { useCapabilities } from '../auth/capabilities.ts';

const receivedDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const date = (ms: number) => receivedDate.format(ms);
const panel = 'rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';
const muted = 'text-sm text-slate-600 dark:text-slate-400';

function ScanStatus({ message }: { message: GmailMessage }) {
  if (message.result) return <SeverityBadge severity={message.result.verdict} />;
  const labels = { unscanned: 'Unscanned', queued: 'Queued', scanning: 'Scanning', scanned: 'Scanned', unavailable: 'Scan unavailable' };
  return <span className={muted}>{labels[message.scan_status]}</span>;
}

export function GmailInboxPage() {
  const { currentPath } = useUI();
  const { canCreateInvestigation } = useCapabilities();
  const segment = currentPath.slice(GMAIL_ROUTE.length + 1).split('/')[0];
  const messageId = segment && segment !== 'connect-error' ? segment : null;
  const [connection, setConnection] = useState<GmailConnection | null>(null);
  const [messages, setMessages] = useState<GmailMessage[]>([]);
  const [detail, setDetail] = useState<GmailMessage | null>(null);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    setDetail(null);
    async function load() {
      try {
        const current = await gmailApi.connection();
        if (!active) return;
        setConnection(current);
        const rows = current.status === 'disconnected' ? [] : await gmailApi.messages();
        const selected = messageId && current.status !== 'disconnected'
          ? rows.find((row) => row.id === messageId) ?? await gmailApi.message(messageId)
          : null;
        if (!active) return;
        setMessages(rows);
        setDetail(selected);
        setLoadError('');
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : 'Unable to load Gmail.');
      } finally {
        if (active) timer = setTimeout(load, 5000);
      }
    }
    void load();
    return () => { active = false; clearTimeout(timer); };
  }, [messageId, refresh]);

  async function perform(action: () => Promise<void>) {
    setBusy(true);
    setActionError('');
    try {
      await action();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Gmail request failed.');
    } finally {
      setBusy(false);
    }
  }

  function investigate(row: GmailMessage) {
    const openCase = (caseId: string) => {
      uiStore.setActiveCase(caseId, row.subject);
      uiStore.navigate('/case/' + encodeURIComponent(caseId));
    };
    if (row.case_id) {
      openCase(row.case_id);
      return;
    }
    void perform(async () => {
      const { case_id } = await gmailApi.investigate(row.id);
      openCase(case_id);
    });
  }

  const connectionLabels = {
    connected: 'Connected',
    disconnected: 'Not connected',
    sync_error: 'Sync interrupted',
    reconnect: 'Reconnect required',
  };
  const matching = messages.filter((row) => {
    const matchesText = (row.subject + ' ' + row.sender).toLowerCase().includes(query.trim().toLowerCase());
    const matchesStatus = filter === 'all' ||
      (filter === 'flagged' && ['SUSPICIOUS', 'MALICIOUS'].includes(row.result?.verdict || '')) ||
      (filter === 'unscanned' && row.scan_status === 'unscanned');
    return matchesText && matchesStatus;
  });
  const field = 'h-9 min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:outline-2 focus:outline-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-7 sm:py-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Gmail inbox</h1>
        <p className={muted + ' mt-1'}>ASHielder checks for new mail in the background and scans each arrival. Scam warnings appear in the notification bell.</p>
      </header>

      {(loadError || actionError || segment === 'connect-error') && (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
          {actionError || loadError || 'Gmail could not connect. Try again with an eligible Google account. To switch mailboxes, disconnect your current mailbox first.'}
        </p>
      )}

      {connection?.status === 'connected' && (
        <section className={panel + ' flex flex-wrap items-center justify-between gap-4 p-4 sm:px-5'} aria-label="AI verdicts">
          <div className="max-w-xl">
            <h2 className="font-semibold text-slate-900 dark:text-slate-100">Groq AI verdicts</h2>
            <p className={muted + ' mt-1'}>Groq receives standardized evidence labels and a local risk score. Email addresses, subjects, bodies, links, and attachments stay on your server.</p>
            {!connection.groq_available && <p className={muted + ' mt-1'}>The server needs a Groq API key to enable AI verdicts.</p>}
          </div>
          <Button type="button" variant={connection.groq_enabled ? 'outline' : 'primary'} disabled={busy || (!connection.groq_available && !connection.groq_enabled)}
            onClick={() => void perform(async () => {
              const { enabled } = await gmailApi.setGroq(!connection.groq_enabled);
              setConnection((current) => current && { ...current, groq_enabled: enabled });
              setRefresh((value) => value + 1);
            })}>
            {connection.groq_enabled ? 'Turn off Groq verdicts' : 'Enable Groq verdicts'}
          </Button>
        </section>
      )}

      {(!connection && !loadError) && <p className={panel + ' p-5 ' + muted} role="status">Loading Gmail connection...</p>}
      {connection && (
        <section className={panel + ' flex flex-wrap items-start justify-between gap-4 p-4 sm:p-5'} aria-label="Gmail connection">
          <div className="flex min-w-0 items-start gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-950">
              <OfficialGmailLogo className="size-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="break-all font-medium text-slate-900 dark:text-slate-100">{connection.email || 'Connect your Gmail mailbox'}</p>
                <span className={`rounded-md border px-2 py-0.5 text-xs font-medium ${connection.status === 'connected'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                  : 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}>
                  {connectionLabels[connection.status]}
                </span>
              </div>
              <p className={muted + ' mt-1'} role="status">
                {connection.status === 'disconnected' && 'Read-only access. Inbox details and scan findings are stored locally.'}
                {connection.status === 'connected' && (connection.last_sync_ms ? `Last synced ${date(connection.last_sync_ms)}` : 'Loading your recent inbox...')}
                {connection.status === 'sync_error' && 'ASHielder will retry automatically.'}
                {connection.status === 'reconnect' && 'Reconnect to resume scanning new messages.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {(connection.status === 'disconnected' || connection.status === 'reconnect') && (
              <Button variant="primary" type="button" isLoading={busy} onClick={() => void perform(async () => {
                const response = await gmailApi.connect();
                window.location.assign(response.authorization_url);
              })}>
                {connection.status === 'reconnect' ? 'Reconnect Gmail' : 'Connect Gmail'}
              </Button>
            )}
            {connection.status !== 'disconnected' && (
              <Button variant="outline" type="button" disabled={busy} onClick={() => { setActionError(''); setConfirmDisconnect(true); }}>Disconnect</Button>
            )}
          </div>
        </section>
      )}

      {messageId && (
        <section className={panel + ' space-y-4 p-4 sm:p-6'} aria-label="Gmail investigation">
          <Button type="button" variant="ghost" size="sm" leftIcon={<ArrowLeft className="size-4" />}
            onClick={() => uiStore.navigate(GMAIL_ROUTE)}>Back to inbox</Button>
          {detail ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="break-words text-lg font-semibold text-slate-900 dark:text-slate-100">{detail.subject}</h2>
                  <p className={muted + ' mt-1 break-words'}>{detail.sender} | {date(detail.received_ms)}</p>
                </div>
                <div className="flex items-center gap-3">
                  <ScanStatus message={detail} />
                  {(detail.case_id || canCreateInvestigation) && (
                    <Button variant="primary" type="button" isLoading={busy} onClick={() => investigate(detail)}>
                      {detail.case_id ? 'Open case' : 'Investigate and save case'}
                    </Button>
                  )}
                </div>
              </div>
              {detail.result ? (
                <>
                  <p className={muted}>
                    {detail.result.verdict_source === 'groq' ? `Final verdict by Groq (${detail.result.verdict_model})`
                      : detail.result.verdict_source === 'local_fallback' ? 'Local verdict · Groq review unavailable'
                      : detail.result.verdict_source === 'local_safety' ? 'Local warning retained based on the evidence'
                      : 'Local verdict'}
                    {' · Local risk score '}{Math.round(detail.result.risk_score)}/100
                  </p>
                  <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
                    <h3 className="mb-2 flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                      <ShieldAlert className="size-4 text-sky-600 dark:text-sky-300" /> Evidence
                    </h3>
                    {detail.result.findings.length > 0 ? (
                      <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                        {detail.result.findings.map((finding) => (
                          <li className="flex flex-wrap justify-between gap-1 px-3 py-2.5" key={finding.label}>
                            <span className="text-sm text-slate-800 dark:text-slate-200">{finding.label}</span>
                            <span className="text-xs text-slate-600 dark:text-slate-400">{finding.source}{finding.cited && ' · Cited by Groq'}</span>
                          </li>
                        ))}
                      </ul>
                    ) : <p className={muted}>The local checks provided no findings to show.</p>}
                  </div>
                  <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-950 dark:border-sky-500/25 dark:bg-sky-500/10 dark:text-sky-100">
                    <h3 className="font-semibold">Recommended action</h3>
                    <p className="mt-1">{detail.result.recommended_action}</p>
                  </div>
                </>
              ) : null}
            </>
          ) : !loadError && <p className={muted} role="status">Loading investigation...</p>}
        </section>
      )}

      {!messageId && connection && connection.status !== 'disconnected' && (
        <section className={panel + ' overflow-hidden'} aria-label="Recent inbox messages">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800 sm:px-5">
            <div>
              <h2 className="font-semibold text-slate-900 dark:text-slate-100">Recent messages</h2>
              {messages.length > 0 && <p className={muted}>{matching.length} of {messages.length} messages</p>}
            </div>
            <div className="flex w-full min-w-0 gap-2 sm:w-auto">
              <label className="sr-only" htmlFor="gmail-search">Search inbox</label>
              <input id="gmail-search" className={field + ' flex-1 sm:w-48'} type="search" placeholder="Search inbox" value={query} onChange={(event) => setQuery(event.target.value)} />
              <label className="sr-only" htmlFor="gmail-status">Scan status</label>
              <select id="gmail-status" className={field} value={filter} onChange={(event) => setFilter(event.target.value)}>
                <option value="all">All statuses</option><option value="flagged">Flagged</option><option value="unscanned">Unscanned</option>
              </select>
            </div>
          </div>
          {matching.length === 0 ? (
            <div className="p-8 text-center" role="status">
              <Mail className="mx-auto mb-3 size-6 text-slate-400" aria-hidden="true" />
              <p className="font-medium text-slate-900 dark:text-slate-100">
                {messages.length ? 'No matching messages' : connection.last_sync_ms ? 'No recent inbox messages' : 'Waiting for the first inbox sync'}
              </p>
              {messages.length > 0 && <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => { setQuery(''); setFilter('all'); }}>Clear filters</Button>}
            </div>
          ) : (
            <table className="w-full table-fixed text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600 dark:bg-slate-950/70 dark:text-slate-400">
                <tr>
                  <th scope="col" className="px-4 py-2.5 sm:px-5">Message</th>
                  <th scope="col" className="hidden w-40 px-3 py-2.5 md:table-cell">Received</th>
                  <th scope="col" className="hidden w-32 px-3 py-2.5 sm:table-cell">Scan status</th>
                  <th scope="col" className="w-27 px-3 py-2.5 sm:w-32"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {matching.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="min-w-0 px-4 py-3 sm:px-5">
                      <button type="button" className="block w-full truncate text-left font-medium text-slate-900 hover:underline dark:text-slate-100" title={row.subject}
                        onClick={() => uiStore.navigate(GMAIL_ROUTE + '/' + encodeURIComponent(row.id))}>{row.subject}</button>
                      <p className={muted + ' mt-0.5 truncate text-xs'} title={row.sender}>{row.sender}</p>
                      <div className="mt-1 sm:hidden"><ScanStatus message={row} /></div>
                    </td>
                    <td className={muted + ' hidden px-3 py-3 text-xs md:table-cell'}>{date(row.received_ms)}</td>
                    <td className="hidden px-3 py-3 sm:table-cell"><ScanStatus message={row} /></td>
                    <td className="px-3 py-3 text-right">
                      {(row.case_id || canCreateInvestigation) && (
                        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => investigate(row)}>{row.case_id ? 'Open case' : 'Investigate'}</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      <Modal isOpen={confirmDisconnect} title="Disconnect Gmail?" description="This clears synced inbox details, scan findings, and alerts. Saved forensic cases remain in the Case Inbox."
        onClose={() => { if (!busy) setConfirmDisconnect(false); }}>
        {actionError && <p role="alert" className="mb-4 text-sm text-rose-700 dark:text-rose-300">{actionError}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={() => setConfirmDisconnect(false)}>Cancel</Button>
          <Button type="button" variant="danger" isLoading={busy} onClick={() => void perform(async () => {
            const { revoked } = await gmailApi.disconnect();
            setConfirmDisconnect(false);
            setConnection({ status: 'disconnected', email: null, last_sync_ms: null, groq_available: connection.groq_available, groq_enabled: false });
            setMessages([]);
            setDetail(null);
            uiStore.navigate(GMAIL_ROUTE);
            setRefresh((value) => value + 1);
            if (!revoked) setActionError('Mailbox data was cleared. Remove ASHielder access in your Google Account to finish revoking consent.');
          })}>Disconnect Gmail</Button>
        </div>
      </Modal>
    </div>
  );
}
