import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import CustomerForm from '../components/CustomerForm'
import CreditForm from '../components/CreditForm'
import EmptyState from '../components/EmptyState'
import PaymentForm from '../components/PaymentForm'
import Sheet from '../components/Sheet'
import TransactionItem from '../components/TransactionItem'
import { ArrowLeftIcon } from '../components/Icons'
import { useI18n } from '../hooks/useI18n'
import {
  softDeleteCustomer,
  subscribeCustomer,
  updateCustomer,
  type CustomerInput,
} from '../services/customers'
import { subscribeProducts } from '../services/products'
import {
  deleteTransaction,
  restoreTransaction,
  saveCredit,
  savePayment,
  subscribeCustomerTransactions,
  type TxItemInput,
} from '../services/transactions'
import { buildReceiptMessage, buildReminderMessage, buildWhatsAppLink } from '../services/whatsapp'
import { useAppStore } from '../store/useAppStore'
import { showToast } from '../store/useToastStore'
import { formatCurrency } from '../utils/currency'
import { formatDate, isReminderDue } from '../utils/dates'
import { formatPhone } from '../utils/phone'
import type { Customer, Product, Transaction } from '../types'

type SheetKind = 'credit' | 'payment' | 'edit' | null

export default function CustomerDetail() {
  const { t } = useI18n()
  const { customerId } = useParams<{ customerId: string }>()
  const user = useAppStore((s) => s.user)
  const shop = useAppStore((s) => s.shop)
  const uid = user?.uid ?? ''
  const reminderDays = shop?.reminderDays ?? 15

  const [customer, setCustomer] = useState<Customer | null | undefined>(undefined)
  const [transactions, setTransactions] = useState<Transaction[] | null>(null)
  const [products, setProducts] = useState<Product[]>([])
  const [sheet, setSheet] = useState<SheetKind>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [lastSaved, setLastSaved] = useState<string | null>(null)

  useEffect(() => {
    if (!uid || !customerId) return
    return subscribeCustomer(
      uid,
      customerId,
      (value) => setCustomer(value),
      () => {
        setFailed(true)
        setCustomer(null)
      },
    )
  }, [uid, customerId])

  useEffect(() => {
    if (!uid || !customerId) return
    return subscribeCustomerTransactions(uid, customerId, setTransactions, () =>
      setTransactions([]),
    )
  }, [uid, customerId])

  useEffect(() => {
    if (!uid) return
    return subscribeProducts(uid, setProducts, () => setProducts([]))
  }, [uid])

  const overdue = customer
    ? isReminderDue(customer.lastPaymentAt, customer.createdAt, reminderDays, customer.balance)
    : false

  /** Toast with a 10-second undo that soft-deletes the entry just saved. */
  function offerUndo(txId: string) {
    showToast(t('saved'), {
      durationMs: 10000,
      action: {
        label: t('undo'),
        onClick: () => {
          void (async () => {
            try {
              await deleteTransaction(uid, txId)
              setLastSaved((current) => (current === txId ? null : current))
              showToast(t('entryDeleted'))
            } catch {
              showToast(t('saveFailed'), { tone: 'error' })
            }
          })()
        },
      },
    })
  }

  async function handleCredit(items: TxItemInput[], note: string) {
    if (!customer) return
    setBusy(true)
    try {
      const result = await saveCredit(uid, {
        customerId: customer.id,
        items,
        note,
        source: 'manual',
      })
      setSheet(null)
      setLastSaved(result.txId)
      offerUndo(result.txId)
    } finally {
      setBusy(false)
    }
  }

  async function handlePayment(input: { amount: number; note: string }) {
    if (!customer) return
    setBusy(true)
    try {
      const result = await savePayment(uid, {
        customerId: customer.id,
        amount: input.amount,
        note: input.note,
        source: 'manual',
      })
      setSheet(null)
      setLastSaved(result.txId)
      offerUndo(result.txId)
    } finally {
      setBusy(false)
    }
  }

  async function handleEdit(input: CustomerInput) {
    if (!customer) return
    setBusy(true)
    try {
      await updateCustomer(uid, customer.id, input)
      setSheet(null)
      showToast(t('saved'))
    } finally {
      setBusy(false)
    }
  }

  async function handleDeleteCustomer() {
    if (!customer) return
    setBusy(true)
    try {
      await softDeleteCustomer(uid, customer.id)
      showToast(t('customerDeleted'))
      window.history.back()
    } finally {
      setBusy(false)
    }
  }

  async function removeTransaction(tx: Transaction) {
    setBusy(true)
    try {
      await deleteTransaction(uid, tx.id)
      showToast(t('entryDeleted'), {
        durationMs: 10000,
        action: {
          label: t('undo'),
          onClick: () => {
            void restoreTransaction(uid, tx.id)
              .then(() => showToast(t('restored')))
              .catch(() => showToast(t('saveFailed'), { tone: 'error' }))
          },
        },
      })
    } catch {
      showToast(t('saveFailed'), { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  async function undoRestore(tx: Transaction) {
    setBusy(true)
    try {
      await restoreTransaction(uid, tx.id)
      showToast(t('restored'))
    } catch {
      showToast(t('saveFailed'), { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const receiptTx = transactions?.find((tx) => !tx.deleted && tx.type === 'credit')

  function openWhatsApp(message: string) {
    if (!customer?.phone) return
    const link = buildWhatsAppLink(customer.phone, message)
    window.open(link, '_blank', 'noopener,noreferrer')
  }

  function sendReceipt() {
    if (!customer || !receiptTx || !shop) return
    openWhatsApp(
      buildReceiptMessage({
        template: shop.templates.receipt,
        customerName: customer.name,
        shopName: shop.name,
        items: receiptTx.items,
        amount: receiptTx.amount,
        balance: customer.balance,
      }),
    )
  }

  function sendReminder() {
    if (!customer || !shop) return
    openWhatsApp(
      buildReminderMessage({
        template: shop.templates.reminder,
        customerName: customer.name,
        shopName: shop.name,
        balance: customer.balance,
      }),
    )
  }

  if (customer === undefined) {
    return (
      <div className="space-y-4" aria-hidden="true">
        <div className="card h-16 animate-pulse bg-slate-200/60 dark:bg-slate-800" />
        <div className="card h-40 animate-pulse bg-slate-200/60 dark:bg-slate-800" />
      </div>
    )
  }

  if (customer === null) {
    return (
      <div className="space-y-4">
        <Link to="/customers" className="inline-flex items-center gap-1 text-sm font-semibold text-slate-600 dark:text-slate-300">
          <ArrowLeftIcon className="h-4 w-4 rtl:rotate-180" /> {t('navCustomers')}
        </Link>
        <EmptyState title={failed ? t('loadFailed') : t('customerNotFound')} />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Link
          to="/customers"
          aria-label={t('navCustomers')}
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-slate-600 shadow-card dark:bg-slate-900 dark:text-slate-300"
        >
          <ArrowLeftIcon className="h-5 w-5 rtl:rotate-180" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold">{customer.name}</h1>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            {customer.nickname || formatPhone(customer.phone) || t('noPhone')}
          </p>
        </div>
        <button type="button" onClick={() => setSheet('edit')} className="chip bg-white text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700">
          {t('edit')}
        </button>
      </div>

      <section
        className={`card ${overdue ? 'ring-2 ring-red-200 dark:ring-red-500/30' : ''}`}
        aria-label={t('balance')}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {customer.balance < 0 ? t('advance') : t('balance')}
            </p>
            <p
              className={`nums text-3xl font-extrabold ${
                customer.balance > 0
                  ? overdue
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-slate-900 dark:text-white'
                  : customer.balance < 0
                    ? 'text-primary-700 dark:text-primary-400'
                    : 'text-slate-400'
              }`}
            >
              {formatCurrency(Math.abs(customer.balance))}
            </p>
          </div>
          {overdue && (
            <span className="chip bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300">
              {t('overdue')}
            </span>
          )}
        </div>

        <dl className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-500 dark:text-slate-400">
          <div>
            <dt>{t('lastActivity')}</dt>
            <dd className="nums font-semibold text-slate-700 dark:text-slate-200">
              {formatDate(customer.lastActivityAt ?? customer.createdAt)}
            </dd>
          </div>
          <div>
            <dt>{t('payment')}</dt>
            <dd className="nums font-semibold text-slate-700 dark:text-slate-200">
              {formatDate(customer.lastPaymentAt)}
            </dd>
          </div>
        </dl>

        {!customer.phone && (
          <p className="mt-3 rounded-xl bg-amber-50 p-2 text-xs font-semibold text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
            {t('noPhoneHint')}
          </p>
        )}
      </section>

      {lastSaved && (
        <div className="card flex items-center gap-2 bg-primary-50 dark:bg-primary-900/20">
          <p className="flex-1 text-sm font-semibold text-primary-900 dark:text-primary-200">
            ✓ {t('saved')}
          </p>
          <button
            type="button"
            onClick={sendReceipt}
            disabled={!customer.phone || !receiptTx}
            className="min-h-[40px] rounded-xl bg-primary-600 px-3 text-sm font-bold text-white disabled:opacity-50"
          >
            {t('whatsappReceipt')}
          </button>
          <button
            type="button"
            onClick={() => setLastSaved(null)}
            aria-label={t('close')}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-primary-800 dark:text-primary-200"
          >
            ✕
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setSheet('credit')} className="btn-primary">
          + {t('addCredit')}
        </button>
        <button type="button" onClick={() => setSheet('payment')} className="btn-outline">
          − {t('addPayment')}
        </button>
        <button
          type="button"
          onClick={sendReceipt}
          disabled={!customer.phone || !receiptTx}
          className="btn-outline text-sm disabled:opacity-50"
          title={!receiptTx ? t('noReceiptEntries') : !customer.phone ? t('noPhoneHint') : undefined}
        >
          {t('whatsappReceipt')}
        </button>
        <button
          type="button"
          onClick={sendReminder}
          disabled={!customer.phone || customer.balance <= 0}
          className="btn-outline text-sm disabled:opacity-50"
          title={!customer.phone ? t('noPhoneHint') : undefined}
        >
          {t('whatsappReminder')}
        </button>
        {customer.phone ? (
          <a href={`tel:${customer.phone}`} className="btn-outline text-sm">
            {t('call')}
          </a>
        ) : (
          <button type="button" disabled className="btn-outline text-sm">
            {t('call')}
          </button>
        )}
        <button type="button" onClick={() => setSheet('edit')} className="btn-outline text-sm">
          {t('edit')}
        </button>
      </div>

      <section aria-labelledby="history-title" className="space-y-3">
        <h2 id="history-title" className="text-lg font-bold">
          {t('history')}
        </h2>

        {transactions === null && (
          <div className="card h-24 animate-pulse bg-slate-200/60 dark:bg-slate-800" aria-hidden="true" />
        )}

        {transactions !== null && transactions.length === 0 && (
          <EmptyState title={t('noTransactions')} />
        )}

        {transactions !== null && transactions.length > 0 && (
          <ul className="space-y-3">
            {transactions.map((tx) => (
              <li key={tx.id}>
                <TransactionItem
                  tx={tx}
                  onDelete={removeTransaction}
                  onRestore={undoRestore}
                  busy={busy}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <Sheet open={sheet === 'credit'} title={t('addCredit')} onClose={() => setSheet(null)}>
        <CreditForm
          products={products}
          balance={customer.balance}
          onSubmit={handleCredit}
          onCancel={() => setSheet(null)}
          busy={busy}
        />
      </Sheet>

      <Sheet open={sheet === 'payment'} title={t('addPayment')} onClose={() => setSheet(null)}>
        <PaymentForm
          balance={customer.balance}
          onSubmit={handlePayment}
          onCancel={() => setSheet(null)}
          busy={busy}
        />
      </Sheet>

      <Sheet open={sheet === 'edit'} title={t('editCustomer')} onClose={() => setSheet(null)}>
        <CustomerForm
          initial={customer}
          onSubmit={handleEdit}
          onCancel={() => setSheet(null)}
          onDelete={handleDeleteCustomer}
          busy={busy}
        />
      </Sheet>
    </div>
  )
}
