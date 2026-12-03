import { lazy, Suspense, useEffect } from 'react';
import { BellRing, FileSearch, Mail, MessageSquare, ShieldCheck, Upload } from 'lucide-react';
import { useUI, uiStore } from '../../stores/ui-store.ts';
import { ForensicWorkflowModal } from '../investigation/ForensicWorkflowModal.tsx';
import { ToastContainer } from '../../components/layout/ToastContainer.tsx';
import { LandingNav } from './components/LandingNav.tsx';
import { HeroSection } from './components/HeroSection.tsx';
import { FinalCTA } from './components/FinalCTA.tsx';

const ProductShowcase = lazy(() => import('./components/ProductShowcase.tsx')
  .then(({ ProductShowcase }) => ({ default: ProductShowcase })));

const workflow = [
  { icon: Upload, title: 'Submit a message', description: 'Upload an .eml file or paste a message you want to check.' },
  { icon: FileSearch, title: 'Review the findings', description: 'See which sender details, links, or message patterns contributed to the verdict.' },
  { icon: BellRing, title: 'Act on the warning', description: 'Read the recommended next step and open the investigation for more evidence.' },
];

const channels = [
  { icon: Mail, title: 'Email files', status: 'Available', description: 'Upload an .eml file and open the resulting case.' },
  { icon: MessageSquare, title: 'SMS, WhatsApp, and X', status: 'Manual scan', description: 'Paste message text or load an example.' },
  { icon: ShieldCheck, title: 'Gmail', status: 'Private pilot', description: 'Connect a test account with read-only access and receive in-app warnings for new messages.' },
];

export function LandingPage() {
  const ui = useUI();
  useEffect(() => { window.scrollTo(0, 0); }, []);

  return (
    <div className="dark min-h-screen bg-[#070b14] font-sans text-slate-100 antialiased" style={{ colorScheme: 'dark' }}>
      <a href="#main-content" className="sr-only rounded bg-sky-700 px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100]">Skip to main content</a>
      <LandingNav />
      <main id="main-content" tabIndex={-1}>
        <HeroSection />
        <Suspense fallback={null}>
          <ProductShowcase />
        </Suspense>
        <section id="workflow" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-16 sm:px-8 sm:py-20">
          <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-4xl">From message to evidence</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {workflow.map(({ icon: Icon, title, description }) => (
              <div key={title} className="rounded-xl border border-slate-800 bg-[#101827] p-6">
                <Icon className="mb-4 size-6 text-sky-300" aria-hidden="true" />
                <h3 className="text-base font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-300">{description}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="capabilities" className="scroll-mt-20 border-y border-slate-800/80 bg-[#0b1220]">
          <div className="mx-auto grid max-w-7xl gap-8 px-5 py-16 sm:px-8 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-4xl">Supported channels</h2>
              <p className="mt-3 max-w-sm text-sm leading-6 text-slate-300">Choose how you want to bring a suspicious message into ASHielder.</p>
            </div>
            <ul className="divide-y divide-slate-800 overflow-hidden rounded-xl border border-slate-800 bg-[#101827]">
              {channels.map(({ icon: Icon, title, status, description }) => (
                <li key={title} className="flex items-start gap-3 p-4 sm:p-5">
                  <Icon className="mt-0.5 size-5 shrink-0 text-sky-300" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <h3 className="text-sm font-semibold">{title}</h3>
                      <span className="rounded-md border border-slate-700 px-2 py-0.5 text-xs text-slate-300">{status}</span>
                    </div>
                    <p className="mt-1 text-sm leading-6 text-slate-400">{description}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
        <FinalCTA />
      </main>
      <ToastContainer />
      <ForensicWorkflowModal isOpen={ui.isWorkflowModalOpen} initialSource={ui.workflowModalSource}
        onClose={() => uiStore.closeWorkflowModal()} onCompletedCase={(caseId) => uiStore.navigate(`/case/${caseId}`)} />
    </div>
  );
}
