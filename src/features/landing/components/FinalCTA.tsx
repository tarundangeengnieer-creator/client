import { ArrowRight } from 'lucide-react';
import { Button } from '../../../components/ui/Button.tsx';
import { AshielderLogo } from '../../../components/ui/AshielderLogo.tsx';
import { ENV } from '../../../config/env.ts';
import { uiStore } from '../../../stores/ui-store.ts';
import { useAuth } from '../../../stores/auth-store.ts';
import { GMAIL_ROUTE } from '../../gmail/gmail-api.ts';

export function FinalCTA() {
  const { isAuthenticated } = useAuth();

  return (
    <footer className="mx-auto max-w-7xl px-5 sm:px-8">
      <section id="privacy" aria-labelledby="privacy-heading" className="flex scroll-mt-20 flex-col items-start justify-between gap-6 py-14 sm:flex-row sm:items-center">
        <div>
          <h2 id="privacy-heading" className="text-xl font-semibold text-white">Gmail data handling</h2>
          <p className="mt-2 max-w-[36rem] text-sm leading-6 text-slate-300">
            Gmail messages are analyzed locally in memory. The pilot stores inbox details, scan findings, and alert status on the local server. Disconnecting clears that stored data.
          </p>
        </div>
        <Button type="button" variant="primary" onClick={() => uiStore.navigate(isAuthenticated ? ENV.GMAIL_PILOT ? GMAIL_ROUTE : '/overview' : '/login')}
          rightIcon={<ArrowRight className="size-4" />}>{isAuthenticated ? 'Open workspace' : 'Sign in'}</Button>
      </section>
      <div className="flex flex-wrap items-center justify-between gap-5 border-t border-slate-800 py-6">
        <AshielderLogo size="sm" theme="dark" tagline="" />
        <nav aria-label="Footer" className="flex flex-wrap gap-5 text-sm text-slate-300">
          <a href="#workflow" className="hover:text-white">How it works</a>
          <a href="#capabilities" className="hover:text-white">Channels</a>
          <a href="#privacy" className="hover:text-white">Data handling</a>
        </nav>
      </div>
    </footer>
  );
}
