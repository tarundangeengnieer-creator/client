import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Search, ShieldAlert } from 'lucide-react';
import { apiClient } from '../../api/client.ts';
import { ENDPOINTS } from '../../api/endpoints.ts';
import { uiStore } from '../../stores/ui-store.ts';
import { Button } from '../../components/ui/Button.tsx';

const channels = {
  sms: {
    label: 'SMS',
    example: 'Bank security: Your account will be suspended. Verify your password at https://bank-review.example/verify',
  },
  whatsapp: {
    label: 'WhatsApp',
    example: 'IT support: Urgent action. Login to verify your password at https://support-check.example/verify',
  },
  x: {
    label: 'X DM',
    example: 'You are the winner of a giveaway. Verify your password at https://prize-claim.example/verify',
  },
} as const;

type Channel = keyof typeof channels;
type MessageScanResult = {
  verdict: 'suspicious' | 'low_signal' | 'inconclusive';
  indicators: string[];
  recommended_action: string;
};

const routineExample = 'Can we meet in the library at 3 pm to review the project?';
const inputStyle = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-sky-500 dark:border-slate-700 dark:bg-slate-950/50 dark:text-white';
const exampleStyle = 'py-1 text-xs font-medium text-sky-700 dark:text-sky-300 underline-offset-4 hover:underline disabled:opacity-50';

export function MessageScanPanel() {
  const [channel, setChannel] = useState<Channel>('sms');
  const [text, setText] = useState('');
  const [isExample, setIsExample] = useState(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<MessageScanResult | null>(null);
  const activeRequest = useRef<symbol | null>(null);

  useEffect(() => () => { activeRequest.current = null; }, []);

  function updateText(value: string, example = false) {
    setText(value);
    setIsExample(example);
    setResult(null);
  }

  async function scan() {
    if (!text.trim() || activeRequest.current) return;
    const request = Symbol();
    activeRequest.current = request;
    setPending(true);
    setResult(null);
    try {
      const response = await apiClient.post<MessageScanResult>(
        ENDPOINTS.MESSAGE_SCAN, { channel, text: text.trim() }, { timeoutMs: 10000 },
      );
      if (activeRequest.current !== request) return;
      setResult(response);
      if (response.verdict === 'suspicious') {
        uiStore.addToast('warning', `Potential scam detected in ${isExample ? 'sample ' : ''}${channels[channel].label}.`);
      }
    } catch {
      if (activeRequest.current !== request) return;
      setResult({
        verdict: 'inconclusive',
        indicators: [],
        recommended_action: 'The scanner could not complete this request. Try again or verify through the sender’s official app or site.',
      });
    } finally {
      if (activeRequest.current === request) {
        activeRequest.current = null;
        setPending(false);
      }
    }
  }

  const suspicious = result?.verdict === 'suspicious';
  const inconclusive = result?.verdict === 'inconclusive';

  return (
    <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void scan(); }}>
      <label className="grid gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
        Message channel
        <select className={inputStyle} value={channel} disabled={pending} onChange={(event) => {
          setChannel(event.target.value as Channel);
          updateText('');
        }}>
          {Object.entries(channels).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
        Message text
        <textarea className={`${inputStyle} min-h-28 resize-y`} value={text} disabled={pending} maxLength={4000}
          onChange={(event) => updateText(event.target.value)} placeholder="Paste the message you want to check" />
      </label>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        <button type="button" className={exampleStyle} disabled={pending} onClick={() => updateText(channels[channel].example, true)}>
          Load scam example
        </button>
        <button type="button" className={exampleStyle} disabled={pending} onClick={() => updateText(routineExample, true)}>
          Load routine example
        </button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-slate-700 dark:text-slate-300">
          {isExample ? `Synthetic ${channels[channel].label} example` : 'Manual scan · No case saved'}
        </span>
        <Button type="submit" variant="primary" disabled={!text.trim()} isLoading={pending}
          leftIcon={<Search className="h-4 w-4" />}>
          {pending ? 'Scanning…' : 'Scan message'}
        </Button>
      </div>
      {result && (
        <section role={suspicious ? 'alert' : 'status'} className={`rounded-xl border p-4 ${
          suspicious ? 'border-rose-400/50 bg-rose-500/10' : inconclusive ? 'border-amber-400/50 bg-amber-500/10' : 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-950/50'
        }`}>
          <div className="flex items-center gap-2">
            {suspicious ? <ShieldAlert className="h-5 w-5 text-rose-700 dark:text-rose-300" /> : inconclusive ? <AlertCircle className="h-5 w-5 text-amber-700 dark:text-amber-300" /> : null}
            <h3 className="font-semibold text-slate-900 dark:text-white">
              {suspicious ? 'Potential scam detected' : inconclusive ? 'Inconclusive' : 'No strong scam indicators found'}
            </h3>
          </div>
          {result.indicators.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-200">
              {result.indicators.map((indicator) => <li key={indicator}>{indicator}</li>)}
            </ul>
          )}
          <p className="mt-3 text-sm text-slate-700 dark:text-slate-200">{result.recommended_action}</p>
        </section>
      )}
    </form>
  );
}
