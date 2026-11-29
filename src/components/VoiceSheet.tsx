import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import ClarifyOptions from './ClarifyOptions'
import ConfirmCard from './ConfirmCard'
import CreditForm from './CreditForm'
import CustomerForm from './CustomerForm'
import PaymentForm from './PaymentForm'
import ProductForm from './ProductForm'
import Sheet from './Sheet'
import { AlertIcon, MicIcon } from './Icons'
import { useI18n } from '../hooks/useI18n'
import { isAudioRecordingSupported, speak, stopSpeaking, VoiceRecorder } from '../agent/audio'
import { AGENT_TIMEOUT_MS, MAX_RECORDING_MS, isGroqConfigured } from '../agent/config'
import { saveDraft } from '../agent/draftSaver'
import { agentErrorDetail, agentErrorKey } from '../agent/errors'
import { runAgent } from '../agent/runAgent'
import type { AgentContext, Draft, NavigationRequest } from '../agent/types'
import { isServiceError } from '../services/errors'
import { subscribeCustomers } from '../services/customers'
import { subscribeProducts } from '../services/products'
import { deleteTransaction, type TxItemInput } from '../services/transactions'
import { useAppStore } from '../store/useAppStore'
import { showToast } from '../store/useToastStore'
import type { TKey } from '../i18n'
import type { Customer, Product } from '../types'

type Phase = 'idle' | 'recording' | 'thinking' | 'result'

/** Long privacy/mic note is shown only the first time the sheet is opened. */
const MIC_HINT_KEY = 'dukaan.micExplainSeen'
/** Outer safety net: the agent stops itself at AGENT_TIMEOUT_MS. */
const SHEET_TIMEOUT_MS = AGENT_TIMEOUT_MS + 5_000
/** After this long, tell the shopkeeper the request is still running. */
const SLOW_HINT_MS = 15_000

/** Never let a silent AI request leave the sheet spinning forever. */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`AI request timed out after ${Math.round(ms / 1000)}s`)),
      ms,
    )
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error: unknown) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

interface Props {
  open: boolean
  onClose: () => void
}

function navigationPath(navigation: NavigationRequest): string {
  switch (navigation.screen) {
    case 'customers':
      return '/customers'
    case 'customer_detail':
      return navigation.customerId ? `/customers/${navigation.customerId}` : '/customers'
    case 'products':
      return '/products'
    case 'reports':
      return '/reports'
    case 'settings':
      return '/settings'
    default:
      return '/'
  }
}

/**
 * The voice assistant bottom sheet.
 * Recording → Gemini (audio or text) → draft card → Save (the only write path).
 */
export default function VoiceSheet({ open, onClose }: Props) {
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  const user = useAppStore((s) => s.user)
  const shop = useAppStore((s) => s.shop)
  const voiceReplies = useAppStore((s) => s.voiceReplies)
  const uid = user?.uid ?? ''

  const [customers, setCustomers] = useState<Customer[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [phase, setPhase] = useState<Phase>('idle')
  const [elapsedMs, setElapsedMs] = useState(0)
  const [transcript, setTranscript] = useState('')
  const [reply, setReply] = useState('')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [clarification, setClarification] = useState<{ question: string; options: string[] } | null>(
    null,
  )
  const [errorKey, setErrorKey] = useState<TKey | null>(null)
  const [errorDetail, setErrorDetail] = useState('')
  const [slow, setSlow] = useState(false)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [textInput, setTextInput] = useState('')
  const [showMicExplain, setShowMicExplain] = useState(false)
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))

  const recorderRef = useRef<VoiceRecorder | null>(null)
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const autoStopRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  /* ---------------- live data for the agent context ---------------- */
  useEffect(() => {
    if (!open || !uid) return
    const offCustomers = subscribeCustomers(uid, setCustomers, () => undefined)
    const offProducts = subscribeProducts(uid, setProducts, () => undefined)
    return () => {
      offCustomers()
      offProducts()
    }
  }, [open, uid])

  useEffect(() => {
    if (!open) return
    try {
      setShowMicExplain(localStorage.getItem(MIC_HINT_KEY) !== '1')
    } catch {
      setShowMicExplain(true)
    }
  }, [open])

  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  const clearTimers = useCallback(() => {
    if (tickRef.current) clearInterval(tickRef.current)
    if (autoStopRef.current) clearTimeout(autoStopRef.current)
    tickRef.current = null
    autoStopRef.current = null
  }, [])

  const resetState = useCallback(() => {
    clearTimers()
    recorderRef.current?.cancel()
    recorderRef.current = null
    stopSpeaking()
    setPhase('idle')
    setElapsedMs(0)
    setTranscript('')
    setReply('')
    setDraft(null)
    setClarification(null)
    setErrorKey(null)
    setErrorDetail('')
    setEditing(false)
    setSaving(false)
    setTextInput('')
  }, [clearTimers])

  const handleClose = useCallback(() => {
    resetState()
    onClose()
  }, [onClose, resetState])

  useEffect(() => {
    if (open) return
    resetState()
  }, [open, resetState])

  useEffect(() => () => resetState(), [resetState])

  /* ---------------- agent call ---------------- */
  async function run(payload: { text?: string; audioBlob?: Blob }) {
    if (!user || !shop) return
    const context: AgentContext = { uid: user.uid, shop, customers, products, lang }

    setPhase('thinking')
    setErrorKey(null)
    setErrorDetail('')
    setSlow(false)
    setDraft(null)
    setClarification(null)
    setPageReset()

    const slowTimer = setTimeout(() => setSlow(true), SLOW_HINT_MS)

    try {
      const result = await withTimeout(runAgent({ context, ...payload }), SHEET_TIMEOUT_MS)
      setTranscript(result.transcript)
      setReply(result.reply)
      setDraft(result.draft)
      setClarification(result.clarification)
      setPhase('result')

      if (voiceReplies && result.reply) speak(result.reply, lang)

      if (result.navigation) {
        const path = navigationPath(result.navigation)
        showToast(result.reply || t('navHome'), { tone: 'info' })
        handleClose()
        navigate(path)
      }
    } catch (error) {
      setErrorKey(agentErrorKey(error))
      setErrorDetail(agentErrorDetail(error))
      if (import.meta.env.DEV) console.error('[agent]', error)
      setPhase('result')
    } finally {
      clearTimeout(slowTimer)
      setSlow(false)
    }
  }

  function setPageReset() {
    setTranscript('')
    setReply('')
    setEditing(false)
  }

  /* ---------------- recording ---------------- */
  async function startRecording() {
    if (!online) {
      setErrorKey('offlineVoice')
      setPhase('result')
      return
    }
    if (!isAudioRecordingSupported()) {
      setErrorKey('micUnsupported')
      setPhase('result')
      return
    }

    try {
      const recorder = new VoiceRecorder()
      await recorder.start()
      recorderRef.current = recorder
      setErrorKey(null)
      setDraft(null)
      setClarification(null)
      setTranscript('')
      setReply('')
      setElapsedMs(0)
      setPhase('recording')
      // Mic permission is granted now — the long explanation is no longer needed.
      try {
        localStorage.setItem(MIC_HINT_KEY, '1')
      } catch {
        /* private mode: just keep showing it */
      }
      setShowMicExplain(false)

      tickRef.current = setInterval(() => setElapsedMs((value) => value + 100), 100)
      autoStopRef.current = setTimeout(() => {
        void stopRecording()
      }, MAX_RECORDING_MS)
    } catch {
      setErrorKey('micDenied')
      setPhase('result')
    }
  }

  async function stopRecording() {
    const recorder = recorderRef.current
    if (!recorder) return
    clearTimers()
    recorderRef.current = null
    setPhase('thinking')

    try {
      const { blob } = await recorder.stop()
      if (blob.size < 1200) {
        setErrorKey('samajhNahi')
        setPhase('result')
        return
      }
      // The provider decides what to do with the recording: Whisper transcribes
      // it (Groq), Gemini gets it re-encoded as 16 kHz WAV.
      await run({ audioBlob: blob })
    } catch (error) {
      setErrorKey(agentErrorKey(error))
      setPhase('result')
    }
  }

  function sendText() {
    const text = textInput.trim()
    if (!text) return
    setTextInput('')
    void run({ text })
  }

  /* ---------------- saving ---------------- */
  async function saveAndClose(
    nextDraft: Draft,
    options?: { items?: TxItemInput[]; note?: string; amount?: number },
  ) {
    if (!user) return
    setSaving(true)
    setErrorKey(null)
    try {
      const result = await saveDraft(user.uid, nextDraft, options)
      if (result.txId) {
        const txId = result.txId
        const accountId = user.uid
        showToast(t('saved'), {
          durationMs: 10000,
          action: {
            label: t('undo'),
            onClick: () => {
              void deleteTransaction(accountId, txId)
                .then(() => showToast(t('entryDeleted')))
                .catch(() => showToast(t('saveFailed'), { tone: 'error' }))
            },
          },
        })
      } else {
        showToast(t('saved'))
      }
      handleClose()
    } catch (error) {
      if (isServiceError(error)) {
        setErrorKey(
          error.code === 'PHONE_EXISTS'
            ? 'phoneExists'
            : error.code === 'PHONE_INVALID'
              ? 'phoneInvalid'
              : error.code === 'VALIDATION'
                ? 'requiredField'
                : 'saveFailed',
        )
      } else {
        setErrorKey('saveFailed')
      }
    } finally {
      setSaving(false)
    }
  }

  /* ---------------- editors for the draft ---------------- */
  function renderEditor() {
    if (!draft) return null

    if (draft.kind === 'credit') {
      return (
        <CreditForm
          products={products}
          balance={draft.previousBalance}
          initialItems={draft.items.map((item) => ({
            productId: item.productId,
            name: item.name,
            qty: item.qty,
            unit: item.unit,
            price: item.price,
          }))}
          initialNote={draft.note}
          onSubmit={(items, note) => saveAndClose({ ...draft, note }, { items, note })}
          onCancel={() => setEditing(false)}
          busy={saving}
        />
      )
    }

    if (draft.kind === 'payment') {
      return (
        <PaymentForm
          balance={draft.previousBalance}
          initialAmount={draft.amount}
          initialNote={draft.note}
          onSubmit={({ amount, note }) => saveAndClose({ ...draft, amount, note }, { amount, note })}
          onCancel={() => setEditing(false)}
          busy={saving}
        />
      )
    }

    if (draft.kind === 'new_customer') {
      return (
        <CustomerForm
          initialValues={{ name: draft.name, nickname: draft.nickname, phone: draft.phone }}
          onSubmit={(input) =>
            saveAndClose({
              ...draft,
              name: input.name,
              nickname: input.nickname ?? '',
              phone: input.phone ?? '',
            })
          }
          onCancel={() => setEditing(false)}
          busy={saving}
        />
      )
    }

    if (draft.kind === 'new_product') {
      return (
        <ProductForm
          initialValues={draft}
          onSubmit={(input) => saveAndClose({ ...draft, ...input })}
          onCancel={() => setEditing(false)}
          busy={saving}
        />
      )
    }

    if (draft.kind === 'update_product') {
      return (
        <ProductForm
          initial={{
            id: draft.product.id,
            name: draft.product.name,
            aliases: draft.product.aliases,
            price: draft.product.price,
            unit: draft.product.unit,
            stock: draft.product.stock,
            lowStockAt: draft.product.lowStockAt,
            createdAt: null,
            deleted: false,
          }}
          onSubmit={(input) =>
            saveAndClose({
              ...draft,
              product: {
                ...draft.product,
                name: input.name,
                aliases: input.aliases,
                unit: input.unit,
                lowStockAt: input.lowStockAt,
              },
              price: input.price,
              stock: input.stock,
            })
          }
          onCancel={() => setEditing(false)}
          busy={saving}
        />
      )
    }

    return null
  }

  const showMicButton = phase === 'idle' || phase === 'result'

  return (
    <Sheet open={open} title={t('voiceTitle')} onClose={handleClose}>
      <div className="space-y-4">
        {!online && (
          <p className="rounded-xl bg-amber-100 p-3 text-sm font-semibold text-amber-900 dark:bg-amber-500/15 dark:text-amber-200">
            {t('offlineVoice')}
          </p>
        )}

        {/* mic / recording */}
        {!editing && (
          <div className="flex flex-col items-center gap-2 text-center">
            {phase === 'recording' ? (
              <>
                <button
                  type="button"
                  onClick={() => void stopRecording()}
                  aria-label={t('tapToStop')}
                  className="relative flex h-24 w-24 items-center justify-center rounded-full bg-red-600 text-white shadow-lg shadow-red-600/30"
                >
                  <span className="absolute inset-0 animate-ping rounded-full bg-red-600/40" aria-hidden="true" />
                  <MicIcon className="h-10 w-10" />
                </button>
                <p className="text-sm font-bold text-red-600 dark:text-red-400">{t('recording')}</p>
                <p className="nums text-xs text-slate-500 dark:text-slate-400">
                  {(elapsedMs / 1000).toFixed(1)}s / {MAX_RECORDING_MS / 1000}s
                </p>
                <button type="button" onClick={() => void stopRecording()} className="btn-secondary px-6">
                  {t('stop')}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void startRecording()}
                  disabled={phase === 'thinking' || !online}
                  aria-label={t('tapToSpeak')}
                  className="flex h-24 w-24 items-center justify-center rounded-full bg-primary-600 text-white shadow-lg shadow-primary-600/30 transition active:scale-95 disabled:opacity-50"
                >
                  <MicIcon className="h-10 w-10" />
                </button>
                <p className="text-sm font-bold">{t('tapToSpeak')}</p>
                {showMicExplain && (
                  <p className="max-w-xs text-xs text-slate-500 dark:text-slate-400">
                    {t('micExplain')}
                  </p>
                )}
              </>
            )}

            {phase === 'thinking' && (
              <div className="space-y-1">
                <p className="flex items-center justify-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-600 border-t-transparent" aria-hidden="true" />
                  {t('understanding')}
                </p>
                {slow && (
                  <p className="max-w-xs text-xs text-slate-500 dark:text-slate-400">{t('aiSlow')}</p>
                )}
              </div>
            )}
          </div>
        )}

        {/* what the agent understood */}
        {!editing && transcript && (
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
              {t('understood')}
            </p>
            <p className="text-sm">{transcript}</p>
          </div>
        )}

        {!editing && reply && (
          <div className="rounded-xl bg-primary-50 p-3 dark:bg-primary-900/20">
            <p className="text-[11px] font-bold uppercase tracking-wide text-primary-600 dark:text-primary-400">
              {t('replyLabel')}
            </p>
            <p className="text-sm text-primary-900 dark:text-primary-100">{reply}</p>
          </div>
        )}

        {!editing && errorKey && (
          <div className="flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700 dark:bg-red-500/10 dark:text-red-300">
            <AlertIcon className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="min-w-0 space-y-1">
              <p>{t(errorKey)}</p>
              {errorDetail && (
                <p className="break-words font-mono text-[11px] font-normal opacity-75">
                  {errorDetail}
                </p>
              )}
            </div>
          </div>
        )}

        {/* draft + clarification */}
        {!editing && draft && (
          <ConfirmCard
            draft={draft}
            busy={saving}
            onSave={() => void saveAndClose(draft)}
            onEdit={() => setEditing(true)}
            onCancel={handleClose}
            onOpenWhatsApp={(link) => {
              window.open(link, '_blank', 'noopener,noreferrer')
              handleClose()
            }}
          />
        )}

        {!editing && !draft && clarification && (
          <ClarifyOptions
            clarification={clarification}
            busy={phase === 'thinking'}
            onPick={(option) => void run({ text: option })}
            onCancel={handleClose}
          />
        )}

        {editing && <div className="pt-2">{renderEditor()}</div>}

        {/* manual actions */}
        {!editing && (errorKey || clarification) && (
          <div className="flex gap-2">
            <button type="button" onClick={() => void startRecording()} className="btn-outline flex-1 text-sm">
              {t('tryAgain')}
            </button>
            <button
              type="button"
              onClick={() => {
                handleClose()
                navigate('/customers')
              }}
              className="btn-outline flex-1 text-sm"
            >
              {t('manualEntry')}
            </button>
          </div>
        )}

        {/* typed fallback */}
        {!editing && (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              sendText()
            }}
            className="flex items-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800"
          >
            <div className="flex-1">
              <label htmlFor="voice-text" className="sr-only">
                {t('typeInstead')}
              </label>
              <input
                id="voice-text"
                className="input"
                value={textInput}
                onChange={(event) => setTextInput(event.target.value)}
                placeholder={t('typeInstead')}
                disabled={phase === 'thinking'}
              />
            </div>
            <button
              type="submit"
              className="btn-primary px-4"
              disabled={!textInput.trim() || phase === 'thinking'}
            >
              {t('send')}
            </button>
          </form>
        )}

        {showMicButton && (
          <p className="text-center text-[11px] text-slate-400 dark:text-slate-500">
            🎙 {t('recording')} · {isGroqConfigured ? 'Groq' : 'Gemini'}
          </p>
        )}
      </div>
    </Sheet>
  )
}
