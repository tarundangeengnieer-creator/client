import React from 'react';
import { useUI, uiStore } from '../../stores/ui-store.ts';
import { CheckCircle, AlertCircle, ArrowRight, Info, XCircle, X } from 'lucide-react';

export const ToastContainer: React.FC = () => {
  const ui = useUI();

  return (
    <div className="fixed inset-x-4 bottom-4 z-[60] flex flex-col gap-2 pointer-events-none sm:inset-x-auto sm:bottom-8 sm:right-6 sm:w-full sm:max-w-sm" aria-live="polite">
      {ui.toasts.map((toast) => {
        const icons = {
          success: <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />,
          warning: <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />,
          error: <XCircle className="w-4 h-4 text-rose-400 shrink-0" />,
          info: <Info className="w-4 h-4 text-sky-400 shrink-0" />,
        };

        const borders = {
          success: 'border-emerald-800/80 bg-slate-900/95 text-emerald-200',
          warning: 'border-amber-800/80 bg-slate-900/95 text-amber-200',
          error: 'border-rose-800/80 bg-slate-900/95 text-rose-200',
          info: 'border-sky-800/80 bg-slate-900/95 text-sky-200',
        };

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start justify-between gap-2.5 rounded-lg border shadow-xl backdrop-blur-xs transition-all motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-3 duration-200 ${borders[toast.type]} ${toast.details ? 'p-4 text-sm' : 'p-3 text-xs font-mono'}`}
          >
            <div className="flex min-w-0 items-start gap-2.5">
              {icons[toast.type]}
              <div className="min-w-0 leading-snug">
                {toast.details && <p className="mb-1 font-semibold">{toast.details.title}</p>}
                <p className={`break-words text-slate-100 ${toast.details ? 'line-clamp-2' : ''}`}>{toast.message}</p>
                {toast.details && (
                  <>
                    {toast.details.evidence && <p className="mt-1 text-xs leading-relaxed text-slate-300">{toast.details.evidence}</p>}
                    <button type="button" className="mt-2 inline-flex min-h-8 items-center gap-1.5 rounded-md border border-white/20 px-2.5 font-medium text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-sky-400" onClick={() => {
                      toast.details?.action.onClick();
                      uiStore.removeToast(toast.id);
                    }}>
                      {toast.details.action.label}<ArrowRight className="size-3.5" aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
            </div>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => uiStore.removeToast(toast.id)}
              className="text-slate-400 hover:text-slate-100 p-0.5 rounded cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
