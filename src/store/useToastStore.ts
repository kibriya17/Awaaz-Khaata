/**
 * Toast queue. Used after saves to offer a 10-second Undo, and for short
 * confirmations. Timers live here so a toast disappears even if the screen
 * unmounts.
 */
import { create } from 'zustand'

export type ToastTone = 'success' | 'error' | 'info'

export interface ToastAction {
  label: string
  onClick: () => void
}

export interface ToastItem {
  id: number
  message: string
  tone: ToastTone
  action?: ToastAction
}

interface ToastState {
  toasts: ToastItem[]
  push: (toast: Omit<ToastItem, 'id'>, durationMs?: number) => number
  dismiss: (id: number) => void
}

let nextId = 1
const timers = new Map<number, ReturnType<typeof setTimeout>>()

export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],
  push: (toast, durationMs = 4000) => {
    const id = nextId++
    set({ toasts: [...get().toasts, { ...toast, id }] })
    timers.set(
      id,
      setTimeout(() => {
        timers.delete(id)
        set({ toasts: get().toasts.filter((item) => item.id !== id) })
      }, durationMs),
    )
    return id
  },
  dismiss: (id) => {
    const timer = timers.get(id)
    if (timer) {
      clearTimeout(timer)
      timers.delete(id)
    }
    set({ toasts: get().toasts.filter((item) => item.id !== id) })
  },
}))

/** Imperative helper for services and event handlers. */
export function showToast(
  message: string,
  options?: { tone?: ToastTone; action?: ToastAction; durationMs?: number },
): number {
  return useToastStore.getState().push(
    { message, tone: options?.tone ?? 'success', action: options?.action },
    options?.durationMs,
  )
}
