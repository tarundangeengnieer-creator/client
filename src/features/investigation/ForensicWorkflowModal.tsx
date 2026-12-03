import { useEffect, useRef, useState } from 'react';
import { FileText, Mail, MessageSquare, Upload } from 'lucide-react';
import { apiClient } from '../../api/client.ts';
import { mapInvestigationResult } from '../../api/dto-mappers.ts';
import { ENDPOINTS } from '../../api/endpoints.ts';
import { Button } from '../../components/ui/Button.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { SeverityBadge } from '../../components/ui/SeverityBadge.tsx';
import { InvestigationResult, InvestigationStatus, Verdict } from '../../contracts/backend.ts';
import { mapInvestigationToCaseViewModel } from '../../domain/mappers/case-mapper.ts';
import { formatBytes, formatScore } from '../../lib/formatters.ts';
import { casesStore, makeInvestigation } from '../../stores/cases-store.ts';
import { uiStore } from '../../stores/ui-store.ts';
import { MessageScanPanel } from './MessageScanPanel.tsx';

export type IngestionSource = 'gmail' | 'microsoft' | 'eml' | 'server' | 'paste';

type EmailDetails = { subject: string; sender: string; recipient: string };
type EmailSample = EmailDetails & {
  id: string;
  source: 'eml' | 'microsoft';
  verdict: Verdict;
  riskScore: number;
  confidence: number;
  findings: string[];
};
type ScanState =
  | { status: 'scanning' }
  | { status: 'error'; message: string }
  | { status: 'done'; email: EmailDetails; result: InvestigationResult; simulated: boolean };

interface ForensicWorkflowModalProps {
  isOpen: boolean;
  initialSource: IngestionSource;
  initialFile?: File;
  onClose: () => void;
  onCompletedCase?: (caseId: string) => void;
}

const emailSamples: EmailSample[] = [
  {
    id: 'spec-invoice',
    source: 'eml',
    subject: 'Invoice #78291',
    sender: 'accounts@vendor-billing-desk.com',
    recipient: 'finance@targetcorp.in',
    verdict: Verdict.SUSPICIOUS,
    riskScore: 68,
    confidence: 0.74,
    findings: [
      'Altered bank wire coordinates embedded in PDF attachment',
      'Sender display name mimics trusted vendor with mismatched return-path',
      'DKIM signature missing and no valid DMARC assertion',
    ],
  },
  {
    id: 'spec-bec',
    source: 'eml',
    subject: 'BEC / Wire Transfer',
    sender: 'ceo-office@targetcorp-urgent.in',
    recipient: 'cfo@targetcorp.in',
    verdict: Verdict.MALICIOUS,
    riskScore: 92,
    confidence: 0.88,
    findings: [
      'Origin IP 185.220.101.5 identified as known Tor Exit node (Frankfurt, DE)',
      'Lookalike domain registered 4 hours prior to transit',
      'Executive impersonation requesting urgent offshore wire transfer',
    ],
  },
  {
    id: 'spec-zendesk',
    source: 'eml',
    subject: 'Legitimate Zendesk Notification',
    sender: 'support@zendesk.com',
    recipient: 'secops@targetcorp.in',
    verdict: Verdict.BENIGN,
    riskScore: 8,
    confidence: 0.95,
    findings: [
      'Cryptographic SPF/DKIM/DMARC pass with verified zendesk.com alignment',
      'Known corporate SaaS infrastructure relay',
      'No anomalous URLs or deceptive attachment payloads detected',
    ],
  },
  {
    id: 'spec-o365',
    source: 'microsoft',
    subject: 'Office 365 Password Expiry Notice',
    sender: 'admin@office365-security-update.in',
    recipient: 'staff@targetcorp.in',
    verdict: Verdict.MALICIOUS,
    riskScore: 89,
    confidence: 0.85,
    findings: [
      'Brand impersonation targeting Microsoft 365 enterprise credentials',
      'Sender domain office365-security-update.in registered recently on bulletproof host',
      'SPF hardfail and missing DKIM signature',
    ],
  },
];

const findingLabels: Record<string, string> = {
  'auth_spf_result:fail': 'SPF check failed',
  'auth_dkim_result:fail': 'DKIM check failed',
  'auth_dmarc_result:fail': 'DMARC check failed',
  reply_to_domain_mismatch: 'The reply-to domain differs from the sender’s domain',
  return_path_domain_mismatch: 'The return-path domain differs from the sender’s domain',
  'url_ml_risk:MALICIOUS': 'The link classifier flagged a potentially malicious link',
};

function validateFile(file: File) {
  if (!/\.eml$/i.test(file.name) && file.type !== 'message/rfc822') return 'Choose an .eml email file.';
  if (file.size === 0) return 'This email file is empty.';
  if (file.size > 10_000_000) return 'Choose an email file up to 10 MB.';
  return null;
}

function AnalyzeDialog({
  initialSource,
  initialFile,
  onClose,
  onCompletedCase,
}: Omit<ForensicWorkflowModalProps, 'isOpen'>) {
  const [tab, setTab] = useState<'email' | 'message'>('email');
  const [file, setFile] = useState(initialFile ?? null);
  const [pastedEmail, setPastedEmail] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [scan, setScan] = useState<ScanState | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const activeAttempt = useRef<symbol | null>(null);

  useEffect(() => () => { activeAttempt.current = null; }, []);

  const fileError = file ? validateFile(file) : null;
  const scanning = scan?.status === 'scanning';
  const samples = emailSamples.filter((sample) => {
    if (initialSource === 'microsoft') return sample.source === 'microsoft';
    if (initialSource === 'gmail') return sample.source !== 'microsoft';
    return true;
  });

  function showResult(email: EmailDetails, result: InvestigationResult, simulated = false) {
    casesStore.addCase(mapInvestigationToCaseViewModel(result, email), result);
    setScan({ status: 'done', email, result, simulated });
  }

  async function analyze(fileToScan: File) {
    if (activeAttempt.current || validateFile(fileToScan)) return;
    const attempt = Symbol();
    activeAttempt.current = attempt;
    setFile(fileToScan);
    setScan({ status: 'scanning' });

    try {
      const text = await fileToScan.text();
      const [headers] = text.split(/\r?\n\r?\n/, 1);
      const email = {
        subject: headers.match(/^Subject:[ \t]*(.+)$/im)?.[1].trim() || fileToScan.name,
        sender: headers.match(/^From:[ \t]*(.+)$/im)?.[1].trim() || 'Sender unavailable',
        recipient: headers.match(/^To:[ \t]*(.+)$/im)?.[1].trim() || 'Recipient unavailable',
      };
      if (activeAttempt.current !== attempt) return;

      const form = new FormData();
      form.append('file', fileToScan);
      const raw = await apiClient.postForm<InvestigationResult>(
        ENDPOINTS.INVESTIGATIONS_ANALYZE, form, { timeoutMs: 25000 },
      );
      if (activeAttempt.current !== attempt) return;
      if (!raw?.investigation_id || !Object.values(Verdict).includes(raw.verdict)) {
        throw new Error('The backend did not return a valid scan result.');
      }

      const result = mapInvestigationResult(raw);
      showResult(email, result);
      if (result.verdict === Verdict.SUSPICIOUS || result.verdict === Verdict.MALICIOUS) {
        uiStore.addToast('warning', 'Potential scam detected in uploaded email.');
      }
    } catch (error) {
      if (activeAttempt.current !== attempt) return;
      const message = error instanceof Error && 'code' in error && error.code === 'NETWORK_ERROR'
        ? 'The scanner is unreachable. Check that the backend is running and retry.'
        : error instanceof Error ? error.message : 'Try scanning this email again.';
      setScan({ status: 'error', message });
    } finally {
      if (activeAttempt.current === attempt) activeAttempt.current = null;
    }
  }

  function selectFile(next: File) {
    if (activeAttempt.current) return;
    setFile(next);
    setScan(null);
  }

  function previewSample(sample: EmailSample) {
    setFile(null);
    showResult(sample, makeInvestigation({
      investigation_id: `ASH-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      verdict: sample.verdict,
      risk_score: sample.riskScore,
      confidence: sample.confidence,
      risk_reasons: sample.findings,
      status: InvestigationStatus.COMPLETED,
    }), true);
  }

  function openCase(email: EmailDetails, result: InvestigationResult) {
    const id = result.investigation_id;
    uiStore.setActiveCase(id, email.subject, result.verdict, result.risk_score, result.confidence);
    onClose();
    if (onCompletedCase) onCompletedCase(id);
    uiStore.navigate(`/case/${id}`);
  }

  return (
    <Modal isOpen title="Analyze Message" description="Upload an email file or paste a message to check it." onClose={onClose} maxWidth="md" className="rounded-xl">
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 dark:bg-slate-950/60 p-1" aria-label="Scan type" role="group">
        {([{ id: 'email', label: 'Email', Icon: Mail }, { id: 'message', label: 'Message', Icon: MessageSquare }] as const)
          .map(({ id, label, Icon }) => (
            <button key={id} type="button" aria-pressed={tab === id} disabled={scanning} onClick={() => setTab(id)}
              className={`flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-sky-400 ${tab === id
                ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white' : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'}`}>
              <Icon className="size-4" aria-hidden="true" /> {label}
            </button>
          ))}
      </div>

      {tab === 'message' ? <MessageScanPanel /> : (
        <div className="space-y-4">
          <div
            onDragOver={(event) => { event.preventDefault(); if (!scanning) setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragOver(false);
              if (event.dataTransfer.files[0]) selectFile(event.dataTransfer.files[0]);
            }}
            className={`flex min-h-32 flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-4 text-center ${dragOver
              ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/50' : 'border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-950/30'}`}
          >
            {file ? <FileText className="size-5 text-sky-400" aria-hidden="true" /> : <Upload className="size-5 text-slate-400" aria-hidden="true" />}
            <div className="w-full min-w-0">
              <p className="break-all text-sm font-medium text-slate-900 dark:text-slate-100">{file ? file.name : 'Drop an .eml file here'}</p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{file ? formatBytes(file.size) : 'Up to 10 MB'}</p>
            </div>
            <input
              ref={input}
              type="file"
              accept=".eml,message/rfc822"
              aria-label="Email file"
              hidden
              disabled={scanning}
              onChange={(event) => {
                const next = event.currentTarget.files?.[0];
                if (next) selectFile(next);
                event.currentTarget.value = '';
              }}
            />
            <button type="button" disabled={scanning} onClick={() => input.current?.click()}
              className="text-sm font-medium text-sky-700 dark:text-sky-300 underline-offset-4 hover:underline disabled:opacity-50">
              {file ? 'Change file' : 'Choose file'}
            </button>
          </div>

          {fileError && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{fileError}</p>}
          {scan?.status === 'error' && (
            <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
              {scan.message}
            </p>
          )}
          {scan?.status === 'done' && (
            <section aria-live="polite" className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950/40">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs text-slate-600 dark:text-slate-400">{scan.simulated ? 'Simulated email result' : 'Email scan result'}</p>
                  <h4 className="break-words font-semibold text-slate-900 dark:text-slate-100">{scan.email.subject}</h4>
                </div>
                <SeverityBadge severity={scan.result.verdict} showIcon />
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300">
                Risk score {formatScore(scan.result.risk_score)}/100
                {scan.result.status === InvestigationStatus.INCONCLUSIVE && ' · Investigation inconclusive'}
              </p>
              {scan.result.risk_reasons.length > 0 && (
                <ul className="list-disc space-y-1 pl-4 text-sm text-slate-700 dark:text-slate-300">
                  {[...new Set(scan.result.risk_reasons)].slice(0, 4).map((reason) => (
                    <li key={reason}>{findingLabels[reason] ?? reason.replaceAll('_', ' ')}</li>
                  ))}
                </ul>
              )}
              {(scan.result.verdict === Verdict.MALICIOUS || scan.result.verdict === Verdict.SUSPICIOUS) && (
                <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-950 dark:border-sky-500/25 dark:bg-sky-500/10 dark:text-sky-100">
                  <p className="font-semibold">Recommended action</p>
                  <p className="mt-1">Verify the sender through a known contact method before opening links or sharing information.</p>
                </div>
              )}
              <Button type="button" variant="outline" size="sm" onClick={() => openCase(scan.email, scan.result)}>View case</Button>
            </section>
          )}

          {scan?.status !== 'done' && (
            <Button type="button" variant="primary" className="w-full" disabled={!file || Boolean(fileError)}
              isLoading={scanning} onClick={() => { if (file) void analyze(file); }}>
              {scanning ? 'Scanning email…' : scan?.status === 'error' ? 'Retry scan' : 'Scan email'}
            </Button>
          )}

          {!scanning && (
            <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800 text-sm">
              <details open={initialSource === 'paste' || undefined}>
                <summary className="cursor-pointer text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white">Paste raw email</summary>
                <div className="mt-2 space-y-2">
                  <textarea
                    aria-label="Raw email"
                    className="w-full rounded-md border border-slate-300 bg-white p-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100"
                    rows={4}
                    placeholder="Paste the original email, including its headers."
                    value={pastedEmail}
                    onChange={(event) => setPastedEmail(event.target.value)}
                  />
                  <Button type="button" variant="outline" size="sm" disabled={!pastedEmail.trim()}
                    onClick={() => {
                      const next = new File([pastedEmail], 'pasted-email.eml', { type: 'message/rfc822' });
                      selectFile(next);
                      void analyze(next);
                    }}>
                    Scan pasted email
                  </Button>
                </div>
              </details>
              <details open={initialSource === 'gmail' || initialSource === 'microsoft' || undefined}>
                <summary className="cursor-pointer text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white">
                  {initialSource === 'gmail' ? 'Gmail samples' : initialSource === 'microsoft' ? 'Microsoft 365 sample' : 'Sample emails'}
                </summary>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">These examples show simulated results.</p>
                <div className="mt-1 space-y-1">
                  {samples.map((sample) => (
                    <button key={sample.id} type="button" onClick={() => previewSample(sample)}
                      className="block w-full rounded-md px-2 py-1.5 text-left text-sm text-sky-700 hover:bg-slate-100 dark:text-sky-300 dark:hover:bg-slate-800">
                      {sample.subject}
                    </button>
                  ))}
                </div>
              </details>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

export function ForensicWorkflowModal({ isOpen, ...props }: ForensicWorkflowModalProps) {
  return isOpen ? <AnalyzeDialog key={props.initialSource} {...props} /> : null;
}
