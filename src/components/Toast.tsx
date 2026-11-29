import { useToastStore } from '../store/useToastStore'

/** Renders the toast stack above the bottom navigation. */
export default function Toast() {
  const toasts = useToastStore((s) => s.toasts)
  const dismiss = useToastStore((s) => s.dismiss)

  if (!toasts.length) return null

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-24 z-40 mx-auto flex w-full max-w-md flex-col gap-2 px-4"
      role="status"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto flex items-center gap-3 rounded-2xl px-4 py-3 shadow-card ${
            toast.tone === 'error'
              ? 'bg-red-600 text-white'
              : toast.tone === 'info'
                ? 'bg-slate-800 text-white'
                : 'bg-slate-900 text-white'
          }`}
        >
          <p className="flex-1 text-sm font-semibold">{toast.message}</p>
          {toast.action && (
            <button
              type="button"
              onClick={() => {
                toast.action?.onClick()
                dismiss(toast.id)
              }}
              className="min-h-[40px] rounded-xl bg-white/15 px-3 text-sm font-bold uppercase tracking-wide text-white"
            >
              {toast.action.label}
            </button>
          )}
          <button
            type="button"
            onClick={() => dismiss(toast.id)}
            aria-label="Dismiss"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-white/80 hover:bg-white/10"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  )
}
