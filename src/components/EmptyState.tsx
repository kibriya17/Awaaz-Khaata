import type { ReactNode } from 'react'

interface Props {
  title: string
  text?: string
  icon?: ReactNode
  action?: ReactNode
}

/** Friendly empty state with optional call to action. */
export default function EmptyState({ title, text, icon, action }: Props) {
  return (
    <div className="card flex flex-col items-center py-10 text-center">
      <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
        {icon ?? <span className="text-2xl">📒</span>}
      </div>
      <p className="text-lg font-bold">{title}</p>
      {text && <p className="mt-1 max-w-xs text-sm text-slate-500 dark:text-slate-400">{text}</p>}
      {action && <div className="mt-4 w-full max-w-xs">{action}</div>}
    </div>
  )
}
