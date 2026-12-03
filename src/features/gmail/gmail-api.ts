import { apiClient } from '../../api/client.ts';

export const GMAIL_ROUTE = '/investigation/gmail';
const base = '/api/v1/integrations/gmail';

export interface GmailConnection {
  status: 'disconnected' | 'connected' | 'sync_error' | 'reconnect';
  email: string | null;
  last_sync_ms: number | null;
  groq_available: boolean;
  groq_enabled: boolean;
}

export interface GmailFinding {
  type: string;
  source: string;
  label: string;
  cited?: boolean;
}

export interface GmailMessage {
  id: string;
  subject: string;
  sender: string;
  received_ms: number;
  case_id: string | null;
  scan_status: 'unscanned' | 'queued' | 'scanning' | 'scanned' | 'unavailable';
  result: {
    verdict: string;
    verdict_source?: 'local' | 'groq' | 'local_fallback' | 'local_safety';
    verdict_model?: string | null;
    local_verdict?: string;
    status: string;
    risk_score: number;
    findings: GmailFinding[];
    checked: string[];
    recommended_action: string;
  } | null;
}

export interface GmailAlert {
  message_id: string;
  subject: string;
  verdict: string;
  findings: GmailFinding[];
  created_ms: number;
  unread: boolean;
}

const messagePath = (id: string) => base + '/messages/' + encodeURIComponent(id);

export const gmailApi = {
  connection: () => apiClient.get<GmailConnection>(base + '/connection'),
  connect: () => apiClient.post<{ authorization_url: string }>(base + '/connect', undefined, { credentials: 'include' }),
  setGroq: (enabled: boolean) => apiClient.post<{ enabled: boolean }>(base + '/connection/ai-verdicts', { enabled }),
  disconnect: () => apiClient.request<{ revoked: boolean }>(base + '/connection', { method: 'DELETE' }),
  messages: () => apiClient.get<GmailMessage[]>(base + '/messages'),
  message: (id: string) => apiClient.get<GmailMessage>(messagePath(id)),
  investigate: (id: string) => apiClient.post<{ case_id: string }>(messagePath(id) + '/investigate', undefined, { timeoutMs: 60000 }),
  alerts: () => apiClient.get<GmailAlert[]>(base + '/alerts'),
  readAlert: (id: string) => apiClient.post(base + '/alerts/' + encodeURIComponent(id) + '/read'),
  readAll: () => apiClient.post(base + '/alerts/read'),
};
