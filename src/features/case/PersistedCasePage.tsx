import { useEffect, useState } from 'react';
import { apiClient } from '../../api/client.ts';
import { ENDPOINTS } from '../../api/endpoints.ts';
import { Button } from '../../components/ui/Button.tsx';
import { GeospatialMap } from '../../components/ui/GeospatialMap.tsx';
import type { GeoLocationSummary } from '../../contracts/backend.ts';
import { useAuth } from '../../stores/auth-store.ts';
import { uiStore } from '../../stores/ui-store.ts';
import { CaseActivity } from './CaseActivity.tsx';
import { useCapabilities } from '../auth/capabilities.ts';

interface ForensicReport {
  case_summary: { investigation_id: string; verdict: string; risk_score: number; confidence: number;
    status: string; created_at: string | null; eml_sha256: string | null; original_available?: boolean };
  email_artifact: { source: string; subject: string | null; sender: string | null; recipients: string[];
    message_id: string | null; reply_to?: string; return_path?: string;
    reported_authentication?: { protocol: string; result: string; domain?: string }[];
    attachments?: { filename: string; mime_type: string; size_bytes: number; sha256: string; executable_signature: boolean; archive: boolean }[];
    links?: { url: string; hostname?: string; source: string; link_mismatch: boolean; obfuscated: boolean }[];
  } | null;
  deterministic_summary: string;
  origin_ip: string | null;
  origin_basis: string | null;
  geolocation: RelayHop[];
  relay_lookup_available: boolean;
  audit_chain_last_hash: string | null;
  evidence_by_type: Record<string, CaseEvidence[]>;
  content_analysis?: { execution_mode: string; language: string; unavailable_reason?: string } | null;
  risk_reasons?: string[];
  unresolved_questions?: string[];
  tools_used?: string[];
  tools_failed?: string[];
  missing_evidence?: string[];
  groq_status?: string;
  attack_hypotheses?: { hypothesis_id: string; hypothesis_type: string; status: string; reasons?: string[] }[];
}

type CaseEvidence = { evidence_id: string; key: string; value: unknown; source?: string; confidence?: number };

const panels = ['Overview', 'Evidence', 'Relay map', 'Timeline', 'Graph', 'Threat intelligence', 'AI & ML', 'Related cases', 'Report'] as const;
type Panel = typeof panels[number];
const panelClass = 'space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-800';

function EvidenceList({ evidence, empty }: { evidence: CaseEvidence[]; empty: string }) {
  return evidence.length ? <ul className="divide-y divide-slate-200 text-sm dark:divide-slate-800">
    {evidence.map((item) => <li key={item.evidence_id} className="break-all py-2">
      <strong>{item.key}</strong><p>{typeof item.value === 'string' ? item.value : JSON.stringify(item.value)}</p>
      {item.source && <p className="text-xs text-slate-500 dark:text-slate-400">Source {item.source}</p>}
    </li>)}
  </ul> : <p className="text-sm">{empty}</p>;
}

function saveJson(report: ForensicReport) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `ASHielder-${report.case_summary.investigation_id}.json`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type RelayHop = GeoLocationSummary & {
  lat: number | null;
  lng: number | null;
  map_precision: 'provider_estimate' | 'country_center' | null;
};

function location(hop: RelayHop): string {
  const name = [hop.city, hop.region, hop.country].filter(Boolean).join(', ') || 'Unavailable';
  return hop.map_precision === 'country_center' ? `${name} (country-level estimate)` : name;
}

function origin(report: ForensicReport): string {
  if (!report.origin_ip) return 'No public sending IP in the available headers.';
  const basis = report.origin_basis === 'gmail_ingress' ? 'reported Gmail ingress relay' : 'earliest reported public relay';
  return `${report.origin_ip} (${basis})`;
}

async function downloadPdf(report: ForensicReport) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF();
  const summary = report.case_summary;
  const artifact = report.email_artifact;
  let y = 18;
  pdf.setFontSize(11);
  const write = (value: string) => {
    for (const line of pdf.splitTextToSize(value, 180)) {
      if (y > 278) { pdf.addPage(); y = 18; }
      pdf.text(line, 15, y);
      y += 6;
    }
  };
  write('ASHielder Forensic Investigation Report');
  write(`Case ${summary.investigation_id}`);
  write(`Subject: ${artifact?.subject || '(No subject)'}`);
  write(`Claimed sender: ${artifact?.sender || 'Unavailable'}`);
  if (artifact?.message_id) write(`Message ID: ${artifact.message_id}`);
  write(`Created (UTC): ${summary.created_at || 'Unavailable'}`);
  write(report.deterministic_summary);
  for (const finding of report.risk_reasons ?? []) write(finding);
  for (const auth of artifact?.reported_authentication ?? []) write(`Reported ${auth.protocol}: ${auth.result}${auth.domain ? ` (${auth.domain})` : ''}`);
  for (const attachment of artifact?.attachments ?? []) write(`Attachment: ${attachment.filename} | SHA-256 ${attachment.sha256}`);
  for (const link of artifact?.links ?? []) write(`Extracted URL: ${link.url}`);
  write(`Observed relay: ${origin(report)}`);
  write('Mail relay locations are estimates for infrastructure.');
  for (const hop of report.geolocation) {
    write(`Hop ${hop.hop_position + 1}: ${hop.ip} | ${hop.hostname || 'Unknown host'} to ${hop.receiving_hostname || 'unknown host'} | ${location(hop)}`);
  }
  if (summary.eml_sha256) write(`Message SHA-256: ${summary.eml_sha256}`);
  if (report.audit_chain_last_hash) write(`Audit chain hash: ${report.audit_chain_last_hash}`);
  for (const item of Object.values(report.evidence_by_type).flat()) {
    write(`${item.key}: ${typeof item.value === 'string' ? item.value : JSON.stringify(item.value) ?? ''}`);
  }
  pdf.save(`ASHielder-${summary.investigation_id}.pdf`);
}

export function PersistedCasePage({ caseId, initialPanel = 'Overview' }: { caseId: string; initialPanel?: Panel }) {
  const { currentUser } = useAuth();
  const { canCreateInvestigation } = useCapabilities();
  const identity = `${currentUser?.id ?? ''}/${caseId}`;
  const [loaded, setLoaded] = useState<{ identity: string; report?: ForensicReport; error?: string }>();
  const [lookup, setLookup] = useState<{ identity: string; pending: boolean; text: string }>();
  const [panel, setPanel] = useState<Panel>(initialPanel);
  const [rerunning, setRerunning] = useState(false);
  const [explanation, setExplanation] = useState<{ pending: boolean; text: string }>();
  useEffect(() => {
    const abort = new AbortController();
    apiClient.get<ForensicReport>(ENDPOINTS.INVESTIGATION_REPORT(caseId), { signal: abort.signal }).then((report) => {
      if (!abort.signal.aborted) setLoaded({ identity, report });
    }).catch((error: unknown) => {
      if (!abort.signal.aborted) setLoaded({ identity, error: error instanceof Error ? error.message : 'Case could not be loaded.' });
    });
    return () => abort.abort();
  }, [caseId, identity]);

  async function locate() {
    setLookup({ identity, pending: true, text: '' });
    try {
      const { located_hops } = await apiClient.post<{ located_hops: number }>(
        ENDPOINTS.INVESTIGATION_GEOLOCATION(caseId), { share_public_relay_ips: true },
      );
      const report = await apiClient.get<ForensicReport>(ENDPOINTS.INVESTIGATION_REPORT(caseId));
      setLoaded((current) => current?.identity === identity ? { identity, report } : current);
      setLookup((current) => current?.identity === identity ? {
        identity, pending: false, text: located_hops > 0 ? 'Relay locations updated.' : 'Providers returned no new locations for these IPs.',
      } : current);
    } catch (error) {
      setLookup((current) => current?.identity === identity ? {
        identity, pending: false, text: error instanceof Error ? error.message : 'Relay lookup failed. Try again.',
      } : current);
    }
  }

  async function openOriginal() {
    try {
      const { download_url } = await apiClient.get<{ download_url: string }>(ENDPOINTS.INVESTIGATION_ARTIFACT(caseId));
      window.location.assign(download_url);
    } catch (error) {
      uiStore.addToast('error', error instanceof Error ? error.message : 'The original email could not be downloaded.');
    }
  }

  async function reinvestigate(file: File) {
    setRerunning(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const result = await apiClient.post<{ new_investigation_id: string }>(ENDPOINTS.INVESTIGATION_REINVESTIGATE(caseId), form);
      uiStore.setActiveCase(result.new_investigation_id);
      uiStore.navigate(`/case/${encodeURIComponent(result.new_investigation_id)}`);
    } catch (error) {
      uiStore.addToast('error', error instanceof Error ? error.message : 'Re-investigation failed.');
    } finally {
      setRerunning(false);
    }
  }

  async function requestExplanation() {
    setExplanation({ pending: true, text: '' });
    try {
      const response = await apiClient.post<{ reasoning_result?: { summary: string }; reason?: string }>(ENDPOINTS.INVESTIGATION_REASON(caseId));
      setExplanation({ pending: false, text: response.reasoning_result?.summary || response.reason || 'AI explanation unavailable.' });
    } catch (error) {
      setExplanation({ pending: false, text: error instanceof Error ? error.message : 'AI explanation unavailable.' });
    }
  }

  if (loaded?.identity !== identity) return <p className="p-6" role="status">Loading case report…</p>;
  const report = loaded.report;
  if (!report) return <p className="p-6 text-rose-600" role="alert">{loaded.error}</p>;

  const email = report.email_artifact;
  const hops = report.geolocation;
  const nodes = hops.flatMap((hop) => hop.lat == null || hop.lng == null ? [] : [{
    id: String(hop.hop_position), lat: hop.lat, lng: hop.lng,
  }]);
  const mapCenter = nodes[0] ? [nodes[0].lng, nodes[0].lat] as [number, number] : undefined;
  const mapKey = nodes.map(({ id, lat, lng }) => `${id}:${lat}:${lng}`).join('|');
  const routes = nodes.slice(1).flatMap((node, index) => {
    const previous = nodes[index];
    return Number(node.id) === Number(previous.id) + 1 ? [{
      id: `${previous.id}-${node.id}`, coordinates: [[previous.lng, previous.lat], [node.lng, node.lat]] as [number, number][],
    }] : [];
  });
  const evidence = Object.values(report.evidence_by_type).flat();
  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <Button type="button" variant="ghost" onClick={() => uiStore.navigate('/inbox')}>Back to Case Inbox</Button>
          <h1 className="break-words text-2xl font-semibold text-slate-900 dark:text-slate-100">{email?.subject || '(No subject)'}</h1>
          <p className="break-all text-sm text-slate-600 dark:text-slate-400">{caseId} · {email?.source === 'gmail' ? 'Gmail' : 'Email'} · {email?.sender || 'Sender unavailable'}</p>
        </div>
        <Button type="button" onClick={() => void downloadPdf(report).catch(() => uiStore.addToast('error', 'Could not download the case report.'))}>Download PDF report</Button>
      </header>

      <nav aria-label="Case sections" className="flex flex-wrap gap-2">
        {panels.map((name) => <Button key={name} type="button" variant={panel === name ? 'primary' : 'outline'} size="sm"
          aria-pressed={panel === name} onClick={() => setPanel(name)}>{name}</Button>)}
      </nav>

      {(panel === 'Overview' || panel === 'Report') && <section className={panelClass}>
        <h2 className="font-semibold">{panel === 'Report' ? 'Forensic report' : 'Investigation summary'}</h2>
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div><dt className="text-slate-500 dark:text-slate-400">Verdict</dt><dd className="font-semibold">{report.case_summary.verdict}</dd></div>
          <div><dt className="text-slate-500 dark:text-slate-400">Risk score</dt><dd className="font-semibold">{Math.round(report.case_summary.risk_score)} / 100</dd></div>
          <div><dt className="text-slate-500 dark:text-slate-400">Confidence</dt><dd className="font-semibold">{Math.round(report.case_summary.confidence * 100)}%</dd></div>
        </dl>
        <p className="text-sm">{report.deterministic_summary}</p>
        <p className="text-sm">Status {report.case_summary.status}</p>
        {(report.risk_reasons?.length ?? 0) > 0 && <ul className="list-disc space-y-1 pl-5 text-sm">
          {report.risk_reasons?.map((reason, index) => <li key={index}>{reason}</li>)}
        </ul>}
        {panel === 'Report' && <>
          {report.case_summary.eml_sha256 && <p className="break-all text-sm">Message SHA-256 {report.case_summary.eml_sha256}</p>}
          {report.audit_chain_last_hash && <p className="break-all text-sm">Audit chain hash {report.audit_chain_last_hash}</p>}
          <Button type="button" variant="outline" onClick={() => saveJson(report)}>Download evidence JSON</Button>
        </>}
      </section>}

      {(panel === 'Overview' || panel === 'Relay map') && <section className={panelClass}>
        <h2 className="font-semibold">Mail relay trace</h2>
        <p className="break-words text-sm">{origin(report)}</p>
        <p className="text-sm text-slate-600 dark:text-slate-400">Locations are estimates for mail infrastructure.</p>
        {report.relay_lookup_available && (
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="outline" isLoading={lookup?.identity === identity && lookup.pending} onClick={() => void locate()}>
              Share relay IPs and locate
            </Button>
            <p className="max-w-lg text-sm text-slate-600 dark:text-slate-400">This sends up to four public mail relay IPs to ipwho.is, IPinfo, or ipapi.co, depending on server configuration. Message content and email addresses stay in ASHielder.</p>
          </div>
        )}
        {lookup?.identity === identity && lookup.text && <p role="status" className="text-sm">{lookup.text}</p>}
        {nodes.length > 0 ? <GeospatialMap key={mapKey} nodes={nodes} routes={routes} initialCenter={mapCenter} initialZoom={nodes.length === 1 ? 3 : 1.2} className="h-72 w-full overflow-hidden rounded-lg" />
          : <p className="text-sm text-slate-600 dark:text-slate-400">The map will display relays with available coordinates.</p>}
        {hops.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead><tr><th className="p-2">Hop</th><th className="p-2">Sending IP</th><th className="p-2">Sending host</th><th className="p-2">Receiving host</th><th className="p-2">Estimated location</th></tr></thead>
              <tbody>{hops.map((hop) => (
                <tr key={hop.hop_position} className="border-t border-slate-200 dark:border-slate-800">
                  <td className="p-2">{hop.hop_position + 1}</td><td className="p-2 font-mono">{hop.ip}</td>
                  <td className="p-2">{hop.hostname || 'Unknown'}</td><td className="p-2">{hop.receiving_hostname || 'Unknown'}</td><td className="p-2">{location(hop)}{hop.provider && ` (Source: ${hop.provider})`}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>}

      {panel === 'Evidence' && <section className={panelClass}>
        <h2 className="font-semibold">Evidence and integrity</h2>
        {report.case_summary.original_available && <Button type="button" variant="outline" onClick={() => void openOriginal()}>Download original email</Button>}
        <h3 className="font-medium">Email headers</h3>
        <p className="break-all text-sm">From {email?.sender || 'Unavailable'} · To {email?.recipients?.join(', ') || 'Unavailable'}</p>
        {email?.message_id && <p className="break-all text-sm">Message ID {email.message_id}</p>}
        {(email?.reply_to || email?.return_path) && <p className="break-all text-sm">Reply-To {email.reply_to || 'Unavailable'} · Return-Path {email.return_path || 'Unavailable'}</p>}
        <h3 className="font-medium">Reported email authentication</h3>
        <div className="grid gap-2 sm:grid-cols-3">{['SPF', 'DKIM', 'DMARC'].map((protocol) => {
          const findings = email?.reported_authentication?.filter((auth) => auth.protocol.toUpperCase() === protocol) ?? [];
          return <p key={protocol} className="break-all rounded border border-slate-200 p-2 text-sm dark:border-slate-800"><strong>{protocol}</strong> {findings.length ? findings.map((auth) => [auth.result, auth.domain].filter(Boolean).join(' ')).join(', ') : 'Unavailable'}</p>;
        })}</div>
        <h3 className="font-medium">Extracted links</h3>
        {!email?.links?.length && <p className="text-sm">No link artifacts are available for this case.</p>}
        {email?.links?.map((link, index) => <p key={index} className="break-all text-sm"><code>{link.url}</code> · {link.source}{link.link_mismatch ? ' · Displayed destination differs' : ''}{link.obfuscated ? ' · Obfuscation detected' : ''}</p>)}
        <h3 className="font-medium">Attachments</h3>
        {!email?.attachments?.length && <p className="text-sm">No attachment artifacts are available for this case.</p>}
        {email?.attachments?.map((item, index) => <p key={index} className="break-all text-sm">{item.filename} · {item.mime_type} · {item.size_bytes} bytes{item.executable_signature ? ' · Executable signature' : ''}{item.archive ? ' · Archive' : ''}<br />SHA-256 {item.sha256}</p>)}
        {report.case_summary.eml_sha256 && <p className="break-all text-sm">Message SHA-256 {report.case_summary.eml_sha256}</p>}
        {report.audit_chain_last_hash && <p className="break-all text-sm">Audit chain hash {report.audit_chain_last_hash}</p>}
        <details className="text-sm">
          <summary className="cursor-pointer py-1">View evidence ({evidence.length})</summary>
          <EvidenceList evidence={evidence} empty="No evidence items were saved." />
        </details>
      </section>}

      {(panel === 'Timeline' || panel === 'Graph' || panel === 'Related cases') && <section className={panelClass}>
        <h2 className="font-semibold">{panel}</h2>
        <CaseActivity key={`${identity}/${panel}`} caseId={caseId} panel={panel} />
      </section>}
      {panel === 'Threat intelligence' && <section className={panelClass}>
        <h2 className="font-semibold">Recorded threat intelligence</h2>
        <EvidenceList evidence={report.evidence_by_type.threat_intelligence ?? []} empty="No threat intelligence results were recorded for this case." />
      </section>}
      {panel === 'AI & ML' && <section className={panelClass}>
        <h2 className="font-semibold">Model signals and evidence gaps</h2>
        {report.content_analysis && <p className="text-sm">Content analysis {report.content_analysis.execution_mode} · Language {report.content_analysis.language}{report.content_analysis.unavailable_reason ? ` · ${report.content_analysis.unavailable_reason}` : ''}</p>}
        <EvidenceList evidence={report.evidence_by_type.ml_signals ?? []} empty="No model signals were recorded for this case." />
        <p className="text-sm">Tools used {report.tools_used?.join(', ') || 'None recorded'}</p>
        {(report.tools_failed?.length ?? 0) > 0 && <p className="text-sm">Tools unavailable or failed {report.tools_failed?.join(', ')}</p>}
        {report.attack_hypotheses?.filter((hypothesis) => ['SUPPORTED', 'UNCERTAIN'].includes(hypothesis.status)).map((hypothesis) => (
          <div key={hypothesis.hypothesis_id} className="text-sm"><strong>{hypothesis.hypothesis_type.replaceAll('_', ' ')}</strong> · {hypothesis.status}
            {hypothesis.reasons?.map((reason) => <p key={reason}>{reason}</p>)}
          </div>
        ))}
        {(report.missing_evidence?.length ?? 0) > 0 && <ul className="list-disc space-y-1 pl-5 text-sm">
          {report.missing_evidence?.map((gap, index) => <li key={index}>{gap}</li>)}
        </ul>}
        {email?.source === 'upload' && report.groq_status === 'GROQ_AVAILABLE_NOT_INVOKED' && <>
          <Button type="button" variant="outline" isLoading={explanation?.pending} onClick={() => void requestExplanation()}>Send case evidence to Groq for explanation</Button>
          {explanation?.text && <p className="whitespace-pre-wrap break-words text-sm" role="status">{explanation.text}</p>}
        </>}
      </section>}
      {panel === 'Evidence' && canCreateInvestigation && email?.source === 'upload' && <section className={panelClass}>
        <h2 className="font-semibold">Re-investigate email</h2>
        <p className="text-sm">Upload an .eml file to create a linked investigation.</p>
        <input aria-label="Email file for re-investigation" type="file" accept=".eml,message/rfc822" disabled={rerunning} onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void reinvestigate(file);
        }} />
      </section>}
    </div>
  );
}
