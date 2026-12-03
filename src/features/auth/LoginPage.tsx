import { useState, type FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff, MailCheck, Moon, ShieldCheck, Sun } from 'lucide-react';
import { AshielderLogo } from '../../components/ui/AshielderLogo.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { ENV } from '../../config/env.ts';
import { authStore } from '../../stores/auth-store.ts';
import { uiStore, useUI } from '../../stores/ui-store.ts';
import { apiClient } from '../../api/client.ts';
import { ENDPOINTS } from '../../api/endpoints.ts';
import { DomainError } from '../../api/errors.ts';

const field = 'h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/45 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500';

function signupError(error: unknown): string {
  if (error instanceof DomainError) {
    if (error.status === 409) return 'This email already has an account. Sign in to continue.';
    if (error.status === 422) {
      const response = error.details as { detail?: { loc?: string[] }[] } | undefined;
      const fields = Array.isArray(response?.detail) ? response.detail : [];
      if (fields.some(({ loc }) => loc?.includes('email'))) return 'Enter a valid email address.';
      if (fields.some(({ loc }) => loc?.includes('password'))) return 'Use at least 8 characters and at most 72 UTF-8 bytes.';
    }
    if (error.status === 429) return 'Too many attempts. Wait a minute and try again.';
  }
  return 'Could not create your account. Check that the server is running and try again.';
}

export function LoginPage() {
  const { theme } = useUI();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [createAccount, setCreateAccount] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError('');
    setNotice('');
    try {
      if (createAccount) {
        await apiClient.post(ENDPOINTS.SIGNUP, { email: email.trim(), password }, { skipAuth: true });
      }
      if (await authStore.login(email, password)) {
        uiStore.navigate('/overview');
        return;
      }
      if (createAccount) {
        setCreateAccount(false);
        setNotice('Account created. Sign in to continue.');
      } else {
        setError('Sign-in failed. Check your email and password and try again.');
      }
    } catch (error) {
      setError(signupError(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="min-h-dvh bg-[#f2f5f9] px-4 py-6 text-slate-900 dark:bg-[#070b14] dark:text-slate-100 sm:px-8">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4">
        <button type="button" onClick={() => uiStore.navigate('/')} aria-label="ASHielder home" className="rounded-lg p-1 focus-visible:outline-2 focus-visible:outline-sky-500">
          <AshielderLogo size="sm" theme={theme} tagline="" />
        </button>
        <Button variant="outline" size="sm" type="button" aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'} onClick={() => uiStore.toggleTheme()}>
          {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
        </Button>
      </header>

      <div className="mx-auto mt-10 grid w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5 dark:border-slate-800 dark:bg-slate-900 dark:shadow-black/20 sm:mt-16 md:grid-cols-[0.9fr_1.1fr]">
        <aside className="flex flex-col justify-between gap-8 bg-[#101e32] px-6 py-7 text-white sm:px-8 md:p-9">
          <div>
            <div className="mb-4 inline-flex rounded-xl border border-sky-300/25 bg-sky-400/10 p-2.5 text-sky-300">
              <ShieldCheck className="size-6" aria-hidden="true" />
            </div>
            <p className="max-w-xs text-2xl font-semibold leading-tight tracking-tight">Investigate suspicious messages</p>
            <p className="mt-3 max-w-xs text-sm leading-6 text-slate-300">
              Review why an email or message was flagged and decide what to do next.
            </p>
          </div>
          {ENV.GMAIL_PILOT && (
            <p className="flex items-center gap-2 border-t border-white/15 pt-4 text-sm text-slate-300">
              <MailCheck className="size-4 shrink-0 text-sky-300" aria-hidden="true" /> Read-only Gmail integration
            </p>
          )}
        </aside>

        <section className="p-6 sm:p-8 md:p-10" aria-labelledby="sign-in-heading">
          <h1 id="sign-in-heading" className="text-2xl font-semibold tracking-tight">{createAccount ? 'Create account' : 'Sign in'}</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{createAccount ? 'Set up your private ASHielder workspace.' : 'Use your ASHielder workspace account.'}</p>
          <form onSubmit={signIn} className="mt-6 space-y-4">
            {error && (
              <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                {error}
              </p>
            )}
            {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">{notice}</p>}
            <div className="space-y-1.5">
              <label htmlFor="auth-email-input" className="block text-sm font-medium">Email address</label>
              <input id="auth-email-input" type="email" autoComplete="username" placeholder="you@company.com"
                required value={email} onChange={(event) => setEmail(event.target.value)} className={field} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="auth-password-input" className="block text-sm font-medium">Password</label>
              <div className="relative">
                <input id="auth-password-input" type={showPassword ? 'text' : 'password'} autoComplete={createAccount ? 'new-password' : 'current-password'}
                  minLength={createAccount ? 8 : undefined} maxLength={72} required value={password} onChange={(event) => setPassword(event.target.value)} className={field + ' pr-12'} />
                <button type="button" onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute right-1 top-1 grid size-9 place-items-center rounded-md text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-sky-500 dark:text-slate-400 dark:hover:bg-slate-800">
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>
            {createAccount && <p className="text-xs text-slate-600 dark:text-slate-400">Use at least 8 characters.</p>}
            <Button type="submit" variant="primary" size="lg" isLoading={pending} className="w-full" rightIcon={<ArrowRight className="size-4" />}>
              {createAccount ? pending ? 'Creating account...' : 'Create account' : pending ? 'Signing in...' : 'Sign In'}
            </Button>
          </form>

          <p className="mt-5 flex flex-wrap items-baseline gap-x-2 text-sm text-slate-600 dark:text-slate-400">
            {createAccount ? 'Already have an account?' : 'New to ASHielder?'}
            <button type="button" disabled={pending} className="rounded font-semibold text-sky-700 hover:underline focus-visible:outline-2 focus-visible:outline-sky-500 dark:text-sky-300"
              onClick={() => { setCreateAccount(!createAccount); setError(''); setNotice(''); setPassword(''); setShowPassword(false); }}>
              {createAccount ? 'Sign in' : 'Create account'}
            </button>
          </p>
          {ENV.LOCAL_DEMO && (
            <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
              <Button type="button" variant="outline" className="w-full" onClick={() => {
                if (authStore.startDemoSession()) uiStore.navigate('/overview');
              }}>Try Demo</Button>
              <p className="mt-2 text-center text-xs text-slate-600 dark:text-slate-400">Explore a workspace with sample cases.</p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
