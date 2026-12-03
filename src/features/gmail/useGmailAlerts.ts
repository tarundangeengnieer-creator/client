import { useEffect, useState } from 'react';
import { ENV } from '../../config/env.ts';
import { uiStore } from '../../stores/ui-store.ts';
import { gmailApi, GmailAlert, GMAIL_ROUTE } from './gmail-api.ts';

export function useGmailAlerts(token: string | null) {
  const [alerts, setAlerts] = useState<GmailAlert[]>([]);

  useEffect(() => {
    setAlerts([]);
    if (!ENV.GMAIL_PILOT || !token) return;

    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const seen = new Set<string>();
    let popupId: string | undefined;
    async function poll() {
      try {
        const next = await gmailApi.alerts();
        if (!active) return;
        const alert = next.find((item) => item.unread && !seen.has(item.message_id));
        if (alert) {
          if (popupId) uiStore.removeToast(popupId);
          const critical = alert.verdict === 'MALICIOUS';
          popupId = uiStore.addToast(critical ? 'error' : 'warning', alert.subject, 15000, {
            title: critical ? 'High-risk Gmail message' : 'Gmail scam warning',
            evidence: (alert.findings.find((finding) => finding.cited) ?? alert.findings[0])?.label,
            action: {
              label: 'View evidence',
              onClick: () => {
                uiStore.navigate(GMAIL_ROUTE + '/' + encodeURIComponent(alert.message_id));
                void markRead(alert.message_id);
              },
            },
          });
        }
        next.forEach((item) => seen.add(item.message_id));
        setAlerts(next);
      } catch {
        // Retain alerts during temporary sync failures.
      } finally {
        if (active) timer = setTimeout(poll, 5000);
      }
    }
    void poll();
    return () => {
      active = false;
      clearTimeout(timer);
      if (popupId) uiStore.removeToast(popupId);
    };
  }, [token]);

  async function markRead(id?: string) {
    try {
      await (id ? gmailApi.readAlert(id) : gmailApi.readAll());
      setAlerts((previous) => previous.map((item) => !id || item.message_id === id
        ? { ...item, unread: false }
        : item));
    } catch {
      uiStore.addToast('error', 'Could not update Gmail alerts.');
    }
  }

  return { alerts, markRead };
}
