import { useState } from 'react';
import { ArrowRight, Menu, X } from 'lucide-react';
import { AshielderLogo } from '../../../components/ui/AshielderLogo.tsx';
import { Button } from '../../../components/ui/Button.tsx';
import { ENV } from '../../../config/env.ts';
import { useAuth } from '../../../stores/auth-store.ts';
import { uiStore } from '../../../stores/ui-store.ts';
import { GMAIL_ROUTE } from '../../gmail/gmail-api.ts';

const links = [
  { label: 'Sample cases', href: '#technology' },
  { label: 'How it works', href: '#workflow' },
  { label: 'Channels', href: '#capabilities' },
  { label: 'Data handling', href: '#privacy' },
];

export function LandingNav() {
  const { isAuthenticated } = useAuth();
  const [open, setOpen] = useState(false);
  const label = isAuthenticated ? 'Open workspace' : 'Sign in';

  function enterWorkspace() {
    setOpen(false);
    if (!isAuthenticated) uiStore.navigate('/login');
    else uiStore.navigate(ENV.GMAIL_PILOT ? GMAIL_ROUTE : '/overview');
  }

  return (
    <header className="fixed inset-x-0 top-0 z-40 border-b border-slate-800/80 bg-[#070b14]/95 backdrop-blur-md">
      <nav aria-label="Main navigation" className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
        <a href="#main-content" aria-label="ASHielder home" className="rounded focus-visible:outline-2 focus-visible:outline-sky-400" onClick={() => setOpen(false)}>
          <AshielderLogo size="sm" theme="dark" tagline="" />
        </a>
        <div className="hidden items-center gap-7 text-sm text-slate-300 sm:flex">
          {links.map((item) => (
            <a key={item.href} href={item.href} className="rounded hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400">{item.label}</a>
          ))}
        </div>
        <Button type="button" variant="primary" size="md" className="hidden sm:inline-flex"
          rightIcon={<ArrowRight className="size-4" />} onClick={enterWorkspace}>{label}</Button>
        <Button type="button" variant="outline" size="sm" className="sm:hidden"
          aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} aria-controls="landing-mobile-nav"
          onClick={() => setOpen((value) => !value)}>{open ? <X className="size-4" /> : <Menu className="size-4" />}</Button>
      </nav>
      {open && (
        <div id="landing-mobile-nav" className="space-y-2 border-t border-slate-800 px-5 py-4 sm:hidden">
          {links.map((item) => (
            <a key={item.href} href={item.href} onClick={() => setOpen(false)} className="block rounded px-3 py-2 text-sm text-slate-200 hover:bg-slate-800">{item.label}</a>
          ))}
          <Button type="button" variant="primary" className="w-full" onClick={enterWorkspace}>{label}</Button>
        </div>
      )}
    </header>
  );
}
