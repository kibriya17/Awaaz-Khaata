import { useI18n } from '../hooks/useI18n'
import { buildWhatsAppLink } from '../services/whatsapp'
import { formatCurrency } from '../utils/currency'
import { maskPhone } from '../utils/phone'
import { UNIT_LABEL_KEYS } from '../utils/units'
import type { Draft, DraftWarning } from '../agent/types'

interface Props {
  draft: Draft
  busy: boolean
  onSave: () => void
  onEdit: () => void
  onCancel: () => void
  onOpenWhatsApp: (link: string) => void
}

/** Nothing is written until the shopkeeper taps Save on this card. */
export default function ConfirmCard({
  draft,
  busy,
  onSave,
  onEdit,
  onCancel,
  onOpenWhatsApp,
}: Props) {
  const { t } = useI18n()

  const title =
    draft.kind === 'credit'
      ? t('draftCredit')
      : draft.kind === 'payment'
        ? t('draftPayment')
        : draft.kind === 'new_customer'
          ? t('draftCustomer')
          : draft.kind === 'new_product'
            ? t('draftProduct')
            : draft.kind === 'update_product'
              ? t('draftProductUpdate')
              : t('draftWhatsapp')

  function warningText(warning: DraftWarning): string {
    if (warning === 'stock_low') return t('stockWarning')
    if (warning === 'advance') return t('paymentAdvanceWarning')
    return t('noPhoneHint')
  }

  const isWhatsApp = draft.kind === 'whatsapp'

  return (
    <section
      aria-label={title}
      className="rounded-2xl border-2 border-primary-200 bg-white p-4 shadow-card dark:border-primary-800 dark:bg-slate-900"
    >
      <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-primary-700 dark:text-primary-400">
        {title}
      </h3>

      {(draft.kind === 'credit' || draft.kind === 'payment' || draft.kind === 'whatsapp') && (
        <div className="mb-3">
          <p className="font-bold">{draft.customerName}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {draft.nickname && <span>{draft.nickname} · </span>}
            <span dir="ltr">{maskPhone(draft.phone)}</span>
          </p>
        </div>
      )}

      {draft.kind === 'credit' && (
        <>
          <ul className="mb-3 divide-y divide-slate-100 dark:divide-slate-800">
            {draft.items.map((item, index) => (
              <li key={`${item.name}-${index}`} className="flex items-start justify-between gap-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{item.name}</p>
                  <p className="nums text-xs text-slate-500 dark:text-slate-400">
                    {item.qty} {t(UNIT_LABEL_KEYS[item.unit])} × {formatCurrency(item.price)}
                  </p>
                </div>
                <p className="nums text-sm font-bold">{formatCurrency(item.total)}</p>
              </li>
            ))}
          </ul>

          {draft.note && (
            <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">{draft.note}</p>
          )}

          <div className="space-y-1 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
            <div className="flex items-center justify-between text-sm font-bold">
              <span>{t('total')}</span>
              <span className="nums">{formatCurrency(draft.amount)}</span>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>{t('previousBalance')}</span>
              <span className="nums">{formatCurrency(draft.previousBalance)}</span>
            </div>
            <div className="flex items-center justify-between text-xs font-semibold text-primary-800 dark:text-primary-300">
              <span>{t('newBalance')}</span>
              <span className="nums">{formatCurrency(draft.newBalance)}</span>
            </div>
          </div>
        </>
      )}

      {draft.kind === 'payment' && (
        <div className="space-y-1 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
          <div className="flex items-center justify-between text-sm font-bold">
            <span>{t('amount')}</span>
            <span className="nums">{formatCurrency(draft.amount)}</span>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{t('previousBalance')}</span>
            <span className="nums">{formatCurrency(draft.previousBalance)}</span>
          </div>
          <div className="flex items-center justify-between text-xs font-semibold text-primary-800 dark:text-primary-300">
            <span>{draft.newBalance < 0 ? t('advance') : t('newBalance')}</span>
            <span className="nums">{formatCurrency(Math.abs(draft.newBalance))}</span>
          </div>
          {draft.note && (
            <p className="pt-1 text-xs text-slate-500 dark:text-slate-400">{draft.note}</p>
          )}
        </div>
      )}

      {draft.kind === 'new_customer' && (
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500 dark:text-slate-400">{t('name')}</dt>
            <dd className="font-semibold">{draft.name}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500 dark:text-slate-400">{t('nickname')}</dt>
            <dd className="font-semibold">{draft.nickname || '—'}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500 dark:text-slate-400">{t('phone')}</dt>
            <dd className="font-semibold" dir="ltr">
              {draft.phone || '—'}
            </dd>
          </div>
        </dl>
      )}

      {draft.kind === 'new_product' && (
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500 dark:text-slate-400">{t('name')}</dt>
            <dd className="font-semibold">{draft.name}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500 dark:text-slate-400">{t('price')}</dt>
            <dd className="nums font-semibold">
              {formatCurrency(draft.price)} / {t(UNIT_LABEL_KEYS[draft.unit])}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500 dark:text-slate-400">{t('stock')}</dt>
            <dd className="nums font-semibold">{draft.stock}</dd>
          </div>
          {draft.aliases.length > 0 && (
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500 dark:text-slate-400">{t('aliases')}</dt>
              <dd className="text-end text-xs">{draft.aliases.join(', ')}</dd>
            </div>
          )}
        </dl>
      )}

      {draft.kind === 'update_product' && (
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500 dark:text-slate-400">{t('name')}</dt>
            <dd className="font-semibold">{draft.product.name}</dd>
          </div>
          {draft.price !== undefined && (
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500 dark:text-slate-400">{t('price')}</dt>
              <dd className="nums font-semibold">
                {formatCurrency(draft.product.price)} → {formatCurrency(draft.price)}
              </dd>
            </div>
          )}
          {draft.stock !== undefined && (
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500 dark:text-slate-400">{t('stock')}</dt>
              <dd className="nums font-semibold">
                {draft.product.stock} → {draft.stock}
              </dd>
            </div>
          )}
        </dl>
      )}

      {isWhatsApp && (
        <div className="space-y-3">
          <p className="whitespace-pre-line rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60">
            {draft.message}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400" dir="ltr">
            {maskPhone(draft.phone)}
          </p>
        </div>
      )}

      {('warnings' in draft && draft.warnings.length > 0) && (
        <ul className="mt-3 space-y-1">
          {draft.warnings.map((warning) => (
            <li
              key={warning}
              className="rounded-lg bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
            >
              {warningText(warning)}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {isWhatsApp ? (
          <>
            <button
              type="button"
              onClick={() =>
                onOpenWhatsApp(buildWhatsAppLink(draft.phone, draft.message))
              }
              className="btn-primary flex-1 bg-[#25D366] text-white hover:bg-[#1ebe5b]"
            >
              {t('openWhatsApp')}
            </button>
            <button type="button" onClick={onCancel} className="btn-secondary flex-1">
              {t('cancel')}
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={onSave} disabled={busy} className="btn-primary flex-1">
              {busy ? t('saving') : t('saveThis')}
            </button>
            <button type="button" onClick={onEdit} disabled={busy} className="btn-outline flex-1">
              {t('edit')}
            </button>
            <button type="button" onClick={onCancel} disabled={busy} className="btn-secondary flex-1">
              {t('cancel')}
            </button>
          </>
        )}
      </div>
    </section>
  )
}
